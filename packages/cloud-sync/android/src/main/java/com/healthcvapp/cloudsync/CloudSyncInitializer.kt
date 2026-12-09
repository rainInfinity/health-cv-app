/** 进程启动即注册交付与全局网络短保活连接池，不以 JS 初始化或页面订阅为前提。 */
package com.healthcvapp.cloudsync

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.os.Handler
import android.os.Looper
import com.facebook.react.modules.network.OkHttpClientProvider
import okhttp3.ConnectionPool
import java.util.concurrent.TimeUnit

/** 为 React Native 全局网络客户端注册 3 秒短保活连接池，避免上传文件复用服务端已关闭的空闲连接。 */
internal fun configureReactNativeHttpClient(context: Context) {
  val appContext = context.applicationContext ?: context
  OkHttpClientProvider.setOkHttpClientFactory {
    OkHttpClientProvider.createClientBuilder(appContext)
      .connectionPool(ConnectionPool(5, 3, TimeUnit.SECONDS))
      .build()
  }
}

class CloudSyncInitializer : ContentProvider() {
  override fun onCreate(): Boolean {
    val appContext = checkNotNull(context)
    configureReactNativeHttpClient(appContext)
    val runtime = CloudSyncRuntime.get(appContext)
    Handler(Looper.getMainLooper()).post { runtime.initialize() }
    return true
  }
  override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? = throw UnsupportedOperationException()
  override fun getType(uri: Uri): String? = null
  override fun insert(uri: Uri, values: ContentValues?): Uri? = throw UnsupportedOperationException()
  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = throw UnsupportedOperationException()
  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = throw UnsupportedOperationException()
}
