'use strict';

const { withGradleProperties } = require('expo/config-plugins');

/** 将 Android 原生构建架构收窄为 arm64-v8a，显著减小 APK 体积并加快编译。 */
function withAndroidArm64Only(config) {
  return withGradleProperties(config, (mod) => {
    const key = 'reactNativeArchitectures';
    mod.modResults = mod.modResults.filter(
      (item) => item.type !== 'property' || item.key !== key,
    );
    mod.modResults.push({ type: 'property', key, value: 'arm64-v8a' });
    return mod;
  });
}

module.exports = withAndroidArm64Only;
