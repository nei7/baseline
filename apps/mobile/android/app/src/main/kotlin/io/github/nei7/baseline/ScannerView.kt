package io.github.nei7.baseline

import android.content.Context
import android.view.View
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import com.google.zxing.BarcodeFormat
import com.journeyapps.barcodescanner.BarcodeView
import com.journeyapps.barcodescanner.CameraPreview
import com.journeyapps.barcodescanner.DefaultDecoderFactory
import io.flutter.embedding.android.FlutterActivity
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodChannel
import io.flutter.plugin.common.StandardMessageCodec
import io.flutter.plugin.platform.PlatformView
import io.flutter.plugin.platform.PlatformViewFactory

/**
 * What the camera sees, read for barcodes by ZXing: on the phone, without Google's services and
 * without a connection. The permission is asked for before this is put on the screen (MainActivity).
 */
class ScannerView(private val activity: FlutterActivity, messenger: BinaryMessenger, id: Int) : PlatformView, DefaultLifecycleObserver {
    private val channel = MethodChannel(messenger, "baseline/scanner_$id")
    private val camera = BarcodeView(activity).apply {
        // Drawn together with the rest of the Flutter screen, rather than in a window of its own.
        isUseTextureView = true
        cameraSettings.isContinuousFocusEnabled = true
        decoderFactory = DefaultDecoderFactory(listOf(BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A))
        addStateListener(object : CameraPreview.StateListener {
            override fun previewSized() = Unit
            override fun previewStarted() = Unit
            override fun previewStopped() = Unit
            override fun cameraClosed() = Unit
            override fun cameraError(error: Exception) = channel.invokeMethod("failed", null)
        })
    }

    init {
        channel.setMethodCallHandler { call, result ->
            when (call.method) {
                // Only when the Dart side listens, so that nothing said is lost.
                "start" -> {
                    camera.decodeContinuous { found -> channel.invokeMethod("code", found.text) }
                    // Tells at once that the activity is in front, which starts the camera.
                    activity.lifecycle.addObserver(this)
                    result.success(null)
                }
                "light" -> {
                    camera.setTorch(call.arguments as Boolean)
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
    }

    override fun onResume(owner: LifecycleOwner) = camera.resume()

    override fun onPause(owner: LifecycleOwner) = camera.pause()

    override fun getView(): View = camera

    override fun dispose() {
        activity.lifecycle.removeObserver(this)
        channel.setMethodCallHandler(null)
        camera.stopDecoding()
        camera.pause()
    }
}

class ScannerViewFactory(private val activity: FlutterActivity, private val messenger: BinaryMessenger) : PlatformViewFactory(StandardMessageCodec.INSTANCE) {
    override fun create(context: Context, id: Int, args: Any?): PlatformView = ScannerView(activity, messenger, id)
}
