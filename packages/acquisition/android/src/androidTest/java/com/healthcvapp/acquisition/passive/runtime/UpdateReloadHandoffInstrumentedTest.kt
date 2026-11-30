/** 通过运行时真实命令结果及服务端口的启动／关闭回执验证更新交接。 */
package com.healthcvapp.acquisition.passive.runtime

import androidx.test.platform.app.InstrumentationRegistry
import com.healthcvapp.acquisition.camera.ownership.CameraUseGuard
import com.healthcvapp.acquisition.updates.UpdateReloadFailure
import com.healthcvapp.acquisition.updates.UpdateReloadGate
import com.margelo.nitro.acquisition.updateReloadCommand
import kotlinx.coroutines.CompletableDeferred
import com.facebook.soloader.nativeloader.NativeLoader
import com.facebook.soloader.nativeloader.SystemDelegate
import com.margelo.nitro.acquisition.PassiveCaptureState
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/** 不申请设备权限、不修改用户配置；只隔离服务启动和系统条件端口。 */
class UpdateReloadHandoffInstrumentedTest {
  /** 退出同步撤销等待恢复意图，迟到更新回调不能再次启用服务。 */
  @Test
  fun sessionRevocationCancelsPendingReloadRecovery() = runBlocking {
    withRuntime { runtime, service ->
      runtime.enable()
      val token = runtime.prepareReload(Any())
      runtime.cancelReload(token) { false }
      runtime.revokeProductAuthorization()
      runtime.completeHandoff(Any()) { true }
      assertEquals(1, service.starts)
      assertEquals(PassiveCaptureState.DISABLED, runtime.getSnapshot().state)
    }
  }

  /** 启用中的本地服务不可改归属，退出资格撤销先于关闭屏障。 */
  @Test
  fun runningLocalServiceRejectsContextReplacementAndRevokesSynchronously() = runBlocking {
    withRuntime { runtime, service ->
      runtime.enable()
      assertEquals("SERVICE_RUNNING", runtime.setProductContext("null").errorCode?.asSecondOrNull())
      runtime.revokeProductAuthorization()
      assertEquals(1, service.revocations)
      runtime.disable()
      assertEquals(PassiveCaptureState.DISABLED, runtime.getSnapshot().state)
    }
  }

  /** 桥接 Promise 尚未返回且设备尚未打开时，也已登记真实在途命令。 */
  @Test
  fun queuedNativeCommandBlocksReloadBeforeResourceAcquisition() = runBlocking {
    // 独立库测试没有 ReactApplication，先建立 JNI 标准加载入口。
    NativeLoader.initIfUninitialized(SystemDelegate())
    System.loadLibrary("NitroModules")
    val finish = CompletableDeferred<Unit>()
    var commandsCompleted = 0
    val command = updateReloadCommand("PPG_COMMAND", { throw it }) {
      finish.await()
      commandsCompleted++
      commandsCompleted
    }
    try {
      val failure = runCatching { UpdateReloadGate.prepare() }.exceptionOrNull()
      assertEquals("PPG_COMMAND", (failure as? UpdateReloadFailure)?.code)
      assertEquals(0, commandsCompleted)
    } finally {
      finish.complete(Unit)
      command.await()
    }
    assertEquals(1, commandsCompleted)
    val token = UpdateReloadGate.prepare()
    UpdateReloadGate.release(token)
  }

  @Test
  fun newRootRestoresWaitingOnceWithSameConfigAndNeverOpensCamera() = runBlocking {
    withRuntime { runtime, service ->
      val before = runtime.getSnapshot().config
      assertNull(runtime.enable().errorCode?.asSecondOrNull())
      val oldRoot = Any()
      val token = runtime.prepareReload(oldRoot)
      assertEquals(1, service.stops)
      assertEquals(PassiveCaptureState.DISABLED, runtime.getSnapshot().state)
      assertEquals("UPDATE_RELOADING", runtime.enable().errorCode?.asSecondOrNull())
      // 旧根迟到的前台事件不能消费新根资格。
      runtime.completeHandoff(oldRoot) { true }
      assertEquals(1, service.starts)
      val newRoot = Any()
      runtime.completeHandoff(newRoot) { true }
      runtime.completeHandoff(newRoot) { true }
      assertEquals(2, service.starts)
      assertEquals(PassiveCaptureState.WAITING, runtime.getSnapshot().state)
      assertEquals(before, runtime.getSnapshot().config)
      assertFalse(UpdateReloadGate.owns(token))
      val camera = CameraUseGuard.tryAcquire("handoff-waits-for-real-unlock")
      assertNotNull("恢复等待不能打开相机", camera)
      camera?.close()
    }
  }

  @Test
  fun cancelledReloadInBackgroundDefersOneRecoveryToForeground() = runBlocking {
    withRuntime { runtime, service ->
      runtime.enable()
      val root = Any()
      val token = runtime.prepareReload(root)
      runtime.cancelReload(token) { false }
      assertEquals(1, service.starts)
      assertEquals(PassiveCaptureState.DISABLED, runtime.getSnapshot().state)
      runtime.completeHandoff(root) { false }
      assertEquals(1, service.starts)
      runtime.completeHandoff(root) { true }
      runtime.completeHandoff(root) { true }
      assertEquals(2, service.starts)
      assertEquals(PassiveCaptureState.WAITING, runtime.getSnapshot().state)
    }
  }

  @Test
  fun explicitDisableRevokesDeferredIntentAndClosedServiceNeverRestores() = runBlocking {
    withRuntime { runtime, service ->
      runtime.enable()
      runtime.prepareReload(Any())
      val newRoot = Any()
      runtime.completeHandoff(newRoot) { false }
      runtime.disable()
      runtime.completeHandoff(newRoot) { true }
      assertEquals(1, service.starts)
      assertEquals(PassiveCaptureState.DISABLED, runtime.getSnapshot().state)
      // 原来关闭时也必须完成资格释放，而不是永久阻塞新的采集。
      runtime.prepareReload(Any())
      runtime.completeHandoff(Any()) { true }
      assertFalse(UpdateReloadGate.isReloading())
      assertEquals(1, service.starts)
    }
  }

  @Test
  fun permissionLossFailsClosedAndDoesNotRetryOnRepeatedReadiness() = runBlocking {
    withRuntime { runtime, service ->
      runtime.enable()
      runtime.prepareReload(Any())
      service.conditionFailure = "CAMERA_PERMISSION_DENIED" to "相机权限已撤销。"
      val failure = runCatching { runtime.completeHandoff(Any()) { true } }.exceptionOrNull()
      assertEquals("CAMERA_PERMISSION_DENIED", (failure as? UpdateReloadFailure)?.code)
      assertEquals(PassiveCaptureState.FAILED, runtime.getSnapshot().state)
      assertEquals("CAMERA_PERMISSION_DENIED", runtime.getSnapshot().errorCode?.asSecondOrNull())
      service.conditionFailure = null
      runtime.completeHandoff(Any()) { true }
      assertEquals(1, service.starts)
      assertEquals(PassiveCaptureState.FAILED, runtime.getSnapshot().state)
      assertFalse(UpdateReloadGate.isReloading())
      assertFalse(runtime.onServiceReady(service))
    }
  }

  /** 系统启动拒绝不产生等待态，迟到回执和重复前台通知均不能复活服务。 */
  @Test
  fun cancelledReloadReportsActualServiceStartFailureAndConsumesIntent() = runBlocking {
    withRuntime { runtime, service ->
      runtime.enable()
      val token = runtime.prepareReload(Any())
      service.failStart = true
      val failure = runCatching { runtime.cancelReload(token) { true } }.exceptionOrNull()
      assertEquals("FOREGROUND_SERVICE_START_FAILED", (failure as? UpdateReloadFailure)?.code)
      assertEquals(2, service.starts)
      assertEquals(PassiveCaptureState.FAILED, runtime.getSnapshot().state)
      service.failStart = false
      assertFalse(runtime.onServiceReady(service))
      runtime.completeHandoff(Any()) { true }
      assertEquals(2, service.starts)
      assertEquals(PassiveCaptureState.FAILED, runtime.getSnapshot().state)
      assertFalse(UpdateReloadGate.isReloading())
    }
  }

  @Test
  fun busyServiceIsNotStoppedAndCloseFailureReleasesUnreturnedToken() = runBlocking {
    withRuntime { runtime, service ->
      runtime.enable()
      runtime.update(PassiveCaptureState.OBSERVING, sessionId = "real-unlock-first")
      val busy = runCatching { runtime.prepareReload(Any()) }.exceptionOrNull()
      assertEquals("PASSIVE_OBSERVING", (busy as? UpdateReloadFailure)?.code)
      assertEquals(0, service.stops)
      assertEquals(PassiveCaptureState.OBSERVING, runtime.getSnapshot().state)
      runtime.update(PassiveCaptureState.WAITING)
      service.failStop = true
      val closeFailure = runCatching { runtime.prepareReload(Any()) }.exceptionOrNull()
      assertEquals("PASSIVE_STOP_FAILED", (closeFailure as? UpdateReloadFailure)?.code)
      assertFalse(UpdateReloadGate.isReloading())
      assertEquals(PassiveCaptureState.FAILED, runtime.getSnapshot().state)
      runtime.completeHandoff(Any()) { true }
      assertEquals(1, service.starts)
    }
  }

  @Test
  fun ordinaryNewRuntimeHasNoRecoveryIntentAndOldListenersAreRemoved() = runBlocking {
    withRuntime { runtime, service ->
      runtime.enable()
      var notifications = 0
      runtime.addListener { notifications++ }
      InstrumentationRegistry.getInstrumentation().waitForIdleSync()
      runtime.prepareReload(Any())
      InstrumentationRegistry.getInstrumentation().waitForIdleSync()
      val afterPrepare = notifications
      runtime.completeHandoff(Any()) { true }
      InstrumentationRegistry.getInstrumentation().waitForIdleSync()
      assertEquals(afterPrepare, notifications)
      assertEquals(2, service.starts)
      val context = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext
      val ordinary = PassiveCaptureRuntime(context)
      ordinary.completeHandoff(Any()) { true }
      assertEquals(PassiveCaptureState.DISABLED, ordinary.getSnapshot().state)
    }
  }

  /** 所有用例释放自己的服务和资格，不清除其它采集模块的全局事实。 */
  private suspend fun withRuntime(block: suspend (PassiveCaptureRuntime, ServicePort) -> Unit) {
    val context = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext
    val service = ServicePort()
    val runtime = PassiveCaptureRuntime(
      context,
      startService = { service.start() },
      checkConditions = { service.conditionFailure },
      ensureChannel = {},
    )
    service.runtime = runtime
    try { block(runtime, service) } finally { service.failStop = false; runtime.disable() }
  }

  /** 可控系统端口仍经生产运行时的配置、启动屏障、关闭回执及一次性交接逻辑。 */
  private class ServicePort : PassiveCaptureServiceControl {
    lateinit var runtime: PassiveCaptureRuntime
    private val events = Mutex()
    var starts = 0
    var stops = 0
    var failStop = false
    var failStart = false
    var conditionFailure: Pair<String, String>? = null
    var revocations = 0

    fun start() {
      starts++
      if (failStart) throw IllegalStateException("系统拒绝前台服务启动。")
      runtime.onServiceReady(this)
    }
    override fun verifyConditions() = Unit
    override fun revokeProductAuthorization() { revocations++ }
    override suspend fun stopForUser() { stops++; runtime.onServiceStopped(this) }
    override suspend fun stopForUpdate(acquire: () -> String): String = events.withLock {
      val token = acquire()
      if (failStop) throw IllegalStateException("通知关闭屏障失败。")
      stops++
      runtime.onServiceStopped(this)
      token
    }
  }
}
