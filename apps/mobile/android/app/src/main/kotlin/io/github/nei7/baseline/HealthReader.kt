package io.github.nei7.baseline

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.health.connect.HealthConnectException
import android.health.connect.HealthConnectManager
import android.health.connect.HealthPermissions
import android.health.connect.ReadRecordsRequestUsingFilters
import android.health.connect.ReadRecordsResponse
import android.health.connect.TimeInstantRangeFilter
import android.health.connect.datatypes.HeartRateRecord
import android.health.connect.datatypes.HeartRateVariabilityRmssdRecord
import android.health.connect.datatypes.InstantRecord
import android.health.connect.datatypes.Record
import android.health.connect.datatypes.RespiratoryRateRecord
import android.health.connect.datatypes.RestingHeartRateRecord
import android.health.connect.datatypes.SleepSessionRecord
import android.health.connect.datatypes.StepsRecord
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.OutcomeReceiver
import android.os.ext.SdkExtensions
import androidx.annotation.RequiresApi
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.time.Instant
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * What straps, watches and the phone itself wrote down in Health Connect, handed to Dart as it is:
 * which records make a night, and which hour steps belong to, is worked out there
 * (lib/domain/nights.dart, lib/domain/signals.dart). Only the Health Connect that is a part of
 * Android is used, from version 14 on, so it takes neither a library nor anything of Google's.
 */
class HealthReader(private val context: Context) {
    /** Without a screen there is nobody to ask. */
    private val activity = context as? Activity

    /** Whoever waits for the person to answer a question of Android, and the permission it is about. */
    private var waiting: Pair<String, MethodChannel.Result>? = null
    private val reading = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())

    fun answer(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "available" -> result.success(available())
            "allowed" -> result.success(allowed(permissionsFor(call.arguments as String).first()))
            "ask" -> {
                val permissions = permissionsFor(call.arguments as String)
                ask(if (knowsBackground()) permissions + IN_BACKGROUND else permissions, permissions.first(), result)
            }
            "allowedWhileClosed" -> result.success(if (knowsBackground()) allowed(IN_BACKGROUND) else null)
            "askWhileClosed" -> ask(if (knowsBackground()) arrayOf(IN_BACKGROUND) else emptyArray(), IN_BACKGROUND, result)
            "syncHourly" -> {
                NightsJob.keep(context, call.arguments as Boolean)
                result.success(null)
            }
            "syncOn" -> {
                NightsJob.goOn(context)
                result.success(null)
            }
            "openSettings" -> {
                openSettings()
                result.success(null)
            }
            "read" -> read(Instant.ofEpochMilli(call.argument<Long>("from")!!), Instant.ofEpochMilli(call.argument<Long>("to")!!), result)
            "signals" -> signals(call, result)
            else -> result.notImplemented()
        }
    }

    fun close() = reading.shutdown()

    private fun available() =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE && context.getSystemService(HealthConnectManager::class.java) != null

    /** Reading while the app is closed is a part of Android 15, and came to 14 with an update. */
    private fun knowsBackground() = available() &&
        (Build.VERSION.SDK_INT > Build.VERSION_CODES.UPSIDE_DOWN_CAKE || SdkExtensions.getExtensionVersion(Build.VERSION_CODES.UPSIDE_DOWN_CAKE) >= BACKGROUND_SINCE)

    private fun allowed(permission: String) = available() && context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    /** Asks for [permissions] and answers whether the [needed] one is there. */
    private fun ask(permissions: Array<String>, needed: String, result: MethodChannel.Result) {
        if (activity == null || !available() || permissions.all(::allowed)) return result.success(allowed(needed))
        // Asked twice: the earlier one stops waiting, the answer goes to the later.
        waiting?.second?.success(false)
        waiting = needed to result
        activity.requestPermissions(permissions, REQUEST)
    }

    fun answered() {
        waiting?.let { (needed, result) -> result.success(allowed(needed)) }
        waiting = null
    }

    /** What this app may read. Since Android 15 only the system opens that screen, so there it is the first one of Health Connect. */
    private fun openSettings() {
        if (activity == null || !available()) return
        val mine = Intent(HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS).putExtra(Intent.EXTRA_PACKAGE_NAME, activity.packageName)
        try {
            activity.startActivity(mine)
        } catch (_: SecurityException) {
            activity.startActivity(Intent(HEALTH_SETTINGS))
        }
    }

    private fun read(from: Instant, to: Instant, result: MethodChannel.Result) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE || !allowed(HealthPermissions.READ_SLEEP)) {
            return result.error("not_allowed", "Sleep may not be read", null)
        }
        handOver(result) { everything(from, to) }
    }

    private fun signals(call: MethodCall, result: MethodChannel.Result) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return result.error("not_allowed", "Nothing to read from", null)
        val to = Instant.ofEpochMilli(call.argument<Long>("to")!!)
        val stepsFrom = call.argument<Long>("stepsFrom")?.let(Instant::ofEpochMilli)
        val heartFrom = call.argument<Long>("heartFrom")?.let(Instant::ofEpochMilli)
        handOver(result) {
            val steps = steps(stepsFrom, to)
            val heart = heart(heartFrom, to)
            val apps = steps.map { it["source"] as String } + heart.keys
            mapOf("steps" to steps, "heart" to heart, "apps" to apps.distinct().associateWith(::nameOf))
        }
    }

    /** Reads away from the screen, and answers on it. */
    private fun handOver(result: MethodChannel.Result, what: () -> Map<String, Any>) = reading.execute {
        val found = runCatching(what)
        main.post {
            found.fold(result::success) { result.error("unreadable", it.message, null) }
        }
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun steps(from: Instant?, to: Instant): List<Map<String, Any>> {
        if (from == null) return emptyList()
        return all(StepsRecord::class.java, HealthPermissions.READ_STEPS, spanOf(from, to)).map {
            mapOf<String, Any>(
                "source" to it.metadata.dataOrigin.packageName.orEmpty(),
                "start" to it.startTime.epochSecond,
                "end" to it.endTime.epochSecond,
                "count" to it.count,
            )
        }
    }

    /** A watch may write the pulse down every second, so the numbers of each app go side by side and not one by one. */
    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun heart(from: Instant?, to: Instant): Map<String, Map<String, LongArray>> {
        if (from == null) return emptyMap()
        return all(HeartRateRecord::class.java, HealthPermissions.READ_HEART_RATE, spanOf(from, to))
            .groupBy { it.metadata.dataOrigin.packageName.orEmpty() }
            .mapValues { (_, records) ->
                val samples = records.flatMap { it.samples }
                mapOf(
                    "at" to LongArray(samples.size) { samples[it].time.epochSecond },
                    "beats" to LongArray(samples.size) { samples[it].beatsPerMinute },
                )
            }
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun spanOf(from: Instant, to: Instant) = TimeInstantRangeFilter.Builder().setStartTime(from).setEndTime(to).build()

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun everything(from: Instant, to: Instant): Map<String, Any> {
        val span = spanOf(from, to)
        val sleep = all(SleepSessionRecord::class.java, HealthPermissions.READ_SLEEP, span)
        val packages = sleep.map { it.metadata.dataOrigin.packageName.orEmpty() }.toSet()
        return mapOf(
            "sleep" to sleep.map { session ->
                mapOf(
                    "source" to session.metadata.dataOrigin.packageName.orEmpty(),
                    "start" to session.startTime.toEpochMilli(),
                    "end" to session.endTime.toEpochMilli(),
                    "offset" to session.endZoneOffset.totalSeconds,
                    "modified" to session.metadata.lastModifiedTime.toEpochMilli(),
                    "stages" to session.stages.map { listOf(it.type, it.startTime.toEpochMilli(), it.endTime.toEpochMilli()) },
                )
            },
            "restingHr" to samples(RestingHeartRateRecord::class.java, HealthPermissions.READ_RESTING_HEART_RATE, span) { it.beatsPerMinute.toDouble() },
            "hrv" to samples(HeartRateVariabilityRmssdRecord::class.java, HealthPermissions.READ_HEART_RATE_VARIABILITY, span) { it.heartRateVariabilityMillis },
            "breaths" to samples(RespiratoryRateRecord::class.java, HealthPermissions.READ_RESPIRATORY_RATE, span) { it.rate },
            "apps" to packages.associateWith(::nameOf),
        )
    }

    /** The name of an app that has been uninstalled is gone with it; its package is all that is left. */
    private fun nameOf(app: String): String = try {
        context.packageManager.run { getApplicationLabel(getApplicationInfo(app, 0)).toString() }
    } catch (_: PackageManager.NameNotFoundException) {
        app
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun <T : InstantRecord> samples(kind: Class<T>, permission: String, span: TimeInstantRangeFilter, value: (T) -> Double) =
        all(kind, permission, span).map {
            mapOf(
                "source" to it.metadata.dataOrigin.packageName.orEmpty(),
                "at" to it.time.toEpochMilli(),
                "offset" to it.zoneOffset.totalSeconds,
                "value" to value(it),
            )
        }

    /** Every record of a kind, page after page. None when the person did not allow this kind. */
    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun <T : Record> all(kind: Class<T>, permission: String, span: TimeInstantRangeFilter): List<T> {
        if (!allowed(permission)) return emptyList()
        val manager = context.getSystemService(HealthConnectManager::class.java)
        val found = mutableListOf<T>()
        var page = FIRST_PAGE
        do {
            val request = ReadRecordsRequestUsingFilters.Builder(kind).setTimeRangeFilter(span).setPageSize(PAGE_SIZE)
            if (page != FIRST_PAGE) request.setPageToken(page)
            val response = CompletableFuture<ReadRecordsResponse<T>>()
            manager.readRecords(request.build(), Runnable::run, object : OutcomeReceiver<ReadRecordsResponse<T>, HealthConnectException> {
                override fun onResult(result: ReadRecordsResponse<T>) {
                    response.complete(result)
                }

                override fun onError(error: HealthConnectException) {
                    response.completeExceptionally(error)
                }
            })
            val records = response.get(TIMEOUT_SECONDS, TimeUnit.SECONDS)
            found += records.records
            page = records.nextPageToken
        } while (page != FIRST_PAGE)
        return found
    }

    companion object {
        const val CHANNEL = "baseline/health"
        const val REQUEST = 4202
        private const val HEALTH_SETTINGS = "android.health.connect.action.HEALTH_HOME_SETTINGS"
        private const val PAGE_SIZE = 1000
        private const val TIMEOUT_SECONDS = 30L

        /** The version of the extensions of Android 14 that knows [IN_BACKGROUND]. */
        private const val BACKGROUND_SINCE = 13

        /** Health Connect says the same after the last page: there is no page to ask for. */
        private const val FIRST_PAGE = -1L

        /** What Android is asked for, by what the person switches on (HealthKind). Nothing can be read without the first. */
        private fun permissionsFor(kind: String) = when (kind) {
            "steps" -> arrayOf(HealthPermissions.READ_STEPS)
            "heart" -> arrayOf(HealthPermissions.READ_HEART_RATE)
            else -> arrayOf(
                HealthPermissions.READ_SLEEP,
                HealthPermissions.READ_RESTING_HEART_RATE,
                HealthPermissions.READ_HEART_RATE_VARIABILITY,
                HealthPermissions.READ_RESPIRATORY_RATE,
            )
        }
        private const val IN_BACKGROUND = HealthPermissions.READ_HEALTH_DATA_IN_BACKGROUND
    }
}
