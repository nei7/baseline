package io.github.nei7.baseline

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** The moment the notification "now" changes, a phone that has started or changed its clock, and a tap on its button. */
class NowReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != NowNotice.TICK) return NowNotice.show(context)
        NowNotice.tick(context, intent.getStringExtra("tick") ?: return)
        val pending = goAsync()
        QuietDart.ticks.ask(context.applicationContext) { pending.finish() }
    }
}
