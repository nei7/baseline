package io.github.nei7.baseline

import android.Manifest
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.media.ToneGenerator
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.util.TimeZone

class MainActivity : FlutterActivity() {
    /** Whoever waits for the person to answer whether the camera may be used. */
    private var cameraAnswer: MethodChannel.Result? = null

    /** The same for notifications. */
    private var noticesAnswer: MethodChannel.Result? = null
    private var health: HealthReader? = null
    private var usage: UsageReader? = null
    private var strap: StrapLink? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val messenger = flutterEngine.dartExecutor.binaryMessenger
        flutterEngine.platformViewsController.registry.registerViewFactory("baseline/scanner", ScannerViewFactory(this, messenger))
        Notices.forgetPlugin(applicationContext)
        val now = MethodChannel(messenger, NowNotice.CHANNEL)
        now.setMethodCallHandler { call, result ->
            when (call.method) {
                "opened" -> {
                    result.success(pathIn(intent))
                    intent?.removeExtra("path")
                }
                "ask" -> askForNotices(result)
                else -> NowNotice.answer(applicationContext, call, result)
            }
        }
        QuietDart.ticks.app = now
        val reader = HealthReader(this)
        health = reader
        QuietDart.nights.app = MethodChannel(messenger, HealthReader.CHANNEL).apply { setMethodCallHandler(reader::answer) }
        usage = UsageReader(this).also { MethodChannel(messenger, UsageReader.CHANNEL).setMethodCallHandler(it::answer) }
        val strapChannel = MethodChannel(messenger, StrapLink.CHANNEL)
        strap = StrapLink(this, strapChannel).also { strapChannel.setMethodCallHandler(it::answer) }
        // Dart knows the offset of the phone's time zone, and not its name ("Europe/Warsaw").
        MethodChannel(messenger, "baseline/device").setMethodCallHandler { call, result ->
            when (call.method) {
                "timeZone" -> result.success(TimeZone.getDefault().id)
                "shake" -> {
                    shake()
                    result.success(null)
                }
                "beep" -> {
                    beep(long = call.arguments as Boolean)
                    result.success(null)
                }
                "cameraAllowed" -> result.success(cameraAllowed())
                "askForCamera" -> askForCamera(result)
                "appSettings" -> {
                    startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
    }

    override fun cleanUpFlutterEngine(flutterEngine: FlutterEngine) {
        QuietDart.ticks.app = null
        QuietDart.nights.app = null
        health?.close()
        health = null
        usage?.close()
        usage = null
        strap?.close()
        strap = null
        super.cleanUpFlutterEngine(flutterEngine)
    }

    /** The screen a tap on a notification leads to. Opened again from the recent apps, the old tap does not count. */
    private fun pathIn(intent: Intent?): String? =
        intent?.takeIf { it.action == NowNotice.OPEN && it.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0 }?.getStringExtra("path")

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        pathIn(intent)?.let { QuietDart.ticks.app?.invokeMethod("open", it) }
    }

    /** A sound among the music, as loud as it: heard in headphones, and silent when the person made the music silent. */
    private fun beep(long: Boolean) {
        val lasts = if (long) 700 else 150
        try {
            val tone = ToneGenerator(AudioManager.STREAM_MUSIC, 90)
            tone.startTone(if (long) ToneGenerator.TONE_DTMF_D else ToneGenerator.TONE_DTMF_A, lasts)
            Handler(Looper.getMainLooper()).postDelayed({ tone.release() }, lasts + 100L)
        } catch (_: RuntimeException) {
            // Android has no room for one more sound now. The clock is still on the screen.
        }
    }

    private fun hasCamera() = packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)

    private fun cameraAllowed() = hasCamera() && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

    private fun askForCamera(result: MethodChannel.Result) {
        if (cameraAllowed() || !hasCamera()) return result.success(cameraAllowed())
        // Asked twice: the earlier one stops waiting, the answer goes to the later.
        cameraAnswer?.success(false)
        cameraAnswer = result
        requestPermissions(arrayOf(Manifest.permission.CAMERA), CAMERA_REQUEST)
    }

    private fun noticesAllowed() = getSystemService(NotificationManager::class.java).areNotificationsEnabled()

    /** Before Android 13 there is nothing to ask: notifications are on unless the person switched them off. */
    private fun askForNotices(result: MethodChannel.Result) {
        if (noticesAllowed() || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return result.success(noticesAllowed())
        noticesAnswer?.success(false)
        noticesAnswer = result
        requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), NOTICES_REQUEST)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == HealthReader.REQUEST) health?.answered()
        strap?.answered(requestCode)
        if (requestCode == NOTICES_REQUEST) {
            noticesAnswer?.success(noticesAllowed())
            noticesAnswer = null
        }
        if (requestCode != CAMERA_REQUEST) return
        cameraAnswer?.success(cameraAllowed())
        cameraAnswer = null
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        strap?.answered(requestCode)
    }

    // The phone's own vibration rather than Flutter's haptics: those are too faint for a phone lying on a bench.
    private fun shake() {
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            getSystemService(VibratorManager::class.java).defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            getSystemService(VIBRATOR_SERVICE) as Vibrator
        }
        vibrator.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 180, 90, 180), -1))
    }

    private companion object {
        const val CAMERA_REQUEST = 4201
        const val NOTICES_REQUEST = 4205
    }
}
