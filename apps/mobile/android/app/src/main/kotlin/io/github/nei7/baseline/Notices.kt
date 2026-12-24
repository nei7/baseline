package io.github.nei7.baseline

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * The notifications that come at a moment: reminders, habits at their hour, timers. Dart decides
 * which, when, with what words and which buttons (lib/app/alarms.dart) and hands them over group by
 * group; here each is shown at its moment, also after the phone was restarted, so nothing of the app
 * has to run for it. There are no rules here and no words. A tap on a button is written down by
 * [NowNotice] and taken in by Dart, like one in the notification "now".
 *
 * A moment that "asks" has nothing to show: Dart is woken for it instead (NowReceiver), and knows by
 * the clock what to look up.
 */
object Notices {
    /** The moment of one notification has come. */
    const val SHOW = "io.github.nei7.baseline.NOTICE_SHOW"

    private const val TIMERS = "timers"
    private const val WORKOUT = "workout"

    /**
     * The channel of reminders: one slides in over what the person is doing, with its buttons in
     * view. Their first channel (up to 0.4.0) could not, and Android never lets an app raise a channel
     * it has made, so they have a second one and the first is taken away.
     */
    private const val REMINDERS = "reminders-2"

    /** The channel before, and still what Dart calls the kind (NoticeChannel in lib/app/alarms.dart). */
    private const val REMINDERS_BEFORE = "reminders"
    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

    /**
     * Android bundles notifications that say no group of their own. Planned reminders have one
     * together, under a line of its own that comes and goes with them, and the workout has another:
     * what is done now does not lie in one bundle with what is to be done some time today.
     */
    private const val REMINDERS_BUNDLE = "reminders"
    private const val WORKOUT_BUNDLE = "workout"

    /** The number of the line above the reminders, away from those Dart gives. */
    private const val REMINDERS_ABOVE = -1

    private val steps = intArrayOf(R.id.scale_1, R.id.scale_2, R.id.scale_3, R.id.scale_4, R.id.scale_5)

    private fun kept(context: Context) = context.getSharedPreferences("notices", Context.MODE_PRIVATE)

    private fun notifications(context: Context) = context.getSystemService(NotificationManager::class.java)

    /** What Dart asks for. False for what is not asked of this place. */
    fun answer(context: Context, call: MethodCall, result: MethodChannel.Result): Boolean {
        when (call.method) {
            "keepNotices" -> {
                forgetPlugin(context)
                keep(context, JSONObject(call.arguments as String))
                result.success(null)
            }
            "showNotice" -> {
                val asked = JSONObject(call.arguments as String)
                name(context, asked)
                draw(context, null, asked.getJSONObject("notice"))
                result.success(null)
            }
            // Asking takes a screen (MainActivity). Without one the answer is how things stand.
            "allowed", "ask" -> result.success(notifications(context).areNotificationsEnabled())
            "shown" -> result.success(shown(context))
            "press" -> result.success(tap(context, call.argument<Int>("id")!!, call.argument<String>("label"), call.argument<Int>("index") ?: 0, call.argument<String>("tick")))
            else -> return false
        }
        return true
    }

    // ---- what is kept ----

    private class Plan(val notices: List<JSONObject>, val stay: Set<Int>)

    private fun plan(context: Context, group: String): Plan {
        val kept = try {
            JSONObject(kept(context).getString("plan:$group", null) ?: "{}")
        } catch (_: JSONException) {
            JSONObject()
        }
        val notices = kept.optJSONArray("notices") ?: JSONArray()
        val stay = kept.optJSONArray("stay") ?: JSONArray()
        return Plan(List(notices.length()) { notices.getJSONObject(it) }.sortedBy { it.getLong("at") }, List(stay.length()) { stay.getInt(it) }.toSet())
    }

    private fun groups(context: Context) = kept(context).all.keys.filter { it.startsWith("plan:") }.map { it.removePrefix("plan:") }

    /** The last one drawn in each place of a group, by the moment it came at: none is drawn twice, and none after a later one. */
    private fun drawn(context: Context, group: String): MutableMap<Int, Long> {
        val kept = JSONObject(kept(context).getString("drawn:$group", null) ?: "{}")
        return kept.keys().asSequence().associate { it.toInt() to kept.getLong(it) }.toMutableMap()
    }

    private fun keepDrawn(context: Context, group: String, drawn: Map<Int, Long>) {
        kept(context).edit().putString("drawn:$group", JSONObject(drawn.mapKeys { it.key.toString() }).toString()).commit()
    }

    /** The names of the channels come with every plan: Android shows them in its settings. */
    private fun name(context: Context, asked: JSONObject) {
        asked.optJSONObject("channels")?.let { kept(context).edit().putString("channels", it.toString()).commit() }
    }

    private fun same(one: JSONObject, other: JSONObject) = one.getInt("id") == other.getInt("id") && one.getLong("at") == other.getLong("at")

    private fun keep(context: Context, asked: JSONObject) {
        val group = asked.getString("group")
        val before = plan(context, group)
        name(context, asked)
        kept(context).edit()
            .putString("plan:$group", JSONObject().put("notices", asked.getJSONArray("notices")).put("stay", asked.optJSONArray("stay") ?: JSONArray()).toString())
            .commit()
        val now = plan(context, group)
        val alarms = context.getSystemService(AlarmManager::class.java)
        val moment = System.currentTimeMillis()
        for (notice in before.notices) {
            if (now.notices.any { same(it, notice) }) continue
            alarms.cancel(wake(context, group, notice))
            // Its moment came before Android woke the app for it, and it is among those that stay: it comes now.
            if (notice.getInt("id") in now.stay && notice.getLong("at") <= moment) due(context, group, notice)
        }
        // What is on the screen and was not asked to stay there goes with the plan it came from.
        val drawn = drawn(context, group)
        val gone = mutableSetOf<Int>()
        for ((id, at) in drawn.toMap()) {
            if (id in now.stay || now.notices.any { it.getInt("id") == id && it.getLong("at") == at }) continue
            // What takes its place at this very moment is drawn over it, without a gap.
            val replaced = now.notices.any { it.getInt("id") == id && it.getLong("at") <= moment && (it.isNull("until") || moment < it.getLong("until")) }
            if (!replaced) gone += id
            drawn.remove(id)
        }
        takeOff(context, gone)
        keepDrawn(context, group, drawn)
        arm(context, group, now)
    }

    // ---- at its moment ----

    private fun wake(context: Context, group: String, notice: JSONObject): PendingIntent {
        val (id, at) = notice.getInt("id") to notice.getLong("at")
        val intent = Intent(context, NowReceiver::class.java).setAction(SHOW).setData(Uri.parse("baseline://notice/$group/$id/$at"))
        return PendingIntent.getBroadcast(context, id, intent, FLAGS)
    }

    /**
     * Asks to be woken for what is still to come, and shows what came due while nobody was woken.
     * True when something that came due asks for Dart.
     */
    private fun arm(context: Context, group: String, plan: Plan): Boolean {
        val alarms = context.getSystemService(AlarmManager::class.java)
        val exactly = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()
        var asks = false
        for (notice in plan.notices) {
            val at = notice.getLong("at")
            if (at <= System.currentTimeMillis()) {
                if (due(context, group, notice)) asks = true
            } else if (notice.optBoolean("exact") && exactly) {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, wake(context, group, notice))
            } else {
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, wake(context, group, notice))
            }
        }
        return asks
    }

    /**
     * The phone has started, or the app was replaced: Android forgot what it was asked to wake the app
     * for. True when a moment that asks for Dart passed meanwhile.
     */
    fun again(context: Context): Boolean {
        forgetPlugin(context)
        return groups(context).map { arm(context, it, plan(context, it)) }.any { it }
    }

    /**
     * Android woke the app for one moment. A plan that changed meanwhile may not have it any more.
     * True when the moment asks for Dart.
     */
    fun wokenFor(context: Context, intent: Intent): Boolean {
        val parts = intent.data?.pathSegments ?: return false
        if (parts.size != 3) return false
        val (group, id, at) = Triple(parts[0], parts[1].toIntOrNull(), parts[2].toLongOrNull())
        val notice = plan(context, group).notices.firstOrNull { it.getInt("id") == id && it.getLong("at") == at } ?: return false
        return due(context, group, notice)
    }

    /** Shows what is due, once. True when there is nothing to show and Dart is to be asked instead, once too. */
    private fun due(context: Context, group: String, notice: JSONObject): Boolean {
        val (id, at) = notice.getInt("id") to notice.getLong("at")
        if (!notice.isNull("until") && System.currentTimeMillis() >= notice.getLong("until")) return false
        val drawn = drawn(context, group)
        if ((drawn[id] ?: 0) >= at) return false
        val asks = notice.optBoolean("asks")
        if (!asks) draw(context, group, notice)
        drawn[id] = at
        keepDrawn(context, group, drawn)
        return asks
    }

    // ---- on the screen ----

    /**
     * The channel of Android for what Dart calls [kind], `timers`, `workout` or `reminders`, made when it
     * is first needed. A plan kept by an earlier version says `reminders` too, and comes on the new channel.
     */
    private fun channel(context: Context, kind: String): String {
        val id = if (kind == TIMERS || kind == WORKOUT) kind else REMINDERS
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return id
        val notifications = notifications(context)
        val name = JSONObject(kept(context).getString("channels", null) ?: "{}").optString(kind, kind)
        // Android keeps what a channel was made with, and what the person chose for it since: only
        // the name is taken from here again.
        val channel = if (id != REMINDERS) {
            NotificationChannel(id, name, NotificationManager.IMPORTANCE_MAX).apply {
                setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
                vibrationPattern = longArrayOf(0, 400, 200, 400)
            }
        } else {
            // Reminders the person had switched off in the settings of the phone stay switched off.
            val off = notifications.getNotificationChannel(REMINDERS_BEFORE)?.importance == NotificationManager.IMPORTANCE_NONE
            NotificationChannel(id, name, if (off) NotificationManager.IMPORTANCE_NONE else NotificationManager.IMPORTANCE_HIGH)
        }
        channel.enableVibration(true)
        notifications.createNotificationChannel(channel)
        // After the new one is made: what the old one still shows goes with it, and the settings of
        // the phone do not list two of the same name.
        if (id == REMINDERS) notifications.deleteNotificationChannel(REMINDERS_BEFORE)
        return id
    }

    private fun text(from: JSONObject, name: String): String? = if (from.isNull(name)) null else from.getString(name)

    /** [bare]: without its buttons, after one of them was tapped. */
    private fun draw(context: Context, group: String?, notice: JSONObject, bare: Boolean = false) {
        val (id, at) = notice.getInt("id") to notice.getLong("at")
        val channel = channel(context, notice.getString("channel"))
        val rings = channel != REMINDERS
        val quiet = notice.optBoolean("quiet") || bare
        val builder = NotificationCompat.Builder(context, channel)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(notice.getString("title"))
            .setContentText(text(notice, "body"))
            .setStyle(NotificationCompat.BigTextStyle().bigText(text(notice, "body")))
            .setContentIntent(open(context, id, notice.getString("path")))
            .setAutoCancel(true)
            .setCategory(category(channel))
            .setPriority(if (rings) NotificationCompat.PRIORITY_MAX else NotificationCompat.PRIORITY_HIGH)
            .setOngoing(notice.optBoolean("ongoing"))
            .setSilent(quiet)
            .setOnlyAlertOnce(quiet)
        // Before Android 8 there are no channels: each notification says by itself that it sounds.
        if (!quiet) builder.setDefaults(NotificationCompat.DEFAULT_ALL)
        clock(builder, notice)
        if (channel == WORKOUT) {
            builder.setGroup(WORKOUT_BUNDLE)
            // Android 16 may keep what is going on now on top, with its clock beside the hour.
            if (notice.optBoolean("ongoing")) builder.setRequestPromotedOngoing(true)
        } else if (channel == REMINDERS && group != null) {
            builder.setGroup(REMINDERS_BUNDLE)
        }
        // With another to take its place at that very moment it is not timed: Android would take that one off.
        val followed = group != null && !notice.isNull("until") && plan(context, group).notices.any { it.getInt("id") == id && it.getLong("at") == notice.getLong("until") }
        if (!notice.isNull("until") && !followed) builder.setTimeoutAfter((notice.getLong("until") - System.currentTimeMillis()).coerceAtLeast(1))
        notice.optJSONObject("locked")?.let { locked ->
            // A locked screen is read by others too: there it says only this.
            val public = NotificationCompat.Builder(context, channel)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(locked.getString("title"))
                .setContentText(text(locked, "body"))
            clock(public, notice)
            builder.setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(public.build())
        }
        if (!bare) {
            val buttons = notice.optJSONArray("buttons") ?: JSONArray()
            for (index in 0 until buttons.length()) {
                val button = buttons.getJSONObject(index)
                builder.addAction(0, button.getString("label"), press(context, group, id, at, index, button.getString("tick")))
            }
            notice.optJSONObject("scale")?.let { scale ->
                builder.setStyle(NotificationCompat.DecoratedCustomViewStyle())
                builder.setCustomBigContentView(scaleView(context, R.layout.notice_scale, group, notice, scale, buttons.length()))
                // Sliding in, it has the scale too, in the little room there is: Android would show only
                // the title and the buttons there.
                builder.setCustomHeadsUpContentView(scaleView(context, R.layout.notice_scale_peek, group, notice, scale, buttons.length()))
            }
        }
        val built = builder.build()
        if (notice.optBoolean("insistent") && !bare) built.flags = built.flags or Notification.FLAG_INSISTENT
        notifications(context).notify(id, built)
        if (channel == REMINDERS && group != null) putAbove(context, notice)
    }

    private fun category(channel: String) = when (channel) {
        TIMERS -> NotificationCompat.CATEGORY_ALARM
        WORKOUT -> NotificationCompat.CATEGORY_WORKOUT
        else -> NotificationCompat.CATEGORY_REMINDER
    }

    /** A clock that runs by itself: down to a moment, or up from one. */
    private fun clock(builder: NotificationCompat.Builder, notice: JSONObject) {
        val down = !notice.isNull("countsTo")
        if (!down && notice.isNull("countsFrom")) return
        builder.setWhen(notice.getLong(if (down) "countsTo" else "countsFrom")).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(down)
    }

    /** The line the reminders lie under when there are more of them. It says only what they are, and makes no sound. */
    private fun putAbove(context: Context, notice: JSONObject) {
        val name = JSONObject(kept(context).getString("channels", null) ?: "{}").optString(REMINDERS_BEFORE, REMINDERS_BEFORE)
        val above = NotificationCompat.Builder(context, REMINDERS)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(name)
            .setGroup(REMINDERS_BUNDLE)
            .setGroupSummary(true)
            .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
            .setAutoCancel(true)
            .setContentIntent(open(context, REMINDERS_ABOVE, "/"))
        // It goes with the last of them, and that is the one drawn last: they stay until their day ends.
        if (!notice.isNull("until")) above.setTimeoutAfter((notice.getLong("until") - System.currentTimeMillis()).coerceAtLeast(1))
        notifications(context).notify(REMINDERS_ABOVE, above.build())
    }

    /**
     * Takes notifications off the screen, and with the last reminder the line above them. All at once:
     * Android takes a moment over each, and until then still tells of one that was taken off just before.
     */
    private fun takeOff(context: Context, ids: Set<Int>) {
        if (ids.isEmpty()) return
        val notifications = notifications(context)
        val shown = notifications.activeNotifications
        ids.forEach(notifications::cancel)
        if (shown.any { it.id == REMINDERS_ABOVE } && shown.none { it.id !in ids && it.id != REMINDERS_ABOVE && it.notification.group == REMINDERS_BUNDLE }) {
            notifications.cancel(REMINDERS_ABOVE)
        }
    }

    /**
     * A notification with a scale, open (notice_scale) or sliding in (notice_scale_peek): its words,
     * and one touch for each step. The words at either end are only in the open one.
     */
    private fun scaleView(context: Context, layout: Int, group: String?, notice: JSONObject, scale: JSONObject, buttons: Int): RemoteViews {
        val view = RemoteViews(context.packageName, layout)
        view.setTextViewText(R.id.scale_title, notice.getString("title"))
        if (layout == R.layout.notice_scale) {
            view.setTextViewText(R.id.scale_low, scale.getString("low"))
            view.setTextViewText(R.id.scale_high, scale.getString("high"))
        }
        val asked = scale.getJSONArray("steps")
        for ((index, step) in steps.withIndex()) {
            if (index >= asked.length()) {
                view.setViewVisibility(step, View.GONE)
                continue
            }
            val button = asked.getJSONObject(index)
            view.setViewVisibility(step, View.VISIBLE)
            view.setTextViewText(step, button.getString("label"))
            view.setContentDescription(step, button.getString("name"))
            view.setOnClickPendingIntent(step, press(context, group, notice.getInt("id"), notice.getLong("at"), buttons + index, button.getString("tick")))
        }
        return view
    }

    /**
     * Opens the app at [path]. The number of the notification tells these apart for Android. No address
     * is put into the intent: Flutter would take it for a link and look for a screen of that name.
     */
    private fun open(context: Context, id: Int, path: String): PendingIntent {
        val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)!!
            .setAction(NowNotice.OPEN)
            .putExtra("path", path)
        return PendingIntent.getActivity(context, id, intent, FLAGS)
    }

    private fun press(context: Context, group: String?, id: Int, at: Long, index: Int, tick: String): PendingIntent =
        NowNotice.tickOff(context, id * NowNotice.BUTTONS + index, tick) { putExtra("notice", id).putExtra("group", group).putExtra("at", at) }

    /** A button was tapped: it goes at once. One that stays loses its buttons; any other goes whole. */
    fun pressed(context: Context, intent: Intent) {
        val id = intent.getIntExtra("notice", 0)
        // A button of the notification "now", which draws itself anew.
        if (id == 0) return
        val at = intent.getLongExtra("at", 0)
        val group = intent.getStringExtra("group")
        val notice = group?.let { plan(context, it).notices.firstOrNull { one -> one.getInt("id") == id && one.getLong("at") == at } }
        if (notice != null && notice.optBoolean("ongoing")) draw(context, group, notice, bare = true) else takeOff(context, setOf(id))
    }

    /** Nobody is logged in any more: nothing planned and nothing on the screen stays. */
    fun forget(context: Context) {
        val alarms = context.getSystemService(AlarmManager::class.java)
        for (group in groups(context)) {
            for (notice in plan(context, group).notices) alarms.cancel(wake(context, group, notice))
        }
        val plugin = kept(context).getBoolean("plugin", true)
        kept(context).edit().clear().putBoolean("plugin", plugin).commit()
        notifications(context).cancelAll()
    }

    /** What is on the screen now, for the scenarios on the emulator. */
    private fun shown(context: Context): List<Map<String, Any?>> = notifications(context).activeNotifications.map { shown ->
        val notice = shown.notification
        val channel = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) notice.channelId else null
        mapOf(
            "id" to shown.id,
            // As Dart calls it.
            "channel" to if (channel == REMINDERS) REMINDERS_BEFORE else channel,
            // 4 and above: Android lets it slide in over the screen. 0: the person switched the channel off.
            "importance" to channel?.let { notifications(context).getNotificationChannel(it)?.importance },
            "title" to notice.extras.getCharSequence(Notification.EXTRA_TITLE)?.toString(),
            "text" to notice.extras.getCharSequence(Notification.EXTRA_TEXT)?.toString(),
            "buttons" to (notice.actions ?: emptyArray()).map { it.title.toString() },
            "ongoing" to (notice.flags and Notification.FLAG_ONGOING_EVENT != 0),
            "scale" to (notice.bigContentView != null),
            "bundle" to notice.group,
            "above" to (shown.id == REMINDERS_ABOVE),
            // Whether it asks for a place on top. Whether it gets one is up to Android (a later update of 16)
            // and to the person: the emulator does not know this yet.
            "asksForTop" to notice.extras.getBoolean("android.requestPromotedOngoing"),
        )
    }

    /**
     * Sends what a button of a notification on the screen sends under a finger, for the scenarios on
     * the emulator: the button with this word, or the step of a scale that writes down this line.
     * With neither it is the notification itself, which opens the app.
     * False when the notification is not there or has no such button.
     */
    private fun tap(context: Context, id: Int, label: String?, index: Int, tick: String?): Boolean {
        val shown = notifications(context).activeNotifications.firstOrNull { it.id == id } ?: return false
        val touch = if (tick == null && label == null) {
            shown.notification.contentIntent
        } else if (tick == null) {
            shown.notification.actions?.firstOrNull { it.title.toString() == label }?.actionIntent
        } else {
            NowNotice.tickOn(context, id * NowNotice.BUTTONS + index, tick)
        }
        touch?.send() ?: return false
        return true
    }

    // ---- the version before ----

    /**
     * Up to 0.3.0 reminders and timers were planned through a plugin, which is gone. What it had
     * planned must neither come a second time nor stay behind: Android is told to forget it, what it
     * left on the screen is taken off, and its notes are deleted. Dart plans all of it anew here.
     */
    fun forgetPlugin(context: Context) {
        val plugin = context.getSharedPreferences(PLUGIN_PLANS, Context.MODE_PRIVATE)
        if (!plugin.contains(PLUGIN_PLANS) && !kept(context).getBoolean("plugin", true)) return
        val alarms = context.getSystemService(AlarmManager::class.java)
        // Whatever the plugin left there: notes that cannot be read are deleted like the others.
        val planned = try {
            JSONArray(plugin.getString(PLUGIN_PLANS, null) ?: "[]")
        } catch (_: Exception) {
            JSONArray()
        }
        val receiver = Intent().setComponent(ComponentName(context.packageName, PLUGIN_RECEIVER))
        for (index in 0 until planned.length()) {
            val id = planned.optJSONObject(index)?.optInt("id") ?: continue
            PendingIntent.getBroadcast(context, id, receiver, PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE)?.let {
                alarms.cancel(it)
                it.cancel()
            }
        }
        // Whatever of the app is on the screen now is the plugin's, except the notification "now".
        for (shown in notifications(context).activeNotifications) {
            if (shown.id != NowNotice.ID) notifications(context).cancel(shown.id)
        }
        context.deleteSharedPreferences(PLUGIN_PLANS)
        context.deleteSharedPreferences(PLUGIN_NOTES)
        kept(context).edit().putBoolean("plugin", false).commit()
    }

    private const val PLUGIN_PLANS = "scheduled_notifications"
    private const val PLUGIN_NOTES = "notification_plugin_cache"
    private const val PLUGIN_RECEIVER = "com.dexterous.flutterlocalnotifications.ScheduledNotificationReceiver"
}
