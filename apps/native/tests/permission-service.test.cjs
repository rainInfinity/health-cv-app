// 验证权限状态来自系统快照，查询不申请授权或启动服务。

const assert = require('node:assert/strict');
const test = require('node:test');

const { createPermissionService } = require('../node_modules/.cache/native-test/app/permissions/permissionServiceCore.js');

function createService(options = {}) {
  const {
    platform = 'android',
    apiLevel = 34,
    camera = true,
    sensor = true,
    notificationRuntime = true,
    appNotificationsEnabled = true,
    channelState = 'enabled',
    batteryOptimization = false,
    batteryOptimizationRequestResult = true,
    cameraRequestResult = 'granted',
    notificationRequestResult = 'granted',
    failedReads = [],
  } = options;
  const calls = {
    checkCamera: 0,
    requestCamera: 0,
    checkSensors: 0,
    checkNotificationRuntime: 0,
    requestNotificationRuntime: 0,
    queryNotificationSettings: 0,
    checkBatteryOptimization: 0,
    requestBatteryOptimization: 0,
    openAppSettings: 0,
  };
  const service = createPermissionService({
    platform,
    apiLevel,
    async checkCamera() {
      calls.checkCamera += 1;
      if (failedReads.includes('checkCamera')) throw new Error('system query failed');
      return camera;
    },
    async requestCamera() { calls.requestCamera += 1; return cameraRequestResult; },
    async checkSensors() {
      calls.checkSensors += 1;
      if (failedReads.includes('checkSensors')) throw new Error('sensor query failed');
      return sensor;
    },
    async checkNotificationRuntime() {
      calls.checkNotificationRuntime += 1;
      if (failedReads.includes('checkNotificationRuntime')) throw new Error('system query failed');
      return notificationRuntime;
    },
    async requestNotificationRuntime() {
      calls.requestNotificationRuntime += 1;
      return notificationRequestResult;
    },
    async queryNotificationSettings() {
      calls.queryNotificationSettings += 1;
      if (failedReads.includes('queryNotificationSettings')) throw new Error('system query failed');
      return { appNotificationsEnabled, channelState };
    },
    async checkBatteryOptimization() {
      calls.checkBatteryOptimization += 1;
      if (failedReads.includes('checkBatteryOptimization')) throw new Error('battery query failed');
      return batteryOptimization;
    },
    async requestBatteryOptimization() {
      calls.requestBatteryOptimization += 1;
      return batteryOptimizationRequestResult;
    },
    async openAppSettings() { calls.openAppSettings += 1; },
  });
  return { service, calls };
}

test('Android 13 以上映射运行时授权、传感器、应用通知、未创建渠道与电池优化', async () => {
  const { service, calls } = createService({
    camera: false,
    sensor: true,
    appNotificationsEnabled: false,
    channelState: 'missing',
    batteryOptimization: true,
  });

  assert.deepEqual(await service.getSnapshot(), {
    apiLevel: 34,
    camera: 'denied',
    sensor: 'granted',
    notificationRuntime: 'granted',
    notificationApp: 'denied',
    notificationChannel: 'not-created',
    batteryOptimization: 'granted',
  });
  assert.deepEqual(calls, {
    checkCamera: 1,
    requestCamera: 0,
    checkSensors: 1,
    checkNotificationRuntime: 1,
    requestNotificationRuntime: 0,
    queryNotificationSettings: 1,
    checkBatteryOptimization: 1,
    requestBatteryOptimization: 0,
    openAppSettings: 0,
  });
});

test('查询失败显示未知，低版本按规则跳过运行时通知与电池优化查询', async () => {
  const { service, calls } = createService({
    apiLevel: 32,
    sensor: false,
    batteryOptimization: false,
    failedReads: ['checkCamera'],
    channelState: 'disabled',
  });

  assert.deepEqual(await service.getSnapshot(), {
    apiLevel: 32,
    camera: 'unknown',
    sensor: 'denied',
    notificationRuntime: 'not-required',
    notificationApp: 'granted',
    notificationChannel: 'denied',
    batteryOptimization: 'denied',
  });
  assert.equal(calls.checkNotificationRuntime, 0);
  assert.equal(calls.checkSensors, 1);
  assert.equal(calls.checkBatteryOptimization, 1);
  assert.equal(calls.requestCamera, 0);
  assert.equal(calls.requestNotificationRuntime, 0);

  const preChannel = createService({ apiLevel: 25 });
  assert.equal((await preChannel.service.getSnapshot()).notificationChannel, 'not-required');

  const preBatteryOpt = createService({ apiLevel: 22 });
  assert.equal((await preBatteryOpt.service.getSnapshot()).batteryOptimization, 'not-required');
  assert.equal(preBatteryOpt.calls.checkBatteryOptimization, 0);

  const readFailures = createService({
    failedReads: ['queryNotificationSettings', 'checkSensors', 'checkBatteryOptimization'],
  });
  const unknownSettings = await readFailures.service.getSnapshot();
  assert.equal(unknownSettings.sensor, 'unknown');
  assert.equal(unknownSettings.notificationApp, 'unknown');
  assert.equal(unknownSettings.notificationChannel, 'unknown');
  assert.equal(unknownSettings.batteryOptimization, 'unknown');
});

test('请求方法只在显式调用时触达对应权限 API', async () => {
  const { service, calls } = createService({
    cameraRequestResult: 'blocked',
    notificationRequestResult: 'denied',
    batteryOptimizationRequestResult: true,
  });

  await service.getSnapshot();
  assert.equal(calls.requestCamera, 0);
  assert.equal(calls.requestNotificationRuntime, 0);
  assert.equal(calls.requestBatteryOptimization, 0);
  assert.equal(await service.requestCamera(), 'blocked');
  assert.equal(await service.requestNotifications(), 'denied');
  assert.equal(await service.requestBatteryOptimization(), true);
  assert.equal(calls.requestCamera, 1);
  assert.equal(calls.requestNotificationRuntime, 1);
  assert.equal(calls.requestBatteryOptimization, 1);

  const preAndroid13 = createService({ apiLevel: 32 });
  assert.equal(await preAndroid13.service.requestNotifications(), 'not-required');
  assert.equal(preAndroid13.calls.requestNotificationRuntime, 0);

  const preAndroid6 = createService({ apiLevel: 22 });
  assert.equal(await preAndroid6.service.requestBatteryOptimization(), true);
  assert.equal(preAndroid6.calls.requestBatteryOptimization, 0);
});

test('非 Android 平台不读取或请求 Android 权限', async () => {
  const { service, calls } = createService({ platform: 'ios' });
  assert.deepEqual(await service.getSnapshot(), {
    apiLevel: null,
    camera: 'unknown',
    sensor: 'unknown',
    notificationRuntime: 'unknown',
    notificationApp: 'unknown',
    notificationChannel: 'unknown',
    batteryOptimization: 'unknown',
  });
  assert.equal(await service.requestCamera(), 'unknown');
  assert.equal(await service.requestNotifications(), 'unknown');
  assert.equal(await service.requestBatteryOptimization(), false);
  assert.equal(calls.checkCamera, 0);
  assert.equal(calls.requestCamera, 0);
  assert.equal(calls.checkSensors, 0);
  assert.equal(calls.checkNotificationRuntime, 0);
  assert.equal(calls.requestNotificationRuntime, 0);
  assert.equal(calls.queryNotificationSettings, 0);
  assert.equal(calls.checkBatteryOptimization, 0);
  assert.equal(calls.requestBatteryOptimization, 0);
});
