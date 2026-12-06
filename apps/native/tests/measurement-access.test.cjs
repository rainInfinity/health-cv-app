// 消费共用入口Hook，只有身份、五项基本体征健康资料与目录全部通过才允许导航或启动。
const assert = require('node:assert/strict')
const { test } = require('node:test')
const Module = require('node:module')
const base = '../node_modules/.cache/native-test/'

const COMPLETE_PROFILE = {
  name: '小安',
  gender: 1,
  birthDate: '1992-06-15',
  heightCm: '172.0',
  weightKg: '65.0',
  medicalHistory: null,
  historyJson: {},
}

function harness({
  status = 'authenticated',
  legalAgreed = true,
  legalConsent = true,
  modelFails = false,
  profile = COMPLETE_PROFILE,
  profileFails = false,
  onProfileFetch,
} = {}) {
  let generation = 1, identity = { status, userId: 7, username: 'member' }, cleanup
  const calls = [], notices = [], modals = []
  const auth = {
    state: { get: () => identity },
    getSessionGeneration: () => generation,
    isAuthenticatedAt: (value) => identity.status === 'authenticated' && generation === value,
  }
  const queries = {
    profile: () => ({
      queryKey: ['server', 'profile', generation],
      enabled: true,
      staleTime: 60_000,
      async queryFn({ signal }) {
        calls.push(['profile'])
        if (onProfileFetch) await onProfileFetch(signal)
        if (profileFails) throw new Error('profile-network-failed')
        return profile
      },
    }),
  }
  const queryClient = {
    async ensureQueryData(options) {
      return options.queryFn({ signal: new AbortController().signal })
    },
  }
  const services = {
    auth,
    queries,
    queryClient,
    measurements: {
      async prepare(method) {
        calls.push(['model', method])
        if (modelFails) throw Error('missing-model')
      },
    },
  }
  const load = Module._load
  Module._load = function (request, parent, isMain) {
    if (request === 'react') return { createElement: (type, props) => ({ type, props }), useCallback: (fn) => fn, useRef: (value) => ({ current: value }) }
    if (request === '@react-navigation/native') return { useNavigation: () => ({ navigate: (name, params) => calls.push(['navigate', name, params]) }), useFocusEffect(callback) { cleanup = callback() } }
    if (request === '../bootstrap') return { appServices: services }
    if (request === '../i18n/feedbackMessages') return { feedbackMessages: { get: () => ({ dismiss: '关闭' }) } }
    if (request === '../legal') {
      let agreed = legalAgreed
      return {
        hasAgreedLegalConsent: () => agreed,
        ensureLegalConsent: async () => {
          calls.push(['legal'])
          const ok = typeof legalConsent === 'function' ? await legalConsent() : legalConsent
          if (ok) agreed = true
          return ok
        },
      }
    }
    if (request === '@/shared/components/FeedbackHost') return { useFeedback: () => ({ showToast(value) { notices.push(value) }, showModal(value) { modals.push(value) } }) }
    if (request === '@/app/updates/activity') return require(`${base}app/updates/activity.js`)
    if (request === '@/pages/user/profile/HealthProfileDialogContent') return { HealthProfileGateDialogContent: 'HealthProfileGateDialogContent' }
    if (request === '@/pages/user/profileMessages') {
      return {
        profileMessages: {
          get: () => ({
            gateProfileLoadFailed: '健康资料获取失败，请稍后重试',
            gateModalTitle: '请先完善健康资料',
            gateModalPrimary: '前往完善资料',
            gateModalSecondaryMeasurement: '暂不检测',
            gateModalSecondaryPassive: '暂不开启',
          }),
        },
      }
    }
    return load.call(this, request, parent, isMain)
  }
  const location = require.resolve(`${base}app/measurement/useMeasurementAccess.js`)
  delete require.cache[location]
  let check
  try { check = require(location).useMeasurementAccess() } finally { Module._load = load }
  return {
    check,
    calls,
    notices,
    modals,
    blur() { cleanup() },
    changeAccount(userId) {
      generation++
      identity = { status: 'authenticated', userId, username: 'other' }
    },
  }
}

test('全部产品入口未登录、恢复中与不可确认均不访问资料和目录；仅游客进入现有登录', async () => {
  for (const method of ['face', 'passive', 'fingertip', 'chest']) {
    for (const status of ['anonymous', 'restoring', 'unavailable']) {
      const h = harness({ status })
      assert.equal(await h.check(method), false)
      assert.equal(h.calls.filter((call) => call[0] === 'profile' || call[0] === 'model').length, 0)
      assert.deepEqual(
        h.calls.filter((call) => call[0] === 'navigate'),
        status === 'anonymous' ? [['navigate', 'Login', undefined]] : [],
      )
    }
  }
})

test('已登录且资料完整账号直接检查资料并进入统一目录，不额外弹出资料拦截框', async () => {
  const h = harness()
  assert.equal(await h.check('fingertip'), true)
  assert.equal(await h.check('chest'), true)
  assert.equal(h.modals.length, 0)
  assert.deepEqual(h.calls, [['profile'], ['model', 'fingertip'], ['profile'], ['model', 'chest']])
})

test('未同意协议且点击继续仅浏览时，在认证与资料检查前直接阻断并不跳转登录', async () => {
  const h = harness({ status: 'anonymous', legalAgreed: false, legalConsent: false })
  assert.equal(await h.check('chest'), false)
  assert.deepEqual(h.calls, [['legal']])
  assert.equal(h.modals.length, 0)
  assert.equal(h.notices.length, 0)

  const agreedLater = harness({ status: 'anonymous', legalAgreed: false, legalConsent: true })
  assert.equal(await agreedLater.check('chest'), false)
  assert.deepEqual(agreedLater.calls, [['legal'], ['navigate', 'Login', undefined]])
})

test('健康资料未完善时阻断进入模型准备并弹出拦截弹窗，点击前往完善携带续接目标', async () => {
  const incomplete = { name: '小安', gender: 0, birthDate: null, heightCm: null, weightKg: null }
  const h = harness({ profile: incomplete })
  const entry = { method: 'chest', target: 'bloodPressure' }
  assert.equal(await h.check('chest', { entry }), false)
  assert.deepEqual(h.calls, [['profile']])
  assert.equal(h.modals.length, 1)
  assert.equal(h.modals[0].title, '请先完善健康资料')
  assert.equal(h.modals[0].actions[0].label, '前往完善资料')
  assert.equal(h.modals[0].actions[1].label, '暂不检测')

  h.modals[0].actions[0].onPress()
  assert.deepEqual(h.calls[1], [
    'navigate',
    'ProfileHealth',
    { flow: { mode: 'gate', target: { kind: 'measurement', entry } } },
  ])

  const passiveHarness = harness({ profile: incomplete })
  assert.equal(await passiveHarness.check('passive'), false)
  assert.deepEqual(passiveHarness.calls, [['profile']])
  assert.equal(passiveHarness.modals.length, 1)
  assert.equal(passiveHarness.modals[0].actions[1].label, '暂不开启')
  passiveHarness.modals[0].actions[0].onPress()
  assert.deepEqual(passiveHarness.calls[1], [
    'navigate',
    'ProfileHealth',
    { flow: { mode: 'gate', target: { kind: 'passive' } } },
  ])
})

test('检测前拉取健康资料失败弹出安全错误 Toast 并阻断进入', async () => {
  const h = harness({ profileFails: true })
  assert.equal(await h.check('chest'), false)
  assert.deepEqual(h.calls, [['profile']])
  assert.equal(h.modals.length, 0)
  assert.equal(h.notices.length, 1)
  assert.equal(h.notices[0].tone, 'error')
  assert.equal(h.notices[0].message, '健康资料获取失败，请稍后重试')
})

test('资料查询或目录准备期间换号或离页不能继续本次开始或弹出迟到反馈', async () => {
  const h = harness()
  const changing = h.check('chest'); h.changeAccount(9)
  assert.equal(await changing, false)
  assert.equal(h.modals.length, 0)

  const leave = harness(); const pending = leave.check('fingertip'); leave.blur()
  assert.equal(await pending, false)
  assert.equal(leave.modals.length, 0)

  const blurOnProfile = harness({
    profileFails: true,
    onProfileFetch: () => new Promise((resolve) => setTimeout(resolve, 10)),
  })
  const pendingProfile = blurOnProfile.check('chest')
  blurOnProfile.blur()
  assert.equal(await pendingProfile, false)
  assert.equal(blurOnProfile.notices.length, 0)
})

test('准备跳过不能替代目录门控，面部与无扰缺匹配模型同样不放行', async () => {
  for (const method of ['fingertip', 'chest', 'face', 'passive']) {
    const h = harness({ modelFails: true })
    assert.equal(await h.check(method), false)
    assert.deepEqual(h.calls, [['profile'], ['model', method]])
  }
})
