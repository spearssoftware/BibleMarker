package app.biblemarker.review

import android.app.Activity
import android.os.SystemClock
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.google.android.play.core.review.ReviewManagerFactory

/** A slower answer than this would put the card up after the reader has moved on. */
private const val MAX_WAIT_MS = 2000L

@TauriPlugin
class AppReviewPlugin(private val activity: Activity) : Plugin(activity) {
    @Command
    fun requestReview(invoke: Invoke) {
        val startedAt = SystemClock.elapsedRealtime()
        val manager = ReviewManagerFactory.create(activity)
        manager.requestReviewFlow().addOnCompleteListener { request ->
            val inTime = SystemClock.elapsedRealtime() - startedAt <= MAX_WAIT_MS
            // The request fails without the Play Store, or for a copy it did not install.
            val requested = request.isSuccessful && inTime && !activity.isFinishing && !activity.isDestroyed &&
                runCatching { manager.launchReviewFlow(activity, request.result) }.isSuccess
            invoke.resolve(JSObject().put("requested", requested))
        }
    }
}
