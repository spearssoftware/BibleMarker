package app.biblemarker.review

import android.app.Activity
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.google.android.play.core.review.ReviewManagerFactory

@TauriPlugin
class AppReviewPlugin(private val activity: Activity) : Plugin(activity) {
    @Command
    fun requestReview(invoke: Invoke) {
        val manager = ReviewManagerFactory.create(activity)
        manager.requestReviewFlow().addOnCompleteListener { request ->
            // Fails without the Play Store, or for a copy it did not install.
            if (!request.isSuccessful || activity.isFinishing || activity.isDestroyed) {
                invoke.resolve(JSObject().put("requested", false))
                return@addOnCompleteListener
            }
            manager.launchReviewFlow(activity, request.result).addOnCompleteListener {
                invoke.resolve(JSObject().put("requested", true))
            }
        }
    }
}
