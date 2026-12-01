// 通过公开更新命令验证真实完成判定、准入和失败恢复，不检查实现文本。
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { UpdateCoordinator } = require('../node_modules/.cache/native-test/app/updates/coordinator.js')
const { UpdateActivityGate } = require('../node_modules/.cache/native-test/app/updates/activity.js')
const update = { hash: 'compatible-update', name: '1.0.1', description: '修复界面显示' }
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
function harness(overrides = {}) {
  const activities = new UpdateActivityGate(), calls = []
  let nativeBusy = null, reloading = false, notify = () => {}
  const native = {
    getSnapshot: () => ({ busyReason: nativeBusy, reloading }),
    subscribe(listener) { notify = listener; return () => {} },
    async prepareReload() { calls.push('prepare'); reloading = true; return 'handoff-token' },
    async cancelReload(token) { assert.equal(token, 'handoff-token'); calls.push('restore'); reloading = false },
    async completeHandoff() { calls.push('handoff') },
    ...overrides.native,
  }
  const coordinator = new UpdateCoordinator(activities, native)
  coordinator.setDriver({
    async check() { calls.push('check'); return update },
    async download() { calls.push('download'); return true },
    async apply() { assert.equal(coordinator.beforeReload(), true); calls.push('apply') },
    async later() { calls.push('later') },
    ...overrides.driver,
  })
  return { coordinator, activities, calls, native, busy(reason) { nativeBusy = reason; notify(native.getSnapshot()) } }
}

test('启动检查不下载；100%字节仍等待SDK包准备成功，重复点击不并行下载', async () => {
  const completion = deferred()
  let downloads = 0
  const h = harness({ driver: { download() { downloads++; return completion.promise } } })
  await h.coordinator.check()
  assert.deepEqual(h.calls, ['check'])
  assert.equal(h.coordinator.getSnapshot().update.description, update.description)
  const downloading = h.coordinator.download()
  h.coordinator.progress(update.hash, 100, 100)
  await h.coordinator.download()
  await h.coordinator.restart()
  assert.equal(downloads, 1)
  assert.equal(h.coordinator.getSnapshot().phase, 'downloading')
  assert.equal(h.calls.includes('prepare'), false)
  completion.resolve(true); await downloading
  assert.equal(h.coordinator.getSnapshot().phase, 'ready')
  h.coordinator.dispose()
})

test('总量未知保持实际字节；收起或回前台不取消、不重开下载、不自动应用', async () => {
  const completion = deferred()
  let downloads = 0
  const h = harness({ driver: { download() { downloads++; return completion.promise } } })
  await h.coordinator.check()
  const downloading = h.coordinator.download()
  h.coordinator.progress(update.hash, 47, 0)
  h.coordinator.dismiss()
  assert.equal(h.coordinator.getSnapshot().total, null)
  assert.equal(h.coordinator.getSnapshot().received, 47)
  assert.equal(h.coordinator.getSnapshot().presented, false)
  h.coordinator.foreground()
  assert.equal(h.coordinator.getSnapshot().phase, 'downloading')
  completion.resolve(true); await downloading
  assert.equal(downloads, 1)
  assert.equal(h.calls.includes('apply'), false)
  h.coordinator.dispose()
})

test('稍后生效只登记下次启动，无扰不关闭且回前台不重载', async () => {
  const h = harness()
  await h.coordinator.check(); await h.coordinator.download(); await h.coordinator.later()
  h.coordinator.foreground()
  assert.equal(h.calls.includes('later'), true)
  assert.equal(h.calls.includes('prepare'), false)
  assert.equal(h.calls.includes('apply'), false)
  h.coordinator.dispose()
})

test('业务忙碌拒绝重载；结束后不重放，用户再次确认才切换', async () => {
  const h = harness()
  await h.coordinator.check(); await h.coordinator.download()
  const release = h.activities.begin('CAPTURE_PREPARING')
  await h.coordinator.restart()
  assert.equal(h.calls.includes('prepare'), false)
  assert.match(h.coordinator.getSnapshot().busyReason, /授权|准备/)
  release()
  assert.equal(h.coordinator.getSnapshot().busyReason, null)
  assert.equal(h.calls.includes('apply'), false)
  await h.coordinator.restart()
  assert.deepEqual(h.calls.slice(-2), ['prepare', 'apply'])
  assert.throws(() => h.activities.begin('CAPTURE_PREPARING'), { code: 'UPDATE_RELOADING' })
  await h.coordinator.reloadFailed()
  h.coordinator.dispose()
})

test('原生收尾拒绝和最后准入竞争均不应用或排队；不会恢复并未关闭的服务', async () => {
  const h = harness({ native: { async prepareReload() { throw Error('camera-busy') } } })
  await h.coordinator.check(); await h.coordinator.download()
  h.busy('CAPTURE_BUSY'); await h.coordinator.restart()
  assert.equal(h.calls.includes('apply'), false)
  h.busy(null); await h.coordinator.restart()
  assert.equal(h.coordinator.getSnapshot().phase, 'ready')
  assert.equal(h.calls.includes('restore'), false)
  assert.equal(h.calls.includes('apply'), false)
  const release = h.activities.begin('CAPTURE_PREPARING'); release()
  h.coordinator.dispose()
})

test('重复立即重启只关闭一次；SDK失败撤销后恢复旧等待服务并允许再次业务', async () => {
  const reload = deferred()
  const h = harness({ driver: { apply() { return reload.promise } } })
  await h.coordinator.check(); await h.coordinator.download()
  const restarting = h.coordinator.restart()
  await h.coordinator.restart()
  h.coordinator.foreground()
  assert.equal(h.calls.filter((call) => call === 'prepare').length, 1)
  assert.equal(h.calls.includes('handoff'), false)
  reload.reject(Error('native-reload-failed')); await restarting
  assert.equal(h.calls.filter((call) => call === 'restore').length, 1)
  assert.equal(h.coordinator.getSnapshot().phase, 'ready')
  assert.match(h.coordinator.getSnapshot().error, /失败/)
  const release = h.activities.begin('CAPTURE_PREPARING'); release()
  await h.coordinator.reloadFailed()
  assert.equal(h.calls.filter((call) => call === 'restore').length, 1)
  h.coordinator.dispose()
})

test('下载失败保留显式重试；恢复失败给出真实关闭反馈且不反复恢复', async () => {
  let downloads = 0
  const h = harness({
    driver: { async download() { return ++downloads > 1 }, async apply() { throw Error('reload') } },
    native: { async cancelReload() { h.calls.push('restore-failed'); throw Error('permission') } },
  })
  await h.coordinator.check(); await h.coordinator.download()
  assert.equal(h.coordinator.getSnapshot().phase, 'error')
  assert.equal(downloads, 1)
  await h.coordinator.download(); await h.coordinator.restart()
  assert.match(h.coordinator.getSnapshot().error, /未能恢复/)
  await h.coordinator.reloadFailed()
  assert.equal(h.calls.filter((call) => call === 'restore-failed').length, 1)
  h.coordinator.dispose()
})

test('自动检查失败不弹窗；未经过明确准入不能绕过SDK重载钩子', async () => {
  const h = harness({ driver: { async check() { throw Error('offline') } } })
  await h.coordinator.check()
  assert.equal(h.coordinator.getSnapshot().presented, false)
  assert.equal(h.coordinator.getSnapshot().phase, 'idle')
  assert.equal(h.coordinator.beforeReload(), false)
  h.coordinator.dispose()
})

test('无JS业务订阅的原生写链仍拒绝重载，暂停无在途后只恢复点击资格', async () => {
  const h = harness()
  try {
    await h.coordinator.check(); await h.coordinator.download()
    h.busy('RPPG_SYNC_BUSY')
    await h.coordinator.restart()
    assert.equal(h.calls.includes('prepare'), false)
    assert.equal(h.calls.includes('apply'), false)
    h.busy(null)
    assert.equal(h.calls.includes('apply'), false)
    await h.coordinator.restart()
    assert.deepEqual(h.calls.slice(-2), ['prepare', 'apply'])
  } finally { h.coordinator.dispose() }
})

test('手动检查区分未配置、无更新、失败、发现更新，且并发点击不重复请求', async () => {
  const activities = new UpdateActivityGate()
  const native = {
    getSnapshot: () => ({ busyReason: null, reloading: false }),
    subscribe: () => () => {},
    async prepareReload() { return 'token' },
    async cancelReload() {},
    async completeHandoff() {},
  }
  const unconfigured = new UpdateCoordinator(activities, native)
  assert.equal(await unconfigured.manualCheck(), 'unavailable')
  unconfigured.dispose()

  const upToDate = harness({ driver: { async check() { return null } } })
  assert.equal(await upToDate.coordinator.manualCheck(), 'up-to-date')
  assert.equal(upToDate.coordinator.getSnapshot().phase, 'idle')
  assert.equal(upToDate.coordinator.getSnapshot().presented, false)
  upToDate.coordinator.dispose()

  const errored = harness({ driver: { async check() { throw new Error('network') } } })
  assert.equal(await errored.coordinator.manualCheck(), 'error')
  assert.equal(errored.coordinator.getSnapshot().phase, 'idle')
  assert.equal(errored.coordinator.getSnapshot().presented, false)
  errored.coordinator.dispose()

  const pending = deferred()
  let checkCount = 0
  const concurrent = harness({ driver: { check() { checkCount += 1; return pending.promise } } })
  const first = concurrent.coordinator.manualCheck()
  const second = concurrent.coordinator.manualCheck()
  pending.resolve(update)
  assert.deepEqual(await Promise.all([first, second]), ['available', 'available'])
  assert.equal(checkCount, 1)
  assert.equal(concurrent.coordinator.getSnapshot().presented, true)
  concurrent.coordinator.dispose()
})

test('手动检查在已有更新、下载中或准备就绪时直接重新唤起弹窗且不中断下载', async () => {
  const downloadDeferred = deferred()
  let checks = 0
  const h = harness({
    driver: {
      async check() { checks += 1; return update },
      download() { return downloadDeferred.promise },
    },
  })
  try {
    assert.equal(await h.coordinator.manualCheck(), 'available')
    h.coordinator.dismiss()
    assert.equal(h.coordinator.getSnapshot().presented, false)
    assert.equal(await h.coordinator.manualCheck(), 'available')
    assert.equal(h.coordinator.getSnapshot().presented, true)
    assert.equal(checks, 1)

    const downloading = h.coordinator.download()
    h.coordinator.progress(update.hash, 50, 100)
    h.coordinator.dismiss()
    assert.equal(await h.coordinator.manualCheck(), 'downloading')
    assert.equal(h.coordinator.getSnapshot().presented, true)
    assert.equal(h.coordinator.getSnapshot().received, 50)

    downloadDeferred.resolve(true)
    await downloading
    h.coordinator.dismiss()
    assert.equal(await h.coordinator.manualCheck(), 'ready')
    assert.equal(h.coordinator.getSnapshot().presented, true)
    assert.equal(checks, 1)
  } finally { h.coordinator.dispose() }
})
