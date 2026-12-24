package io.github.nei7.baseline

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context

/**
 * About every hour, also when the app is closed: what a strap wrote down since is fetched from it,
 * and its nights go to the server, like those other straps and watches left in Health Connect, and
 * like the time the phone itself was in use. What is a night and what is sent is up to Dart
 * (nightsWhileClosed in main.dart); this only wakes it up.
 */
class NightsJob : JobService() {
    private val asked = mutableMapOf<Int, () -> Unit>()

    override fun onStartJob(parameters: JobParameters): Boolean {
        val done = { jobFinished(parameters, false) }
        asked[parameters.jobId] = done
        QuietDart.nights.ask(applicationContext, done)
        return true
    }

    /** The connection is gone, or the app was told to stop. Not tried again at once: the next hour will do. */
    override fun onStopJob(parameters: JobParameters): Boolean {
        asked.remove(parameters.jobId)?.let(QuietDart.nights::giveUp)
        return false
    }

    companion object {
        /** The hourly job, and the one that lets a round under way go on when the person leaves the app. */
        private const val ID = 1
        private const val GO_ON_ID = 2
        private const val HOUR_MS = 3_600_000L

        fun goOn(context: Context) {
            context.getSystemService(JobScheduler::class.java)
                .schedule(JobInfo.Builder(GO_ON_ID, ComponentName(context, NightsJob::class.java)).setOverrideDeadline(0).build())
        }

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
