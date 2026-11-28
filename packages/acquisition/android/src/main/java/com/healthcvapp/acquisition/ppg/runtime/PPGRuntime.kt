/** 保证 Nitro 控制对象与预览视图共享同一个主动 PPG 控制器。 */

package com.healthcvapp.acquisition.ppg.runtime

import android.content.Context
import com.facebook.react.bridge.ReactContext
import com.facebook.react.uimanager.ThemedReactContext

/** 持有应用进程唯一的主动 PPG 控制器。 */
internal object PPGRuntime {
  private val lock = Any()
  private var controller: PPGController? = null
  private var ownerContext: ReactContext? = null

  /** 按应用级 ReactContext 共享控制器，不把视图主题包装识别成新宿主。 */
  fun get(context: Context): PPGController {
    val reactContext = when (context) {
      is ThemedReactContext -> context.reactApplicationContext
      is ReactContext -> context
      else -> throw IllegalArgumentException("采集控制器需要 ReactContext。")
    }
    return synchronized(lock) {
      if (ownerContext !== reactContext) {
        ownerContext = reactContext
        controller = PPGController(reactContext)
      }
      checkNotNull(controller)
    }
  }
}
