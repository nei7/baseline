package io.github.nei7.baseline

import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.util.TimeZone

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        // Dart knows the offset of the phone's time zone, and not its name ("Europe/Warsaw").
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "baseline/device").setMethodCallHandler { call, result ->
            if (call.method == "timeZone") result.success(TimeZone.getDefault().id) else result.notImplemented()
        }
    }
}
