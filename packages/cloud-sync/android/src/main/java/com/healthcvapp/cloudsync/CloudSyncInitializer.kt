/** 进程启动即注册交付，不以 JS 初始化或页面订阅为前提。 */
package com.healthcvapp.cloudsync

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.net.Uri
import android.os.Handler
import android.os.Looper

class CloudSyncInitializer : ContentProvider() {
  override fun onCreate(): Boolean {
    val runtime = CloudSyncRuntime.get(checkNotNull(context))
    Handler(Looper.getMainLooper()).post { runtime.initialize() }
    return true
  }
  override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? = throw UnsupportedOperationException()
  override fun getType(uri: Uri): String? = null
  override fun insert(uri: Uri, values: ContentValues?): Uri? = throw UnsupportedOperationException()
  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = throw UnsupportedOperationException()
  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = throw UnsupportedOperationException()
}
