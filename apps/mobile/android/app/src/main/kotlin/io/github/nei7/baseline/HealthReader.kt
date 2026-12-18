package io.github.nei7.baseline

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.health.connect.HealthConnectException
import android.health.connect.HealthConnectManager
import android.health.connect.HealthPermissions
import android.health.connect.ReadRecordsRequestUsingFilters
import android.health.connect.ReadRecordsResponse
import android.health.connect.TimeInstantRangeFilter
import android.health.connect.datatypes.HeartRateVariabilityRmssdRecord
import android.health.connect.datatypes.InstantRecord
import android.health.connect.datatypes.Record
import android.health.connect.datatypes.RespiratoryRateRecord
import android.health.connect.datatypes.RestingHeartRateRecord
import android.health.connect.datatypes.SleepSessionRecord
import android.os.Build
import android.os.OutcomeReceiver
import androidx.annotation.RequiresApi
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.time.Instant
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * What straps and watches wrote down in Health Connect, handed to Dart as it is: which records make
 * a night is worked out there (lib/domain/nights.dart). Only the Health Connect that is a part of
 * Android is used, from version 14 on, so it takes neither a library nor anything of Google's.
 */
class HealthReader(private val activity: Activity) {
    /** Whoever waits for the person to answer whether the nights may be read. */
    private var answer: MethodChannel.Result? = null
    private val reading = Executors.newSingleThreadExecutor()

    fun answer(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "available" -> result.success(available())
            "allowed" -> result.success(allowed(HealthPermissions.READ_SLEEP))
            "ask" -> ask(result)
            "openSettings" -> {
                openSettings()
                result.success(null)
            }
            "read" -> read(Instant.ofEpochMilli(call.argument<Long>("from")!!), Instant.ofEpochMilli(call.argument<Long>("to")!!), result)
            else -> result.notImplemented()
        }
    }

    fun close() = reading.shutdown()

    private fun available() =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE && activity.getSystemService(HealthConnectManager::class.java) != null

    private fun allowed(permission: String) = available() && activity.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    private fun ask(result: MethodChannel.Result) {
        if (!available() || PERMISSIONS.all(::allowed)) return result.success(allowed(HealthPermissions.READ_SLEEP))
        // Asked twice: the earlier one stops waiting, the answer goes to the later.
        answer?.success(false)
        answer = result
        activity.requestPermissions(PERMISSIONS, REQUEST)
    }

    fun answered() {
        answer?.success(allowed(HealthPermissions.READ_SLEEP))
        answer = null
    }

    /** What this app may read. Since Android 15 only the system opens that screen, so there it is the first one of Health Connect. */
    private fun openSettings() {
        if (!available()) return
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
        reading.execute {
            val found = runCatching { everything(from, to) }
            activity.runOnUiThread {
                found.fold(result::success) { result.error("unreadable", it.message, null) }
            }
        }
    }

    @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
    private fun everything(from: Instant, to: Instant): Map<String, Any> {
        val span = TimeInstantRangeFilter.Builder().setStartTime(from).setEndTime(to).build()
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
        activity.packageManager.run { getApplicationLabel(getApplicationInfo(app, 0)).toString() }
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
        val manager = activity.getSystemService(HealthConnectManager::class.java)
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

        /** Health Connect says the same after the last page: there is no page to ask for. */
        private const val FIRST_PAGE = -1L
        private val PERMISSIONS = arrayOf(
            HealthPermissions.READ_SLEEP,
            HealthPermissions.READ_RESTING_HEART_RATE,
            HealthPermissions.READ_HEART_RATE_VARIABILITY,
            HealthPermissions.READ_RESPIRATORY_RATE,
        )
    }
}
