package io.github.nei7.baseline

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.embedding.engine.dart.DartExecutor
import io.flutter.FlutterInjector
import io.flutter.plugin.common.MethodChannel

/** The moment the notification "now" changes, a phone that has started or changed its clock, and a tap on its button. */
class NowReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != NowNotice.TICK) return NowNotice.show(context)
        NowNotice.tick(context, intent.getStringExtra("tick") ?: return)
        val pending = goAsync()
        NowDart.takeTicks(context.applicationContext) { pending.finish() }
    }
}

/**
 * The Dart that takes in what was ticked off: the open app, which then shows it at once, or one
 * without a screen (tickedOff in main.dart) that lives only as long as there is something to take in.
 * Everything here happens on the main thread.
 */
object NowDart {
    /** Android stops whoever takes ten seconds. A tick that was not taken in by then waits for the app to open. */
    private const val LIMIT_MS = 9_000L

    /** The way to the open app, set by MainActivity. */
    var app: MethodChannel? = null

    private val main = Handler(Looper.getMainLooper())
    private var engine: FlutterEngine? = null
    private var channel: MethodChannel? = null
    private var ready = false
    private val waiting = mutableListOf<() -> Unit>()

    fun takeTicks(context: Context, done: () -> Unit) {
        waiting += done
        main.postDelayed({ finish(done) }, LIMIT_MS)
        val open = app
        when {
            open != null -> ask(open, done)
            engine == null -> start(context)
            ready -> ask(channel!!, done)
        }
    }

    private fun ask(channel: MethodChannel, done: () -> Unit) = channel.invokeMethod("ticked", null, object : MethodChannel.Result {
        override fun success(result: Any?) = finish(done)
        override fun error(code: String, message: String?, details: Any?) = finish(done)
        override fun notImplemented() = finish(done)
    })

    private fun finish(done: () -> Unit) {
        if (!waiting.remove(done)) return
        done()
        if (waiting.isNotEmpty()) return
        engine?.destroy()
        engine = null
        channel = null
        ready = false
    }

    private fun start(context: Context) {
        val started = FlutterEngine(context)
        engine = started
        channel = MethodChannel(started.dartExecutor.binaryMessenger, NowNotice.CHANNEL).also { channel ->
            channel.setMethodCallHandler { call, result ->
                if (call.method == "ready") {
                    ready = true
                    result.success(null)
                    waiting.toList().forEach { ask(channel, it) }
                } else {
                    NowNotice.answer(context, call, result)
                }
            }
        }
        val bundle = FlutterInjector.instance().flutterLoader().findAppBundlePath()
        started.dartExecutor.executeDartEntrypoint(DartExecutor.DartEntrypoint(bundle, "package:baseline/main.dart", "tickedOff"))
    }
}
