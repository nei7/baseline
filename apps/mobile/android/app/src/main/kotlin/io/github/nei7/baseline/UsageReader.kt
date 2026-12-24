package io.github.nei7.baseline

import android.Manifest
import android.app.Activity
import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.provider.Settings
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.util.concurrent.Executors

/**
 * What Android remembers of how the phone was used, handed to Dart as it is: when the phone was in
 * use, and which app was in front, is worked out there (lib/domain/screen.dart). It only reads, and
 * only from Android itself (UsageStatsManager), so it takes neither a library nor anything of
 * Google's.
 */
class UsageReader(private val context: Context) {
    /** Without a screen nobody can be sent to the settings. */
    private val activity = context as? Activity
    private val reading = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())

    fun answer(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "allowed" -> result.success(allowed())
            "openAccess" -> result.success(openAccess())
            "read" -> read(call.argument<Long>("from")!!, call.argument<Long>("to")!!, call.argument<List<Int>>("kinds")!!.toSet(), result)
            else -> result.notImplemented()
        }
    }

    fun close() = reading.shutdown()

    /**
     * Whether the person let this app see how the phone is used. null before Android 9, which does
     * not say when the phone was locked: there is nothing to work the time out of.
     */
    private fun allowed(): Boolean? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return null
        val mode = context.getSystemService(AppOpsManager::class.java)
            .checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
        // As long as the person has not decided, Android goes by the permission, which it gives only to its own apps.
        if (mode != AppOpsManager.MODE_DEFAULT) return mode == AppOpsManager.MODE_ALLOWED
        return context.checkSelfPermission(Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED
    }

    /**
     * Opens the page of the settings where the person decides: the one about this app where the
     * phone has it (Android 10 and later), otherwise the list of all apps. False without a screen
     * and on a phone that has neither.
     */
    private fun openAccess(): Boolean {
        val screen = activity ?: return false
        val pages = listOf(
            Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.fromParts("package", screen.packageName, null)),
            Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS),
        )
        return pages.any { page -> runCatching { screen.startActivity(page) }.isSuccess }
    }

    /** Reads away from the screen, and answers on it. */
    private fun read(from: Long, to: Long, kinds: Set<Int>, result: MethodChannel.Result) = reading.execute {
        val found = runCatching { events(from, to, kinds) }
        main.post {
            found.fold(result::success) { result.error("unreadable", it.message, null) }
        }
    }

    /**
     * The events of the [kinds] Dart asks for, between two moments. A phone remembers tens of
     * thousands, so they go side by side and not one by one: the moment, the kind and the screen of
     * each, the screen as its place among all that are named. Android says nothing to an app that
     * is not allowed, and nothing until the phone is unlocked for the first time after it started:
     * neither is a failure.
     */
    private fun events(from: Long, to: Long, kinds: Set<Int>): Map<String, Any> {
        val moments = ArrayList<Long>()
        val whats = ArrayList<Int>()
        val wheres = ArrayList<Int>()
        val screens = LinkedHashMap<String, Int>()
        val found: UsageEvents? = context.getSystemService(UsageStatsManager::class.java).queryEvents(from, to)
        val event = UsageEvents.Event()
        while (found != null && found.getNextEvent(event)) {
            if (event.eventType !in kinds) continue
            moments += event.timeStamp
            whats += event.eventType
            wheres += screens.getOrPut("${event.packageName.orEmpty()}/${event.className.orEmpty()}") { screens.size }
        }
        return mapOf(
            "at" to moments.toLongArray(),
            "kinds" to whats.toIntArray(),
            "screens" to wheres.toIntArray(),
            "screenNames" to screens.keys.toList(),
            "names" to namesOf(screens.keys.map { it.substringBefore('/') }.toSet()),
            "homes" to homes(),
        )
    }

    /** What stands under the icon of each of the [packages] that has one. Of an app with several, the first. */
    private fun namesOf(packages: Set<String>): Map<String, String> = answering(Intent.CATEGORY_LAUNCHER)
        .filter { it.activityInfo.packageName in packages }
        .distinctBy { it.activityInfo.packageName }
        .associate { it.activityInfo.packageName to it.loadLabel(context.packageManager).toString() }

    /** The screens that are a home screen. One that stands for another is told under both names: Android writes down either. */
    private fun homes(): List<String> = answering(Intent.CATEGORY_HOME).flatMap {
        val screen = it.activityInfo
        listOfNotNull(screen.name, screen.targetActivity).map { name -> "${screen.packageName}/$name" }
    }.distinct()

    /** The screens that open on their own, in one of the two ways the manifest lets this app ask about (queries). */
    private fun answering(category: String): List<ResolveInfo> {
        @Suppress("DEPRECATION")
        return context.packageManager.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(category), 0)
    }

    companion object {
        const val CHANNEL = "baseline/usage"
    }
}
