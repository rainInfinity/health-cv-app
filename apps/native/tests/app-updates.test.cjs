// 通过公开更新命令验证强制更新流程、原生包过期解析、准入与失败恢复，不检查实现文本。
const assert = require('node:assert/strict')
const { test } = require('node:test')
const {
  UpdateCoordinator,
  deriveLatestManifestUrl,
  resolvePushyCheckResult,
} = require('../node_modules/.cache/native-test/app/updates/coordinator.js')
const { UpdateActivityGate } = require('../node_modules/.cache/native-test/app/updates/activity.js')

const hotUpdate = { kind: 'hot', hash: 'compatible-update', name: '1.0.1', description: '修复界面显示' }
const nativeUpdate = {
  kind: 'native',
  downloadUrl: 'http://192.168.1.20:8080/#download',
  version: '1.0.5',
  description: '修复已知问题\n优化检测稳定性',
}
const deferred = () => {
  let resolve
  let reject
  const promise = new Promise((a, b) => { resolve = a; reject = b })
  return { promise, resolve, reject }
}

function harness(overrides = {}) {
  const activities = new UpdateActivityGate()
  const calls = []
  let nativeBusy = null
  let reloading = false
  let notify = () => {}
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
    async check() { calls.push('check'); return hotUpdate },
    async download() { calls.push('download'); return true },
    async apply() { assert.equal(coordinator.beforeReload(), true); calls.push('apply') },
    async openDownload(url) { calls.push(`open:${url}`) },
    exitApp() { calls.push('exit') },
    ...overrides.driver,
  })
  return { coordinator, activities, calls, native, busy(reason) { nativeBusy = reason; notify(native.getSnapshot()) } }
}

test('启动检查不下载；100%字节仍等待SDK包准备成功，下载中禁止退出且重复点击不并行下载', async () => {
  const completion = deferred()
  let downloads = 0
  const h = harness({ driver: { download() { downloads++; return completion.promise } } })
  await h.coordinator.check()
  assert.deepEqual(h.calls, ['check'])
  assert.equal(h.coordinator.getSnapshot().update.description, hotUpdate.description)
  const downloading = h.coordinator.download()
  h.coordinator.progress(hotUpdate.hash, 100, 100)
  await h.coordinator.download()
  await h.coordinator.restart()
  h.coordinator.exitApp()
  assert.equal(downloads, 1)
  assert.equal(h.coordinator.getSnapshot().phase, 'downloading')
  assert.equal(h.calls.includes('prepare'), false)
  assert.equal(h.calls.includes('exit'), false)
  completion.resolve(true)
  await downloading
  assert.equal(h.coordinator.getSnapshot().phase, 'ready')
  h.coordinator.exitApp()
  assert.equal(h.calls.filter((call) => call === 'exit').length, 1)
  h.coordinator.dispose()
})

test('总量未知保持实际字节；下载中回前台保持呈现且不取消、不重开下载、不自动应用', async () => {
  const completion = deferred()
  let downloads = 0
  const h = harness({ driver: { download() { downloads++; return completion.promise } } })
  await h.coordinator.check()
  const downloading = h.coordinator.download()
  h.coordinator.progress(hotUpdate.hash, 47, 0)
  assert.equal(h.coordinator.getSnapshot().total, null)
  assert.equal(h.coordinator.getSnapshot().received, 47)
  assert.equal(h.coordinator.getSnapshot().presented, true)
  h.coordinator.foreground()
  assert.equal(h.coordinator.getSnapshot().phase, 'downloading')
  assert.equal(h.coordinator.getSnapshot().presented, true)
  completion.resolve(true)
  await downloading
  assert.equal(downloads, 1)
  assert.equal(h.calls.includes('apply'), false)
  h.coordinator.dispose()
})

test('业务忙碌拒绝重载；结束后不重放，用户再次确认才切换，重载中禁止退出', async () => {
  const reload = deferred()
  const h = harness({ driver: { apply() { assert.equal(h.coordinator.beforeReload(), true); h.calls.push('apply'); return reload.promise } } })
  await h.coordinator.check()
  await h.coordinator.download()
  const release = h.activities.begin('CAPTURE_PREPARING')
  await h.coordinator.restart()
  assert.equal(h.calls.includes('prepare'), false)
  assert.match(h.coordinator.getSnapshot().busyReason, /授权|准备/)
  release()
  assert.equal(h.coordinator.getSnapshot().busyReason, null)
  assert.equal(h.calls.includes('apply'), false)
  const restarting = h.coordinator.restart()
  await Promise.resolve()
  h.coordinator.exitApp()
  assert.equal(h.calls.includes('exit'), false)
  assert.throws(() => h.activities.begin('CAPTURE_PREPARING'), { code: 'UPDATE_RELOADING' })
  reload.reject(new Error('reload-failed'))
  await restarting
  assert.deepEqual(h.calls.slice(-3), ['prepare', 'apply', 'restore'])
  h.coordinator.dispose()
})

test('原生收尾拒绝和最后准入竞争均不应用或排队；不会恢复并未关闭的服务', async () => {
  const h = harness({ native: { async prepareReload() { throw Error('camera-busy') } } })
  await h.coordinator.check()
  await h.coordinator.download()
  h.busy('CAPTURE_BUSY')
  await h.coordinator.restart()
  assert.equal(h.calls.includes('apply'), false)
  h.busy(null)
  await h.coordinator.restart()
  assert.equal(h.coordinator.getSnapshot().phase, 'ready')
  assert.equal(h.calls.includes('restore'), false)
  assert.equal(h.calls.includes('apply'), false)
  const release = h.activities.begin('CAPTURE_PREPARING')
  release()
  h.coordinator.dispose()
})

test('重复立即重启只关闭一次；SDK失败撤销后恢复旧等待服务并允许再次业务', async () => {
  const reload = deferred()
  const h = harness({ driver: { apply() { return reload.promise } } })
  await h.coordinator.check()
  await h.coordinator.download()
  const restarting = h.coordinator.restart()
  await h.coordinator.restart()
  h.coordinator.foreground()
  assert.equal(h.calls.filter((call) => call === 'prepare').length, 1)
  assert.equal(h.calls.includes('handoff'), false)
  reload.reject(Error('native-reload-failed'))
  await restarting
  assert.equal(h.calls.filter((call) => call === 'restore').length, 1)
  assert.equal(h.coordinator.getSnapshot().phase, 'ready')
  assert.match(h.coordinator.getSnapshot().error, /失败/)
  const release = h.activities.begin('CAPTURE_PREPARING')
  release()
  await h.coordinator.reloadFailed()
  assert.equal(h.calls.filter((call) => call === 'restore').length, 1)
  h.coordinator.dispose()
})

test('下载失败保留显式重试与退出；恢复失败给出真实关闭反馈且不反复恢复', async () => {
  let downloads = 0
  const h = harness({
    driver: { async download() { return ++downloads > 1 }, async apply() { throw Error('reload') } },
    native: { async cancelReload() { h.calls.push('restore-failed'); throw Error('permission') } },
  })
  await h.coordinator.check()
  await h.coordinator.download()
  assert.equal(h.coordinator.getSnapshot().phase, 'error')
  assert.equal(downloads, 1)
  h.coordinator.exitApp()
  assert.equal(h.calls.filter((call) => call === 'exit').length, 1)
  await h.coordinator.download()
  await h.coordinator.restart()
  assert.match(h.coordinator.getSnapshot().error, /未能恢复/)
  await h.coordinator.reloadFailed()
  assert.equal(h.calls.filter((call) => call === 'restore-failed').length, 1)
  h.coordinator.dispose()
})

test('启动检查断网失败静默放行不弹窗；未经过明确准入不能绕过SDK重载钩子', async () => {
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
    await h.coordinator.check()
    await h.coordinator.download()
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

test('原生包过期优先于旧基准热更新；正确拉取同源latest.json并支持空notes与降级文案', async () => {
  assert.equal(
    deriveLatestManifestUrl('http://120.0.0.1:8080/#download'),
    'http://120.0.0.1:8080/releases/android/latest.json',
  )
  assert.equal(deriveLatestManifestUrl('javascript:alert(1)'), null)

  // 同时返回 expired 与旧基准 update 时，优先走 native 且正确解析 latest.json
  const requestedUrls = []
  const withManifest = await resolvePushyCheckResult(
    {
      expired: true,
      downloadUrl: 'https://xinmu.example.com/#download',
      update: true,
      hash: 'stale-hot-hash',
      name: 'old-ppk',
    },
    {
      fetchImpl: async (url) => {
        requestedUrls.push(String(url))
        return {
          ok: true,
          async json() {
            return { version: '1.0.5', notes: ['修复已知问题', '优化心率测量体验'] }
          },
        }
      },
    },
  )
  assert.deepEqual(requestedUrls, ['https://xinmu.example.com/releases/android/latest.json'])
  assert.deepEqual(withManifest, {
    kind: 'native',
    downloadUrl: 'https://xinmu.example.com/#download',
    version: '1.0.5',
    description: '修复已知问题\n优化心率测量体验',
  })

  // notes 省略或为空数组时仍视为有效清单并保留版本号
  const withEmptyNotes = await resolvePushyCheckResult(
    { expired: true, downloadUrl: 'https://xinmu.example.com/download' },
    {
      fetchImpl: async () => ({
        ok: true,
        async json() { return { version: '1.0.6', notes: [] } },
      }),
    },
  )
  assert.deepEqual(withEmptyNotes, {
    kind: 'native',
    downloadUrl: 'https://xinmu.example.com/download',
    version: '1.0.6',
    description: '',
  })

  // latest.json 404 时静默降级为 version=null, description=''
  const fallback404 = await resolvePushyCheckResult(
    { expired: true, downloadUrl: 'http://192.168.1.20:8080/#download' },
    { fetchImpl: async () => ({ ok: false, status: 404 }) },
  )
  assert.deepEqual(fallback404, {
    kind: 'native',
    downloadUrl: 'http://192.168.1.20:8080/#download',
    version: null,
    description: '',
  })

  // latest.json 超时中断时静默降级，不抛出异常
  const fallbackTimeout = await resolvePushyCheckResult(
    { expired: true, downloadUrl: 'http://192.168.1.20:8080/#download' },
    {
      timeoutMs: 20,
      fetchImpl: (_url, init) => new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new Error('aborted')))
      }),
    },
  )
  assert.deepEqual(fallbackTimeout, {
    kind: 'native',
    downloadUrl: 'http://192.168.1.20:8080/#download',
    version: null,
    description: '',
  })

  // expired=true 但 downloadUrl 非法时不回退旧基准热更新
  const invalidUrl = await resolvePushyCheckResult({
    expired: true,
    downloadUrl: 'file:///tmp/evil.apk',
    update: true,
    hash: 'stale-hot-hash',
  })
  assert.equal(invalidUrl, null)
})

test('原生包更新点击前往官网下载保持弹窗不关闭，打开失败展示安全错误并允许退出', async () => {
  let shouldFail = false
  const h = harness({
    driver: {
      async check() { h.calls.push('check'); return nativeUpdate },
      async openDownload(url) {
        h.calls.push(`open:${url}`)
        if (shouldFail) throw new Error('no-browser')
      },
    },
  })
  await h.coordinator.check()
  assert.equal(h.coordinator.getSnapshot().update.kind, 'native')
  assert.equal(h.coordinator.getSnapshot().presented, true)

  // 原生包分支调用热更新 download / restart 无副作用
  await h.coordinator.download()
  await h.coordinator.restart()
  assert.equal(h.calls.includes('download'), false)
  assert.equal(h.calls.includes('prepare'), false)

  await h.coordinator.openDownload()
  assert.equal(h.calls.includes(`open:${nativeUpdate.downloadUrl}`), true)
  h.coordinator.foreground()
  assert.equal(h.coordinator.getSnapshot().presented, true)
  assert.equal(h.coordinator.getSnapshot().error, null)

  shouldFail = true
  await h.coordinator.openDownload()
  assert.equal(h.coordinator.getSnapshot().presented, true)
  assert.match(h.coordinator.getSnapshot().error, /浏览器|官网/)

  h.coordinator.exitApp()
  assert.equal(h.calls.includes('exit'), true)
  h.coordinator.dispose()
})

test('手动检查区分未配置、无更新、失败、发现热更新与原生包过期，并发点击不重复请求', async () => {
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

  const nativeFound = harness({ driver: { async check() { return nativeUpdate } } })
  assert.equal(await nativeFound.coordinator.manualCheck(), 'available')
  assert.equal(nativeFound.coordinator.getSnapshot().update.kind, 'native')
  assert.equal(nativeFound.coordinator.getSnapshot().presented, true)
  nativeFound.coordinator.dispose()

  const pending = deferred()
  let checkCount = 0
  const concurrent = harness({ driver: { check() { checkCount += 1; return pending.promise } } })
  const first = concurrent.coordinator.manualCheck()
  const second = concurrent.coordinator.manualCheck()
  pending.resolve(hotUpdate)
  assert.deepEqual(await Promise.all([first, second]), ['available', 'available'])
  assert.equal(checkCount, 1)
  assert.equal(concurrent.coordinator.getSnapshot().presented, true)
  concurrent.coordinator.dispose()
})

test('手动检查在已有更新、下载中或准备就绪时直接保持弹窗呈现且不中断下载', async () => {
  const downloadDeferred = deferred()
  let checks = 0
  const h = harness({
    driver: {
      async check() { checks += 1; return hotUpdate },
      download() { return downloadDeferred.promise },
    },
  })
  try {
    assert.equal(await h.coordinator.manualCheck(), 'available')
    assert.equal(await h.coordinator.manualCheck(), 'available')
    assert.equal(h.coordinator.getSnapshot().presented, true)
    assert.equal(checks, 1)

    const downloading = h.coordinator.download()
    h.coordinator.progress(hotUpdate.hash, 50, 100)
    assert.equal(await h.coordinator.manualCheck(), 'downloading')
    assert.equal(h.coordinator.getSnapshot().presented, true)
    assert.equal(h.coordinator.getSnapshot().received, 50)

    downloadDeferred.resolve(true)
    await downloading
    assert.equal(await h.coordinator.manualCheck(), 'ready')
    assert.equal(h.coordinator.getSnapshot().presented, true)
    assert.equal(checks, 1)
  } finally { h.coordinator.dispose() }
})
