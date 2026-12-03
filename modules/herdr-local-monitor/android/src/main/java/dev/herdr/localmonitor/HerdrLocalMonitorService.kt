package dev.herdr.localmonitor

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

class HerdrLocalMonitorService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null

  override fun onCreate() {
    super.onCreate()
    createChannels(this)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
        return START_NOT_STICKY
      }
      ACTION_START -> {
        val title = intent.getStringExtra(EXTRA_TITLE) ?: "Herdr Remote"
        val content = intent.getStringExtra(EXTRA_CONTENT) ?: "Monitoring Herdr terminals over SSH"
        val stopLabel = intent.getStringExtra(EXTRA_STOP_LABEL) ?: "Stop"
        val notification = monitorNotification(this, title, content, stopLabel)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
          startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
          startForeground(NOTIFICATION_ID, notification)
        }
        if (intent.getBooleanExtra(EXTRA_WAKE_LOCK, false)) acquireWakeLock() else releaseWakeLock()
        getSharedPreferences(PREFERENCES, MODE_PRIVATE).edit().putBoolean(KEY_RUNNING, true).apply()
      }
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    releaseWakeLock()
    getSharedPreferences(PREFERENCES, MODE_PRIVATE).edit().putBoolean(KEY_RUNNING, false).apply()
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun acquireWakeLock() {
    if (wakeLock?.isHeld == true) return
    val power = getSystemService(Context.POWER_SERVICE) as PowerManager
    wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "HerdrRemote:LocalMonitor").apply {
      setReferenceCounted(false)
      acquire()
    }
  }

  private fun releaseWakeLock() {
    wakeLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
  }

  companion object {
    const val ACTION_START = "dev.herdr.localmonitor.START"
    const val ACTION_STOP = "dev.herdr.localmonitor.STOP"
    const val EXTRA_WAKE_LOCK = "wakeLock"
    const val EXTRA_TITLE = "title"
    const val EXTRA_CONTENT = "content"
    const val EXTRA_STOP_LABEL = "stopLabel"
    const val PREFERENCES = "herdr-local-monitor"
    const val KEY_RUNNING = "running"
    private const val MONITOR_CHANNEL_ID = "herdr-local-monitor"
    private const val ALERT_CHANNEL_ID = "herdr-local-alerts"
    private const val NOTIFICATION_ID = 701

    private fun createChannels(context: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      manager.createNotificationChannel(NotificationChannel(MONITOR_CHANNEL_ID, context.getString(R.string.channel_monitoring), NotificationManager.IMPORTANCE_LOW))
      manager.createNotificationChannel(NotificationChannel(ALERT_CHANNEL_ID, context.getString(R.string.channel_alerts), NotificationManager.IMPORTANCE_HIGH))
    }

    private fun launchIntent(context: Context, paneId: String? = null, workspaceId: String? = null, tabId: String? = null, connectionId: String? = null): PendingIntent? {
      val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
      if (paneId != null) {
        launch.data = Uri.Builder().scheme("herdr-remote").authority("notification")
          .appendQueryParameter("paneId", paneId)
          .appendQueryParameter("connectionId", connectionId ?: "")
          .appendQueryParameter("workspaceId", workspaceId ?: "")
          .appendQueryParameter("tabId", tabId ?: "")
          .build()
      }
      launch.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      return PendingIntent.getActivity(context, paneId?.hashCode() ?: NOTIFICATION_ID, launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun monitorNotification(context: Context, title: String, content: String, stopLabel: String): Notification {
      val stopIntent = PendingIntent.getService(
        context,
        NOTIFICATION_ID,
        Intent(context, HerdrLocalMonitorService::class.java).setAction(ACTION_STOP),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      return NotificationCompat.Builder(context, MONITOR_CHANNEL_ID)
        .setSmallIcon(context.applicationInfo.icon)
        .setContentTitle(title)
        .setContentText(content)
        .setOngoing(true)
        .setContentIntent(launchIntent(context))
        .addAction(android.R.drawable.ic_menu_close_clear_cancel, stopLabel, stopIntent)
        .setPriority(NotificationCompat.PRIORITY_LOW)
        .build()
    }

    fun showAgentNotification(context: Context, title: String, content: String, paneId: String, workspaceId: String, tabId: String, connectionId: String) {
      createChannels(context)
      val notification = NotificationCompat.Builder(context, ALERT_CHANNEL_ID)
        .setSmallIcon(context.applicationInfo.icon)
        .setContentTitle(title)
        .setContentText(content)
        .setAutoCancel(true)
        .setContentIntent(launchIntent(context, paneId, workspaceId, tabId, connectionId))
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .build()
      try {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(("$workspaceId:$tabId:$paneId").hashCode(), notification)
      } catch (_: SecurityException) {
        // Android 13+ may deny notifications if the user declined POST_NOTIFICATIONS.
      }
    }
  }
}
