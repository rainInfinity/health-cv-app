'use strict';

const { withAndroidManifest } = require('expo/config-plugins');

/** 当前开发测试统一允许 HTTP；正式发布前切换 HTTPS 并收紧此项。 */
function withAndroidNetworkPolicy(config) {
  return withAndroidManifest(config, (mod) => {
    mod.modResults.manifest.application[0].$['android:usesCleartextTraffic'] = 'true';
    return mod;
  });
}

module.exports = withAndroidNetworkPolicy;
