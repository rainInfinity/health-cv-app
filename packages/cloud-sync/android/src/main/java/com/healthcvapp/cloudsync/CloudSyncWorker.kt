/** 普通联网恢复任务，不冒充首次即时执行，不重新启动相机。 */
package com.healthcvapp.cloudsync

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters

class CloudSyncWorker(context: Context, parameters: WorkerParameters) : CoroutineWorker(context, parameters) {
  override suspend fun doWork(): Result = if (CloudSyncRuntime.get(applicationContext).executeFromWorker()) Result.retry() else Result.success()
}
