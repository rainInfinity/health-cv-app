/** 主动完成的短时 dataSync 宿主；没有网络写链时立即停止。 */
package com.healthcvapp.cloudsync

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class CloudSyncService : Service() {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private var running: Job? = null
  override fun onBind(intent: Intent?): IBinder? = null
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    try {
      val manager = getSystemService(NotificationManager::class.java)
      if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(NotificationChannel(CHANNEL, "测量文件同步", NotificationManager.IMPORTANCE_LOW).apply { setSound(null, null); enableVibration(false) })
      val notification = NotificationCompat.Builder(this, CHANNEL)
        .setSmallIcon(android.R.drawable.stat_sys_upload).setContentTitle("正在同步测量文件")
        .setContentText("正在上传并提交，不代表已生成有效心率")
        .setOngoing(true).setSilent(true).setOnlyAlertOnce(true).build()
      ServiceCompat.startForeground(this, 7402, notification, if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0)
      if (running?.isActive != true) running = scope.launch {
        try { CloudSyncRuntime.get(this@CloudSyncService).executeFromService() }
        finally { ServiceCompat.stopForeground(this@CloudSyncService, ServiceCompat.STOP_FOREGROUND_REMOVE); stopSelf() }
      }
    } catch (error: Exception) {
      Log.w("RPPGCloudSync", "前台同步宿主启动失败：${error.javaClass.simpleName}")
      CloudSyncRuntime.get(this).cancelExecution("FOREGROUND_START_REJECTED")
      stopSelf()
    }
    return START_NOT_STICKY
  }
  override fun onTimeout(startId: Int, fgsType: Int) {
    CloudSyncRuntime.get(this).cancelExecution("DATA_SYNC_TIMEOUT")
    scope.cancel()
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    stopSelf()
  }
  override fun onDestroy() {
    scope.cancel()
    CloudSyncRuntime.get(this).serviceStopped()
    super.onDestroy()
  }
  companion object { private const val CHANNEL = "rppg-cloud-sync" }
}
