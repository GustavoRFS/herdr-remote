package dev.herdr.unifiedpush

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import org.unifiedpush.android.connector.PushService
import org.unifiedpush.android.connector.data.PushEndpoint
import org.unifiedpush.android.connector.data.PushMessage

class HerdrUnifiedPushService : PushService() {
  override fun onNewEndpoint(endpoint: PushEndpoint, instance: String) {
    val keys = endpoint.pubKeySet
    if (keys == null) {
      UnifiedPushEventBus.listener?.invoke("onError", mapOf("reason" to "The distributor did not return Web Push keys."))
      return
    }
    val distributor = org.unifiedpush.android.connector.UnifiedPush.getAckDistributor(this) ?: ""
    val state = JSONObject()
      .put("endpoint", endpoint.url)
      .put("p256dh", keys.pubKey)
      .put("auth", keys.auth)
      .put("distributor", distributor)
    PushStateStore.write(this, state)
    UnifiedPushEventBus.listener?.invoke("onEndpoint", mapOf(
      "endpoint" to endpoint.url,
      "p256dh" to keys.pubKey,
      "auth" to keys.auth,
      "distributor" to distributor,
    ))
  }

  override fun onMessage(message: PushMessage, instance: String) {
    if (!message.decrypted) return
    val payload = try { JSONObject(String(message.content, Charsets.UTF_8)) } catch (_: Exception) { return }
    val data = payload.optJSONObject("data") ?: JSONObject()
    val status = data.optString("status")
    if (status != "blocked" && status != "done") return
    val title = payload.optString("title", if (status == "blocked") getString(R.string.alert_blocked_title) else getString(R.string.alert_done_title))
    val body = payload.optString("body", getString(R.string.alert_body))
    showNotification(payload.optString("id", data.optString("paneId")), title, body, data)
    UnifiedPushEventBus.listener?.invoke("onMessage", mapOf("status" to status, "paneId" to data.optString("paneId")))
  }

  override fun onRegistrationFailed(reason: org.unifiedpush.android.connector.FailedReason, instance: String) {
    UnifiedPushEventBus.listener?.invoke("onError", mapOf("reason" to reason.name))
  }

  override fun onUnregistered(instance: String) {
    PushStateStore.write(this, null)
    UnifiedPushEventBus.listener?.invoke("onError", mapOf("reason" to "unregistered"))
  }

  private fun showNotification(id: String, title: String, body: String, data: JSONObject) {
    val channelId = "herdr-updates"
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(NotificationChannel(channelId, getString(R.string.alert_channel), NotificationManager.IMPORTANCE_HIGH))
    }
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return
    val query = Uri.Builder().scheme("herdr-remote").authority("notification")
      .appendQueryParameter("paneId", data.optString("paneId"))
      .appendQueryParameter("connectionId", data.optString("connectionId"))
      .appendQueryParameter("workspaceId", data.optString("workspaceId"))
      .appendQueryParameter("tabId", data.optString("tabId"))
      .build()
    launch.data = query
    launch.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val pending = PendingIntent.getActivity(this, id.hashCode(), launch, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val notification: Notification = NotificationCompat.Builder(this, channelId)
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle(title)
      .setContentText(body)
      .setAutoCancel(true)
      .setContentIntent(pending)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .build()
    try { manager.notify(id.hashCode(), notification) } catch (_: SecurityException) { }
  }
}
