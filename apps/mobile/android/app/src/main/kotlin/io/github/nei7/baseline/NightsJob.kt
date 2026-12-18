package io.github.nei7.baseline

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context

/**
 * About every hour, also when the app is closed: the nights that straps and watches left in Health
 * Connect go to the server. What is a night and what is sent is up to Dart (nightsWhileClosed in
 * main.dart); this only wakes it up.
 */
class NightsJob : JobService() {
    private var asked: (() -> Unit)? = null

    override fun onStartJob(parameters: JobParameters): Boolean {
        val done = { jobFinished(parameters, false) }
        asked = done
        QuietDart.nights.ask(applicationContext, done)
        return true
    }

    /** The connection is gone, or the app was told to stop. Not tried again at once: the next hour will do. */
    override fun onStopJob(parameters: JobParameters): Boolean {
        asked?.let(QuietDart.nights::giveUp)
        return false
    }

    companion object {
        /** The only job of the app. */
        private const val ID = 1
        private const val HOUR_MS = 3_600_000L

        fun keep(context: Context, on: Boolean) {
            val jobs = context.getSystemService(JobScheduler::class.java)
            if (!on) return jobs.cancel(ID)
            // Asked for anew, the hour would start again each time the app is opened.
            if (jobs.getPendingJob(ID)?.intervalMillis == HOUR_MS) return
            jobs.schedule(
                JobInfo.Builder(ID, ComponentName(context, NightsJob::class.java))
                    .setPeriodic(HOUR_MS)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true)
                    .build(),
            )
        }
    }
}
