package io.github.nei7.baseline

import android.content.Context
import android.os.Handler
import android.os.Looper
import io.flutter.FlutterInjector
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.embedding.engine.dart.DartExecutor
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel

/**
 * Dart that does one thing nobody has to look at: the open app, which then shows it at once, or one
 * without a screen ([entrypoint] in main.dart) that lives only as long as there is something to do.
 * Everything here happens on the main thread.
 */
class QuietDart private constructor(private val channelName: String, private val entrypoint: String, private val question: String, private val limitMs: Long) {
    /**
     * The way to the open app, set by MainActivity. There is only one Dart at a time: when the app
     * opens, the one without a screen ends, because the app does all of it by itself as it starts.
     * When the app closes, nobody waits for it any more.
     */
    var app: MethodChannel? = null
        set(open) {
            field = open
            waiting.toList().forEach(::finish)
        }

    private val main = Handler(Looper.getMainLooper())
    private var engine: FlutterEngine? = null
    private var health: HealthReader? = null
    private var usage: UsageReader? = null
    private var strap: StrapLink? = null
    private var channel: MethodChannel? = null
    private var ready = false
    private val waiting = mutableListOf<() -> Unit>()

    /** [done] is called when Dart has done it, has failed, or has run out of time. */
    fun ask(context: Context, done: () -> Unit) {
        waiting += done
        main.postDelayed({ finish(done) }, limitMs)
        val open = app
        when {
            open != null -> put(open, done)
            engine == null -> start(context)
            ready -> put(channel!!, done)
        }
    }

    /** Whoever asked is not there any more: [done] will not be called. */
    fun giveUp(done: () -> Unit) {
        if (waiting.remove(done)) rest()
    }

    private fun put(channel: MethodChannel, done: () -> Unit) = channel.invokeMethod(question, null, object : MethodChannel.Result {
        override fun success(result: Any?) = finish(done)
        override fun error(code: String, message: String?, details: Any?) = finish(done)
        override fun notImplemented() = finish(done)
    })

    private fun finish(done: () -> Unit) {
        if (!waiting.remove(done)) return
        done()
        rest()
    }

    private fun rest() {
        if (waiting.isNotEmpty()) return
        strap?.close()
        strap = null
        engine?.destroy()
        engine = null
        health?.close()
        health = null
        usage?.close()
        usage = null
        channel = null
        ready = false
    }

    private fun start(context: Context) {
        val started = FlutterEngine(context)
        engine = started
        val reader = HealthReader(context)
        health = reader
        val used = UsageReader(context)
        usage = used
        val messenger = started.dartExecutor.binaryMessenger
        val link = StrapLink(context, MethodChannel(messenger, StrapLink.CHANNEL))
        strap = link
        // The same channels the open app has, except those that need its screen.
        val answers: Map<String, (MethodCall, MethodChannel.Result) -> Unit> = mapOf(
            NowNotice.CHANNEL to { call, result -> NowNotice.answer(context, call, result) },
            HealthReader.CHANNEL to reader::answer,
            UsageReader.CHANNEL to used::answer,
            StrapLink.CHANNEL to link::answer,
        )
        for ((name, answer) in answers) {
            val opened = MethodChannel(messenger, name)
            if (name == channelName) channel = opened
            opened.setMethodCallHandler { call, result ->
                if (call.method == "ready") {
                    ready = true
                    result.success(null)
                    waiting.toList().forEach { put(opened, it) }
                } else {
                    answer(call, result)
                }
            }
        }
        val bundle = FlutterInjector.instance().flutterLoader().findAppBundlePath()
        started.dartExecutor.executeDartEntrypoint(DartExecutor.DartEntrypoint(bundle, "package:baseline/main.dart", entrypoint))
    }

    companion object {
        /**
         * Takes in what was tapped on the buttons of notifications, looks up what Dart asked to be
         * woken for, and plans the notifications anew. Android stops a receiver that takes ten
         * seconds; a tap that was not taken in by then waits for the app to open.
         */
        val ticks = QuietDart(NowNotice.CHANNEL, "tickedOff", "ticked", 9_000L)

        /**
         * Visits the strap and passes the nights on (NightsJob). A job has ten minutes; Dart leaves
         * the strap sooner by itself. What did not make it in time goes an hour later.
         */
        val nights = QuietDart(HealthReader.CHANNEL, "nightsWhileClosed", "sync", 570_000L)
    }
}
