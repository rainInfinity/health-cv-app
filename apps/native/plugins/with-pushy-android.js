'use strict';

const { withGradleProperties } = require('expo/config-plugins');

/** 关闭 Release PNG crunch，保持 APK 与 Pushy 更新资源的原始字节一致。 */
function withPushyAndroid(config) {
  return withGradleProperties(config, (mod) => {
    const key = 'android.enablePngCrunchInReleaseBuilds';
    mod.modResults = mod.modResults.filter(
      (item) => item.type !== 'property' || item.key !== key,
    );
    mod.modResults.push({ type: 'property', key, value: 'false' });
    return mod;
  });
}

module.exports = withPushyAndroid;
