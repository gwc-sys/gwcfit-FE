package com.pulsefit.gymsaas.liveactivity

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PulseFitLiveActivityModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PulseFitLiveActivity")

    Events("onLiveTrackAction")

    OnCreate {
      WorkoutLiveActionReceiver.actionListener = { event ->
        sendEvent("onLiveTrackAction", event)
      }
    }

    OnDestroy {
      WorkoutLiveActionReceiver.actionListener = null
    }

    AsyncFunction("getCapabilities") {
      val ctx = appContext.reactContext
      val canPost = ctx != null && hasNotificationPermission(ctx)
      mapOf(
        "platform" to "android",
        "nativeModuleAvailable" to true,
        "canShowLockScreenLive" to canPost,
        "supportsDynamicIsland" to false,
        "reason" to if (canPost) null else "PERMISSION_REQUIRED"
      )
    }

    AsyncFunction("startLiveActivity") { payload: Map<String, Any?> ->
      showOrUpdateNotification(payload)
    }

    AsyncFunction("updateLiveActivity") { payload: Map<String, Any?> ->
      showOrUpdateNotification(payload)
    }

    AsyncFunction("stopLiveActivity") {
      val ctx = appContext.reactContext ?: return@AsyncFunction false
      try {
        NotificationManagerCompat.from(ctx).cancel(NOTIFICATION_ID)
        true
      } catch (_: Exception) {
        false
      }
    }
  }

  private fun hasNotificationPermission(ctx: Context): Boolean {
    if (!NotificationManagerCompat.from(ctx).areNotificationsEnabled()) {
      return false
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      return ContextCompat.checkSelfPermission(
        ctx,
        Manifest.permission.POST_NOTIFICATIONS
      ) == PackageManager.PERMISSION_GRANTED
    }
    return true
  }

  private fun ensureChannel(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    val existing = manager.getNotificationChannel(CHANNEL_ID)
    if (existing != null) return
    val channel = NotificationChannel(
      CHANNEL_ID,
      "Live Workout Tracking",
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      description = "Displays ongoing live workout progress and timer on your lock screen."
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      setShowBadge(false)
      setSound(null, null)
      enableVibration(false)
    }
    manager.createNotificationChannel(channel)
  }

  private fun showOrUpdateNotification(payload: Map<String, Any?>): Boolean {
    val ctx = appContext.reactContext ?: return false
    if (!hasNotificationPermission(ctx)) return false
    ensureChannel(ctx)

    val title = payload["title"]?.toString()?.takeIf { it.isNotBlank() } ?: "PulseFit Live Workout"
    val subtitle = payload["subtitle"]?.toString().orEmpty()
    val body = payload["body"]?.toString().orEmpty()
    val accentHex = payload["accentColor"]?.toString() ?: "#007AFF"
    val accentColor = try {
      Color.parseColor(accentHex)
    } catch (_: Exception) {
      Color.parseColor("#007AFF")
    }
    val ringFill = ((payload["ringFillPercent"] as? Number)?.toInt() ?: 0).coerceIn(0, 100)
    val startedAtMs = (payload["startedAtEpochMs"] as? Number)?.toLong() ?: System.currentTimeMillis()
    val nextModeLabel = payload["nextModeLabel"]?.toString()?.takeIf { it.isNotBlank() } ?: "View"
    val nextActionTitle = "Next: $nextModeLabel"

    val launchIntent = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.apply {
      flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val contentPending = launchIntent?.let {
      PendingIntent.getActivity(ctx, 100, it, flags)
    }

    val nextMetricIntent = Intent(ctx, WorkoutLiveActionReceiver::class.java).apply {
      putExtra(WorkoutLiveActionReceiver.EXTRA_ACTION, WorkoutLiveActionReceiver.ACTION_NEXT_METRIC)
    }
    val nextMetricPending = PendingIntent.getBroadcast(ctx, 101, nextMetricIntent, flags)

    val stopIntent = Intent(ctx, WorkoutLiveActionReceiver::class.java).apply {
      putExtra(WorkoutLiveActionReceiver.EXTRA_ACTION, WorkoutLiveActionReceiver.ACTION_STOP)
    }
    val stopPending = PendingIntent.getBroadcast(ctx, 102, stopIntent, flags)

    val smallIcon = ctx.applicationInfo.icon.takeIf { it != 0 } ?: android.R.drawable.ic_media_play

    val expandedText = if (subtitle.isNotBlank() && body.isNotBlank()) {
      "$subtitle\n$body"
    } else {
      body.ifBlank { subtitle }
    }

    val builder = NotificationCompat.Builder(ctx, CHANNEL_ID)
      .setSmallIcon(smallIcon)
      .setContentTitle(title)
      .setContentText(subtitle.ifBlank { body })
      .setStyle(NotificationCompat.BigTextStyle().bigText(expandedText))
      .setColor(accentColor)
      .setColorized(false)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setAutoCancel(false)
      .setShowWhen(true)
      .setWhen(startedAtMs)
      .setUsesChronometer(true)
      .setCategory(NotificationCompat.CATEGORY_WORKOUT)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setProgress(100, ringFill, false)
      .addAction(0, nextActionTitle, nextMetricPending)
      .addAction(0, "Stop", stopPending)

    if (contentPending != null) {
      builder.setContentIntent(contentPending)
    }

    return try {
      NotificationManagerCompat.from(ctx).notify(NOTIFICATION_ID, builder.build())
      true
    } catch (_: SecurityException) {
      false
    }
  }

  companion object {
    const val CHANNEL_ID = "workout-live-track"
    const val NOTIFICATION_ID = 49021
  }
}
