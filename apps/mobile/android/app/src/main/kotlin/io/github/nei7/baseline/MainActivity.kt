package io.github.nei7.baseline

import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.util.TimeZone

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        // Dart knows the offset of the phone's time zone, and not its name ("Europe/Warsaw").
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "baseline/device").setMethodCallHandler { call, result ->
            when (call.method) {
                "timeZone" -> result.success(TimeZone.getDefault().id)
                "shake" -> {
                    shake()
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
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
}
