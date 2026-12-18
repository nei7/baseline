package io.github.nei7.baseline

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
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

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val messenger = flutterEngine.dartExecutor.binaryMessenger
        flutterEngine.platformViewsController.registry.registerViewFactory("baseline/scanner", ScannerViewFactory(this, messenger))
        // Dart knows the offset of the phone's time zone, and not its name ("Europe/Warsaw").
        MethodChannel(messenger, "baseline/device").setMethodCallHandler { call, result ->
            when (call.method) {
                "timeZone" -> result.success(TimeZone.getDefault().id)
                "shake" -> {
                    shake()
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

    private fun hasCamera() = packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)

    private fun cameraAllowed() = hasCamera() && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

    private fun askForCamera(result: MethodChannel.Result) {
        if (cameraAllowed() || !hasCamera()) return result.success(cameraAllowed())
        // Asked twice: the earlier one stops waiting, the answer goes to the later.
        cameraAnswer?.success(false)
        cameraAnswer = result
        requestPermissions(arrayOf(Manifest.permission.CAMERA), CAMERA_REQUEST)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != CAMERA_REQUEST) return
        cameraAnswer?.success(cameraAllowed())
        cameraAnswer = null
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
    }
}
