package io.github.nei7.baseline

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * The quiet notification that says what is on now. Dart works out what it says in the days ahead
 * (lib/domain/now.dart) and hands it over; here it only changes on time, so nothing of the app has
 * to run for it.
 *
 * What was tapped on a button of any notification of the app waits here until Dart has taken it
 * in: a line of text that only Dart reads (lib/domain/ticks.dart).
 */
object NowNotice {
    const val CHANNEL = "baseline/now"

    /** The channel of Android this one notification has to itself. */
    const val CHANNEL_ID = "now"

    /** Its number among the notifications of the app: 1 is the workout, from 10 the reminders, from 100 the kitchen. */
    const val ID = 40

    private fun kept(context: Context) = context.getSharedPreferences("now", Context.MODE_PRIVATE)

    /** What Dart asks for, from the open app and from the one without a screen alike. */
    fun answer(context: Context, call: MethodCall, result: MethodChannel.Result) {
        if (Notices.answer(context, call, result)) return
        when (call.method) {
            "keep" -> {
                val plan = call.arguments as String?
                kept(context).edit().apply { if (plan == null) remove("plan") else putString("plan", plan) }.commit()
                show(context)
                result.success(null)
            }
            "ticks" -> result.success(ticks(context))
            "tookIn" -> {
                keepTicks(context, ticks(context) - (call.arguments as String))
                result.success(null)
            }
            "forget" -> {
                // Nobody is logged in any more: nothing of the person stays, taps included.
                kept(context).edit().clear().commit()
                show(context)
                Notices.forget(context)
                result.success(null)
            }
            else -> result.notImplemented()
        }
    }

    private fun ticks(context: Context): List<String> {
        val kept = JSONArray(kept(context).getString("ticks", "[]"))
        return List(kept.length()) { kept.getString(it) }
    }

    private fun keepTicks(context: Context, ticks: List<String>) {
        kept(context).edit().putString("ticks", JSONArray(ticks).toString()).commit()
    }

    /** Written down before anything else, so that a tap is never lost, and the button goes away at once. */
    fun tick(context: Context, what: String) {
        keepTicks(context, (ticks(context) + what).distinct())
        show(context)
    }

    /** Shows what belongs to this moment, and asks to be woken up when that changes. */
    fun show(context: Context) {
        val notifications = context.getSystemService(NotificationManager::class.java)
        val alarms = context.getSystemService(AlarmManager::class.java)
        val wake = PendingIntent.getBroadcast(context, 0, Intent(context, NowReceiver::class.java), FLAGS)
        var now: JSONObject? = null
        var next: JSONObject? = null
        val plan = kept(context).getString("plan", null)?.let {
            try {
                JSONObject(it)
            } catch (_: JSONException) {
                null
            }
        }
        val frames = plan?.getJSONArray("frames") ?: JSONArray()
        for (index in 0 until frames.length()) {
            val frame = frames.getJSONObject(index)
            if (frame.getLong("at") > System.currentTimeMillis()) {
                next = frame
                break
            }
            now = frame
        }

        if (next == null) {
            alarms.cancel(wake)
        } else if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()) {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getLong("at"), wake)
        } else {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getLong("at"), wake)
        }

        if (plan == null || now == null || now.isNull("title")) return notifications.cancel(ID)
        notifications.notify(ID, draw(context, plan, now, notifications))
    }

    /**
     * The buttons of a frame, each as what it says and the line a tap writes down. A plan kept by a
     * version of the app that had one button says it the old way: the line in the frame, the word in
     * the plan.
     */
    private fun buttons(plan: JSONObject, frame: JSONObject): List<Pair<String, String>> {
        val asked = frame.optJSONArray("buttons")
        if (asked != null) return List(asked.length()) { asked.getJSONObject(it) }.map { it.getString("label") to it.getString("tick") }
        return if (frame.isNull("tick") || plan.isNull("done")) emptyList() else listOf(plan.getString("done") to frame.getString("tick"))
    }

    private fun draw(context: Context, plan: JSONObject, frame: JSONObject, notifications: NotificationManager): Notification {
        val name = plan.getString("channel")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            // Android leaves notifications of low importance out of the locked screen, so the quiet
            // comes from having no sound and no vibration.
            val channel = NotificationChannel(CHANNEL_ID, name, NotificationManager.IMPORTANCE_DEFAULT)
            channel.setSound(null, null)
            channel.enableVibration(false)
            channel.setShowBadge(false)
            notifications.createNotificationChannel(channel)
        }
        fun quiet() = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setShowWhen(false)

        val lines = frame.getJSONArray("lines").let { lines -> List(lines.length()) { lines.getString(it) } }
        val notice = quiet()
            .setContentTitle(frame.getString("title"))
            .setContentText(lines.firstOrNull())
            .setStyle(NotificationCompat.BigTextStyle().bigText(lines.joinToString("\n")))
            .setContentIntent(open(context, frame.getString("path")))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            // A locked screen is read by others too: there it says nothing about what is in the app.
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(quiet().setContentTitle(name).setContentText(plan.getString("locked")).build())
        // One of them tapped already and not taken in yet: no second tap, on any of them.
        val buttons = buttons(plan, frame)
        val waiting = ticks(context)
        if (buttons.none { (_, tick) -> tick in waiting }) {
            for ((index, button) in buttons.withIndex()) notice.addAction(0, button.first, tickOff(context, ID * BUTTONS + index, button.second))
        }
        return notice.build()
    }

    private fun open(context: Context, path: String): PendingIntent {
        val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)!!.setAction(OPEN).putExtra("path", path)
        return PendingIntent.getActivity(context, 0, intent, FLAGS)
    }

    /**
     * What a tap on a button sends. Android tells two of them apart by [code] and by the line, never
     * by what else they carry: so each button has a code of its own, and the line is in the address.
     */
    fun tickOff(context: Context, code: Int, tick: String, more: Intent.() -> Unit = {}): PendingIntent =
        PendingIntent.getBroadcast(context, code, tap(context, tick).apply(more), FLAGS)

    /** The one a button on the screen has, null when none has it. For the scenarios on the emulator. */
    fun tickOn(context: Context, code: Int, tick: String): PendingIntent? =
        PendingIntent.getBroadcast(context, code, tap(context, tick), PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE)

    private fun tap(context: Context, tick: String) = Intent(context, NowReceiver::class.java)
        .setAction(TICK)
        .setData(Uri.Builder().scheme("baseline").authority("tick").appendPath(tick).build())
        .putExtra("tick", tick)
        .addFlags(Intent.FLAG_RECEIVER_FOREGROUND)

    /** The buttons of one notification have codes of their own: its number, and then theirs. */
    const val BUTTONS = 16

    const val OPEN = "io.github.nei7.baseline.NOW_OPEN"
    const val TICK = "io.github.nei7.baseline.NOW_TICK"
    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
}
