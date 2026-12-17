package com.pulsefit.gymsaas.liveactivity

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationManagerCompat

class WorkoutLiveActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.getStringExtra(EXTRA_ACTION) ?: return
    if (action == ACTION_STOP) {
      try {
        NotificationManagerCompat.from(context).cancel(PulseFitLiveActivityModule.NOTIFICATION_ID)
      } catch (_: SecurityException) {
        // Ignore if notification permission was revoked externally.
      }
    }
    actionListener?.invoke(
      mapOf(
        "action" to action,
        "timestampMs" to System.currentTimeMillis()
      )
    )
  }

  companion object {
    const val EXTRA_ACTION = "pulsefit_live_action"
    const val ACTION_NEXT_METRIC = "NEXT_METRIC"
    const val ACTION_STOP = "STOP_LIVE_TRACK"

    @Volatile
    var actionListener: ((Map<String, Any?>) -> Unit)? = null
  }
}
