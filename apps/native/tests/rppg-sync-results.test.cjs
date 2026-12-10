// 真实消费持久同步项，验证最终读数、漏事件恢复及换号后的迟到结果隔离。
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { adaptRPPGResult } = require('../node_modules/.cache/native-test/app/rppg/rppgResult.js')
const { presentRPPGCompletion } = require('../node_modules/.cache/native-test/app/rppg/rppgPresentation.js')
const { RPPGSyncResults } = require('../node_modules/.cache/native-test/app/rppg/syncResults.js')

const owner = { serviceBaseUrl: 'https://service.example', channel: 'android-cn', userId: 7, generation: 3 }
const record = { sessionId: 'session-a', source: 'active', durationMs: 30004, ...owner, taskId: 211, phase: 'submitted', errorCode: null, healthRevisionPending: true }
function task(overrides = {}) {
  return {
    taskId: 211, modelCode: 'rppg.active.offline.hr', isExample: false, status: 'SUCCEEDED',
    measurement: { captureMethod: 'face', captureMode: 'active', durationMs: 30004 },
    result: { hr: 80.375, sessionId: 'session-a', source: 'active', validWindowCount: 3, algorithmVersion: 'native-rppg-v2', configVersion: 'config-v3', termination: 'target_duration', signalStatus: 'valid_heart_rate' },
    ...overrides,
  }
}
function harness(read = async () => task()) {
  let identity = owner, views = new Map(), failed = false
  const calls = []
  let rows = [record]
  const coordinator = new RPPGSyncResults({
    native: {
      async list() { return rows },
      async acknowledge(taskId, valid) { calls.push(['ack', taskId, valid]); rows = rows.map(r => ({ ...r, healthRevisionPending: false, phase: 'terminal' })) },
    },
    currentOwner: () => identity,
    async readTask(id, generation, signal) { calls.push(['read', id, generation]); return read(id, signal) },
    async invalidate(generation) { calls.push(['invalidate', generation]) },
    publish(next, error) { views = next; failed = error },
    beginObservation() { calls.push(['observe']); return () => calls.push(['unobserve']) },
  })
  return { coordinator, calls, views: () => views, failed: () => failed, switchAccount(next) { identity = next }, setRows(next) { rows = next } }
}

test('最终采用关联任务顶层原精度心率，不读取逐搏或伪造质量', () => {
  assert.deepEqual(adaptRPPGResult(task(), record), { state: 'succeeded', hr: 80.375 })
  for (const changed of [
    { source: 'passive' }, { sessionId: 'other' }, { validWindowCount: 0 }, { hr: NaN },
  ]) {
    assert.equal(adaptRPPGResult(task({ result: { ...task().result, ...changed } }), record).state, 'unavailable')
  }
  assert.equal(adaptRPPGResult(task({ measurement: { captureMethod: 'face', captureMode: 'active', durationMs: 30000 } }), record).state, 'unavailable')
  assert.equal(adaptRPPGResult(task({ modelCode: 'rppg.passive.offline.hr' }), record).state, 'unavailable')
})

test('无信号、提交和查询失败均不展示预览均值为最终心率', () => {
  const noSignal = adaptRPPGResult(task({ status: 'FAILED', result: null, failureCode: 'INFERENCE.QUALITY_REJECTED', qualityFailure: { reason: 'NO_VALID_SIGNAL', details: null } }), record)
  assert.deepEqual(noSignal, { state: 'no_signal', hr: null })
  const view = { record, result: noSignal, queryFailed: false }
  assert.equal(presentRPPGCompletion(view, false).hr, null)
  assert.equal(presentRPPGCompletion({ ...view, result: { state: 'pending', hr: null } }, false).hr, null)
  assert.equal(presentRPPGCompletion({ ...view, queryFailed: true }, false).canRefresh, true)
})

test('没有完成事件也从持久待核对项读取原任务，再失效健康查询后确认消费', async () => {
  const h = harness()
  try {
    await h.coordinator.refresh()
    assert.deepEqual(h.calls, [['read', 211, 3], ['invalidate', 3], ['ack', 211, true]])
    assert.deepEqual(h.views().get('session-a').result, { state: 'succeeded', hr: 80.375 })
    await h.coordinator.refresh()
    assert.equal(h.calls.filter(c => c[0] === 'read').length, 1)
  } finally { h.coordinator.dispose() }
})

test('无信号只确认原任务，不失效或清空已有健康记录', async () => {
  const h = harness(async () => task({ status: 'FAILED', result: null, failureCode: 'INFERENCE.QUALITY_REJECTED', qualityFailure: { reason: 'NO_VALID_SIGNAL', details: null } }))
  try {
    await h.coordinator.refresh()
    assert.deepEqual(h.calls, [['read', 211, 3], ['ack', 211, false]])
    assert.equal(h.views().get('session-a').result.state, 'no_signal')
  } finally { h.coordinator.dispose() }
})

test('换号不查询旧归属，旧代次迟到成功不失效新账号健康缓存', async () => {
  let resolve
  const h = harness(() => new Promise(r => { resolve = r }))
  try {
    const pending = h.coordinator.refresh()
    await new Promise(r => setImmediate(r))
    h.switchAccount({ ...owner, userId: 9, generation: 4 })
    const switched = h.coordinator.refresh()
    resolve(task())
    await Promise.all([pending, switched])
    assert.deepEqual(h.calls, [['read', 211, 3]])
    assert.equal(h.views().size, 0)
  } finally { h.coordinator.dispose() }
})

test('查询失败保留原任务待核对资格，不重建或重新提交', async () => {
  let fail = true
  const h = harness(async () => { if (fail) throw Error('offline'); return task() })
  try {
    await h.coordinator.refresh()
    assert.equal(h.views().get('session-a').queryFailed, true)
    assert.deepEqual(h.calls, [['read', 211, 3]])
    fail = false
    await h.coordinator.refresh()
    assert.deepEqual(h.calls, [['read', 211, 3], ['read', 211, 3], ['invalidate', 3], ['ack', 211, true]])
  } finally { h.coordinator.dispose() }
})

test('面部检测无信号标签精简为无结果，且全部 12 种采集与云端状态标签均为 3–4 字', () => {
  const zhCN = require('../src/app/i18n/locales/zh-CN.json')
  const face = zhCN['pages/face-measurement']
  assert.equal(face.noSignal, '无结果')
  assert.equal(face.noSignalHint, '本轮未生成有效心率')
  const allStatusKeys = [
    'ready', 'measuring', 'ended',
    'syncReadFailed', 'synced', 'noSignal', 'resultFailed',
    'syncing', 'submitted', 'createUnknown', 'syncFailed', 'syncPending',
  ]
  for (const key of allStatusKeys) {
    assert.ok(face[key].length >= 3 && face[key].length <= 4, `${key}: ${face[key]}`)
  }
})
