// 验证无扰后台运行多品牌识别与精简引导文案在不同电池优化状态下的映射。

const assert = require('node:assert/strict');
const test = require('node:test');

const zhCN = require('../src/app/i18n/locales/zh-CN.json');
const enUS = require('../src/app/i18n/locales/en-US.json');
const {
  resolvePassiveGuidanceBrand,
  buildPassiveGuidanceMessage,
  requestBatteryOptimizationBeforeEnable,
} = require('../node_modules/.cache/native-test/app/passive-capture-guidance.js');

const passiveZh = zhCN['acquisition/passive'];
const passiveEn = enUS['acquisition/passive'];

test('按 Brand 与 Manufacturer 准确识别主流 Android 品牌及通用兜底', () => {
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'HONOR', manufacturer: 'HONOR' }), 'honor');
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'HONOR', manufacturer: 'HUAWEI' }), 'honor');
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'HUAWEI', manufacturer: 'HUAWEI' }), 'huawei');
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'Xiaomi', manufacturer: 'Xiaomi' }), 'xiaomi');
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'Redmi', manufacturer: 'Xiaomi' }), 'xiaomi');
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'POCO', manufacturer: 'Xiaomi' }), 'xiaomi');
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'OPPO', manufacturer: 'OPPO' }), 'oppo');
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'OnePlus', manufacturer: 'OnePlus' }), 'oppo');
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'realme', manufacturer: 'realme' }), 'oppo');
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'vivo', manufacturer: 'vivo' }), 'vivo');
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'iQOO', manufacturer: 'vivo' }), 'vivo');
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'samsung', manufacturer: 'samsung' }), 'samsung');
  assert.equal(resolvePassiveGuidanceBrand({ brand: 'google', manufacturer: 'Google' }), 'generic');
  assert.equal(resolvePassiveGuidanceBrand({ brand: null, manufacturer: undefined }), 'generic');
  assert.equal(resolvePassiveGuidanceBrand(), 'generic');
});

test('根据忽略电池优化状态与品牌组合简短引导文案且不混入其他品牌', () => {
  const honorPending = buildPassiveGuidanceMessage(passiveZh, {
    ignoringBatteryOptimizations: false,
    device: { brand: 'HONOR', manufacturer: 'HONOR' },
  });
  assert.equal(honorPending, `${passiveZh.guidanceLeadRequest}\n${passiveZh.guidanceBrandHonor}`);
  assert.ok(honorPending.includes('忽略电池优化'));
  assert.ok(honorPending.includes('荣耀'));
  assert.ok(!honorPending.includes('小米'));

  const xiaomiIgnored = buildPassiveGuidanceMessage(passiveZh, {
    ignoringBatteryOptimizations: true,
    device: { brand: 'Redmi', manufacturer: 'Xiaomi' },
  });
  assert.equal(xiaomiIgnored, `${passiveZh.guidanceLeadIgnored}\n${passiveZh.guidanceBrandXiaomi}`);
  assert.ok(xiaomiIgnored.includes('已忽略系统电池优化'));
  assert.ok(xiaomiIgnored.includes('小米'));

  const genericUnknown = buildPassiveGuidanceMessage(passiveZh, {
    ignoringBatteryOptimizations: null,
    device: { brand: 'Pixel', manufacturer: 'Google' },
  });
  assert.equal(genericUnknown, `${passiveZh.guidanceLeadUnknown}\n${passiveZh.guidanceBrandGeneric}`);
});

test('中英文无扰引导文案键保持完整一致', () => {
  const keys = [
    'guidanceTitle',
    'guidanceLeadRequest',
    'guidanceLeadIgnored',
    'guidanceLeadUnknown',
    'guidanceBrandHonor',
    'guidanceBrandHuawei',
    'guidanceBrandXiaomi',
    'guidanceBrandOppo',
    'guidanceBrandVivo',
    'guidanceBrandSamsung',
    'guidanceBrandGeneric',
    'openSettings',
    'continueEnable',
  ];
  for (const key of keys) {
    assert.equal(typeof passiveZh[key], 'string', `zh-CN missing ${key}`);
    assert.equal(typeof passiveEn[key], 'string', `en-US missing ${key}`);
    assert.ok(passiveZh[key].length > 0);
    assert.ok(passiveEn[key].length > 0);
  }
});

test('Android 6 及以上未忽略电池优化时在启用前触发一次申请，拒绝或异常不阻断后续流程', async () => {
  const events = [];
  await requestBatteryOptimizationBeforeEnable({
    supportsBatteryOptimizationRequest: true,
    isIgnoringBatteryOptimizations: () => false,
    async requestIgnoreBatteryOptimizations() {
      events.push('request');
      return false;
    },
  });
  events.push('enable');
  assert.deepEqual(events, ['request', 'enable']);

  const afterError = [];
  await requestBatteryOptimizationBeforeEnable({
    supportsBatteryOptimizationRequest: true,
    isIgnoringBatteryOptimizations: () => false,
    async requestIgnoreBatteryOptimizations() {
      afterError.push('request');
      throw new Error('activity unavailable');
    },
  });
  afterError.push('enable');
  assert.deepEqual(afterError, ['request', 'enable']);
});

test('已忽略电池优化、低版本或状态未知时不重复拉起系统电池优化弹窗', async () => {
  let calls = 0;
  const request = async () => {
    calls += 1;
    return true;
  };

  await requestBatteryOptimizationBeforeEnable({
    supportsBatteryOptimizationRequest: true,
    isIgnoringBatteryOptimizations: () => true,
    requestIgnoreBatteryOptimizations: request,
  });
  await requestBatteryOptimizationBeforeEnable({
    supportsBatteryOptimizationRequest: false,
    isIgnoringBatteryOptimizations: () => false,
    requestIgnoreBatteryOptimizations: request,
  });
  await requestBatteryOptimizationBeforeEnable({
    supportsBatteryOptimizationRequest: true,
    isIgnoringBatteryOptimizations: () => null,
    requestIgnoreBatteryOptimizations: request,
  });
  await requestBatteryOptimizationBeforeEnable({
    supportsBatteryOptimizationRequest: true,
    isIgnoringBatteryOptimizations: () => { throw new Error('query failed'); },
    requestIgnoreBatteryOptimizations: request,
  });

  assert.equal(calls, 0);
});
