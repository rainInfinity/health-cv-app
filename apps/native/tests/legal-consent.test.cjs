// 验证设备级协议同意版本的持久化、版本升级重弹与写入失败容错。

const assert = require('node:assert/strict')
const { before, test } = require('node:test')

const {
  createPersistentStorageEngine,
} = require('../node_modules/.cache/native-test/app/storage/persistentEngine.js')
const {
  CURRENT_LEGAL_CONSENT_VERSION,
  createLegalConsentTracker,
  createLegalConsentVersionPreference,
} = require('../node_modules/.cache/native-test/app/preferences/legalConsent.js')
const {
  createLegalConsentController,
} = require('../node_modules/.cache/native-test/app/legal/legalConsentController.js')
const {
  setUpdatesLegalConsentBlocked,
  setUpdatesPresentationRoute,
  updatesPresentationAllowed,
} = require('../node_modules/.cache/native-test/app/updates/presentation.js')

const persistentEvents = {
  addEventListener() {},
  removeEventListener() {},
}

let setPersistentEngine

function createStorage(values = new Map()) {
  let writeFailure = null

  return {
    failWrites(error) {
      writeFailure = error
    },
    getString(key) {
      return values.get(key)
    },
    set(key, value) {
      if (writeFailure) throw writeFailure
      values.set(key, value)
    },
    remove(key) {
      return values.delete(key)
    },
    contains(key) {
      return values.has(key)
    },
    getAllKeys() {
      return [...values.keys()]
    },
  }
}

before(async () => {
  ;({ setPersistentEngine } = await import('@nanostores/persistent'))
})

test('首次无记录视为未同意，写入当前版本后重启恢复为已同意', () => {
  const storage = createStorage()
  setPersistentEngine(createPersistentStorageEngine(storage), persistentEvents)

  const pref1 = createLegalConsentVersionPreference('app.legal-consent-version.persist')
  const tracker1 = createLegalConsentTracker(pref1, CURRENT_LEGAL_CONSENT_VERSION)

  assert.equal(tracker1.hasAgreed(), false)
  assert.equal(tracker1.recordConsent(), true)
  assert.equal(tracker1.hasAgreed(), true)
  assert.equal(storage.getString('app.legal-consent-version.persist'), CURRENT_LEGAL_CONSENT_VERSION)

  // 模拟进程重启后重建持久化 Store，仍保持已同意状态。
  const pref2 = createLegalConsentVersionPreference('app.legal-consent-version.persist')
  const tracker2 = createLegalConsentTracker(pref2, CURRENT_LEGAL_CONSENT_VERSION)
  assert.equal(tracker2.hasAgreed(), true)
})

test('协议版本升级后旧版本同意记录失效，触发重新同意', () => {
  const storage = createStorage(new Map([['app.legal-consent-version.upgrade', '2026-01-01']]))
  setPersistentEngine(createPersistentStorageEngine(storage), persistentEvents)

  const pref = createLegalConsentVersionPreference('app.legal-consent-version.upgrade')
  const tracker = createLegalConsentTracker(pref, CURRENT_LEGAL_CONSENT_VERSION)

  assert.equal(pref.get(), '2026-01-01')
  assert.equal(tracker.hasAgreed(), false)

  assert.equal(tracker.recordConsent(), true)
  assert.equal(tracker.hasAgreed(), true)
  assert.equal(pref.get(), CURRENT_LEGAL_CONSENT_VERSION)
})

test('MMKV 写入失败时返回 false，但在当前进程内存放行，下次冷启动仍视为未同意', () => {
  const storage = createStorage()
  storage.failWrites(new Error('disk full'))
  setPersistentEngine(createPersistentStorageEngine(storage), persistentEvents)

  const pref1 = createLegalConsentVersionPreference('app.legal-consent-version.fail')
  const tracker1 = createLegalConsentTracker(pref1, CURRENT_LEGAL_CONSENT_VERSION)

  assert.equal(tracker1.hasAgreed(), false)
  assert.equal(tracker1.recordConsent(), false)
  assert.equal(tracker1.hasAgreed(), true)
  assert.equal(pref1.get(), null)

  // 模拟下次冷启动（新的 tracker 与存储实例），因未落盘应再次要求同意。
  const pref2 = createLegalConsentVersionPreference('app.legal-consent-version.fail')
  const tracker2 = createLegalConsentTracker(pref2, CURRENT_LEGAL_CONSENT_VERSION)
  assert.equal(tracker2.hasAgreed(), false)
})

test('首次离开开屏进入首屏自动弹出启动协议弹窗且本进程仅触发一次', () => {
  let agreed = false
  const controller = createLegalConsentController({
    hasAgreed: () => agreed,
    recordConsent: () => {
      agreed = true
      return true
    },
  })

  controller.handleRouteChange('Startup')
  assert.equal(controller.legalConsentActive.get(), false)
  assert.equal(controller.dialogVisible.get(), false)

  controller.handleRouteChange('Onboarding')
  assert.equal(controller.legalConsentActive.get(), true)
  assert.equal(controller.dialogVisible.get(), true)
  assert.equal(controller.activeRequest.get()?.source, 'startup')

  const dismissed = controller.browseOnly()
  assert.deepEqual(dismissed, { source: 'startup', routeName: 'Onboarding' })
  assert.equal(controller.legalConsentActive.get(), false)
  assert.equal(controller.dialogVisible.get(), false)

  // 同进程内后续切换页面不再自动弹出启动协议弹窗。
  controller.handleRouteChange('Home')
  controller.handleRouteChange('Features')
  assert.equal(controller.legalConsentActive.get(), false)
})

test('仅浏览受限入口拦截后同意自动续接，点击继续仅浏览不执行原动作且重复触发防重', async () => {
  let agreed = false
  const controller = createLegalConsentController({
    hasAgreed: () => agreed,
    recordConsent: () => {
      agreed = true
      return true
    },
  })
  controller.handleRouteChange('Home')
  controller.browseOnly()

  let syncRunCount = 0
  let duplicateRunCount = 0
  assert.equal(controller.requireLegalConsent(() => { syncRunCount += 1 }), false)
  assert.equal(controller.activeRequest.get()?.source, 'gate')
  // 弹窗已激活时重复点击不覆盖待续接回调。
  assert.equal(controller.requireLegalConsent(() => { duplicateRunCount += 1 }), false)
  assert.equal(await controller.ensureLegalConsent(), false)

  controller.browseOnly()
  assert.equal(syncRunCount, 0)
  assert.equal(duplicateRunCount, 0)

  // 异步门控：点击继续仅浏览返回 false。
  const deniedPromise = controller.ensureLegalConsent()
  assert.equal(controller.activeRequest.get()?.source, 'gate')
  controller.browseOnly()
  assert.equal(await deniedPromise, false)

  // 异步门控：点击同意并继续返回 true，后续调用直接放行。
  const allowedPromise = controller.ensureLegalConsent()
  assert.deepEqual(controller.agree(), { saved: true })
  assert.equal(await allowedPromise, true)
  assert.equal(agreed, true)
  assert.equal(controller.requireLegalConsent(() => { syncRunCount += 1 }), true)
  assert.equal(syncRunCount, 1)
  assert.equal(await controller.ensureLegalConsent(), true)
})

test('跳转协议阅读页时暂隐协议弹窗但保留待续接回调，返回来源页自动恢复展示', () => {
  let agreed = false
  let resumed = false
  const controller = createLegalConsentController({
    hasAgreed: () => agreed,
    recordConsent: () => {
      agreed = true
      return true
    },
  })

  controller.handleRouteChange('User')
  controller.browseOnly()

  controller.requireLegalConsent(() => { resumed = true })
  assert.equal(controller.legalConsentActive.get(), true)
  assert.equal(controller.dialogVisible.get(), true)

  // 跳入《用户协议》阅读页：暂隐弹窗，但激活态与回调保持不变。
  controller.handleRouteChange('AboutTerms')
  assert.equal(controller.legalConsentActive.get(), true)
  assert.equal(controller.dialogVisible.get(), false)

  // 返回原页自动恢复弹窗，点击同意后仍能续接原回调。
  controller.handleRouteChange('User')
  assert.equal(controller.dialogVisible.get(), true)
  controller.agree()
  assert.equal(resumed, true)
  assert.equal(controller.legalConsentActive.get(), false)
  assert.equal(controller.dialogVisible.get(), false)
})

test('协议同意弹窗激活期间（含跳转协议阅读页暂隐期）强制更新呈现准入让位，关闭后恢复', () => {
  let agreed = false
  const controller = createLegalConsentController({
    hasAgreed: () => agreed,
    recordConsent: () => {
      agreed = true
      return true
    },
  })
  const unsubscribe = controller.legalConsentActive.subscribe((active) => {
    setUpdatesLegalConsentBlocked(active)
  })

  try {
    setUpdatesPresentationRoute('Home')
    controller.handleRouteChange('Home')
    assert.equal(controller.legalConsentActive.get(), true)
    assert.equal(updatesPresentationAllowed.get(), false)

    // 进入隐私政策阅读页期间仍属于协议决策过程，强制更新不抢占。
    setUpdatesPresentationRoute('AboutPrivacy')
    controller.handleRouteChange('AboutPrivacy')
    assert.equal(controller.dialogVisible.get(), false)
    assert.equal(updatesPresentationAllowed.get(), false)

    // 返回主页并完成协议选择后，更新准入恢复放行。
    setUpdatesPresentationRoute('Home')
    controller.handleRouteChange('Home')
    assert.equal(updatesPresentationAllowed.get(), false)
    controller.agree()
    assert.equal(updatesPresentationAllowed.get(), true)
  } finally {
    unsubscribe()
    setUpdatesLegalConsentBlocked(false)
    setUpdatesPresentationRoute(undefined)
  }
})
