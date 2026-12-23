package io.github.nei7.baseline

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * What Android wakes the app for: the moment the notification "now" changes or another one is due
 * (Notices.kt), a phone that has started or changed its clock, an app that was replaced by a newer
 * one, and a tap on a button of any of the notifications.
 */
class NowReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            null -> NowNotice.show(context)
            Notices.SHOW -> Notices.wokenFor(context, intent)
            NowNotice.TICK -> {
                // Written down first, and gone from the screen at once. Only then is Dart asked to take it in.
                NowNotice.tick(context, intent.getStringExtra("tick") ?: return)
                Notices.pressed(context, intent)
                askDart(context)
            }
            else -> {
                NowNotice.show(context)
                Notices.again(context)
                // A newer app may plan other things than the one before it did: Dart plans anew.
                if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) askDart(context)
            }
        }
    }

    private fun askDart(context: Context) {
        val pending = goAsync()
        QuietDart.ticks.ask(context.applicationContext) { pending.finish() }
    }
}
