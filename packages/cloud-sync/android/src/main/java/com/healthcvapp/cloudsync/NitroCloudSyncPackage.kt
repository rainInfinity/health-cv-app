/** 自动链接只注册桥；交付接线在 ContentProvider 中完成。 */
package com.healthcvapp.cloudsync

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager
import com.margelo.nitro.cloudsync.NitroCloudSyncOnLoad

class NitroCloudSyncPackage : ReactPackage {
  init { NitroCloudSyncOnLoad.initializeNative() }
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> = emptyList()
  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
