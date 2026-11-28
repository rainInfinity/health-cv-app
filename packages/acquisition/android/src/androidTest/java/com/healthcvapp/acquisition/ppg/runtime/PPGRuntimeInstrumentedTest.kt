/** 验证主题视图不会为同一个 React 宿主创建独立的采集轮次。 */
package com.healthcvapp.acquisition.ppg.runtime

import androidx.test.platform.app.InstrumentationRegistry
import com.facebook.react.bridge.BridgeReactContext
import com.facebook.react.uimanager.ThemedReactContext
import org.junit.Assert.assertSame
import org.junit.Test

/** 只验证运行时身份，不申请权限、打开设备或改动用户配置。 */
class PPGRuntimeInstrumentedTest {
  /** 视图与控制命令交替取得运行时，必须始终观察同一个采集控制器。 */
  @Test
  fun themedViewsShareTheApplicationController() {
    val context = InstrumentationRegistry.getInstrumentation().targetContext
    val application = BridgeReactContext(context)
    val firstView = ThemedReactContext(application, context, "PPGRuntimeTest", 1)
    val secondView = ThemedReactContext(application, context, "PPGRuntimeTest", 2)
    val controller = PPGRuntime.get(application)

    assertSame(controller, PPGRuntime.get(firstView))
    assertSame(controller, PPGRuntime.get(secondView))
    assertSame(controller, PPGRuntime.get(application))
  }
}
