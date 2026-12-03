package dev.herdr.localmonitor

import android.content.Intent
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import android.net.Uri
import android.provider.Settings

class HerdrLocalMonitorModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HerdrLocalMonitor")

    AsyncFunction("start") { wakeLock: Boolean, title: String, content: String, stopLabel: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("Android context is unavailable")
      val intent = Intent(context, HerdrLocalMonitorService::class.java)
        .setAction(HerdrLocalMonitorService.ACTION_START)
        .putExtra(HerdrLocalMonitorService.EXTRA_WAKE_LOCK, wakeLock)
        .putExtra(HerdrLocalMonitorService.EXTRA_TITLE, title)
        .putExtra(HerdrLocalMonitorService.EXTRA_CONTENT, content)
        .putExtra(HerdrLocalMonitorService.EXTRA_STOP_LABEL, stopLabel)
      ContextCompat.startForegroundService(context, intent)
      true
    }

    AsyncFunction("stop") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      context.startService(Intent(context, HerdrLocalMonitorService::class.java).setAction(HerdrLocalMonitorService.ACTION_STOP))
      true
    }

    AsyncFunction("isRunning") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      context.getSharedPreferences(HerdrLocalMonitorService.PREFERENCES, 0)
        .getBoolean(HerdrLocalMonitorService.KEY_RUNNING, false)
    }

    AsyncFunction("openBatterySettings") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      val intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        context.startActivity(intent)
      } catch (_: Exception) {
        context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
      true
    }

    AsyncFunction("showNotification") { title: String, content: String, paneId: String, workspaceId: String, tabId: String, connectionId: String ->
      val context = appContext.reactContext ?: throw IllegalStateException("Android context is unavailable")
      HerdrLocalMonitorService.showAgentNotification(context, title, content, paneId, workspaceId, tabId, connectionId)
      true
    }
  }
}
