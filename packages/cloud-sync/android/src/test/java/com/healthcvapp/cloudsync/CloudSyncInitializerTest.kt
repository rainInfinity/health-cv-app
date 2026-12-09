package com.healthcvapp.cloudsync

import android.content.Context
import android.content.pm.ProviderInfo
import androidx.test.core.app.ApplicationProvider
import com.facebook.react.modules.network.OkHttpClientProvider
import com.facebook.react.modules.network.ReactCookieJarContainer
import okhttp3.ConnectionPool
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.util.concurrent.TimeUnit

/** 验证 React Native 全局 OkHttp 客户端工厂注册后的短保活连接池、缓存与 Cookie 配置。 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28])
class CloudSyncInitializerTest {
  private lateinit var context: Context

  @Before
  fun setUp() {
    context = ApplicationProvider.getApplicationContext()
    OkHttpClientProvider.setOkHttpClientFactory(null)
  }

  @After
  fun tearDown() {
    OkHttpClientProvider.setOkHttpClientFactory(null)
  }

  @Test
  fun configureReactNativeHttpClientRegistersThreeSecondPoolAndPreservesCacheAndCookies() {
    configureReactNativeHttpClient(context)

    val client = OkHttpClientProvider.createClient(context)
    assertEquals(5, readPoolIntField(client.connectionPool, "maxIdleConnections"))
    assertEquals(TimeUnit.SECONDS.toNanos(3), readPoolLongField(client.connectionPool, "keepAliveDurationNs"))
    assertNotNull(client.cache)
    assertEquals(File(context.cacheDir, "http-cache"), client.cache!!.directory)
    assertEquals(10L * 1024L * 1024L, client.cache!!.maxSize())
    assertTrue(client.cookieJar is ReactCookieJarContainer)
  }

  @Test
  fun initializerOnCreateRegistersGlobalHttpClientFactory() {
    val provider = CloudSyncInitializer()
    val info = ProviderInfo().apply { authority = "${context.packageName}.cloudsync-init" }
    provider.attachInfo(context, info)

    val client = OkHttpClientProvider.createClient()
    assertEquals(5, readPoolIntField(client.connectionPool, "maxIdleConnections"))
    assertEquals(TimeUnit.SECONDS.toNanos(3), readPoolLongField(client.connectionPool, "keepAliveDurationNs"))
    assertEquals(File(context.cacheDir, "http-cache"), client.cache?.directory)
    assertTrue(client.cookieJar is ReactCookieJarContainer)
  }

  private fun readPoolDelegate(pool: ConnectionPool): Any {
    val field = ConnectionPool::class.java.getDeclaredField("delegate")
    field.isAccessible = true
    return field.get(pool)!!
  }

  private fun readPoolIntField(pool: ConnectionPool, name: String): Int {
    val delegate = readPoolDelegate(pool)
    val field = delegate.javaClass.getDeclaredField(name)
    field.isAccessible = true
    return field.getInt(delegate)
  }

  private fun readPoolLongField(pool: ConnectionPool, name: String): Long {
    val delegate = readPoolDelegate(pool)
    val field = delegate.javaClass.getDeclaredField(name)
    field.isAccessible = true
    return field.getLong(delegate)
  }
}
