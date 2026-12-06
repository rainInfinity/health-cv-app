/** 所有产品入口共享身份、健康资料五项必填完善度与目录门控；登录完成不隐式启动设备。 */
import { createElement, useCallback, useRef } from 'react'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import type { Rsp } from '@health-cv-app/cloud-client'
import { appServices } from '../bootstrap'
import { feedbackMessages } from '../i18n/feedbackMessages'
import { ensureLegalConsent, hasAgreedLegalConsent } from '../legal'
import type { MeasurementRouteParams, ProfileHealthGateTarget, RootStackParamList } from '../navigation/types'
import { evaluateHealthProfileCompleteness } from '../profile/healthProfileCompleteness'
import type { ProductMeasurementMethod } from './cloudPlan'
import { METHOD_ENTRIES } from './entry'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { updateActivities } from '@/app/updates/activity'
import { HealthProfileGateDialogContent } from '@/pages/user/profile/HealthProfileDialogContent'
import { profileMessages } from '@/pages/user/profileMessages'

/** 测量前门控的可选调用上下文。 */
export interface MeasurementAccessOptions {
  /** 主动检测入口路由上下文；资料未完善时用于补全后自动续接原检测。 */
  entry?: MeasurementRouteParams
}

/** 核对当前登录、基本体征五项健康资料完善度与统一模型目录。 */
export function useMeasurementAccess(): (
  method: ProductMeasurementMethod,
  options?: MeasurementAccessOptions,
) => Promise<boolean> {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const { showToast, showModal } = useFeedback()
  const focused = useRef(false)
  const pending = useRef<Promise<boolean> | null>(null)
  const cancel = useRef<(() => void) | null>(null)
  useFocusEffect(useCallback(() => {
    focused.current = true
    return () => { focused.current = false; cancel.current?.(); cancel.current = null }
  }, []))
  return useCallback((method: ProductMeasurementMethod, options?: MeasurementAccessOptions) => {
    if (pending.current) return pending.current
    let releaseActivity: (() => void) | undefined
    const operation = (async () => {
      if (!focused.current) return false
      if (!hasAgreedLegalConsent()) {
        if (!await ensureLegalConsent()) return false
        if (!focused.current) return false
      }
      releaseActivity = updateActivities.begin('CAPTURE_PREPARING')
      if (!appServices) { showToast({ tone: 'error', message: '云端检测服务暂不可用，请稍后再试。' }); return false }
      const { auth, measurements, queries, queryClient } = appServices
      const identity = auth.state.get()
      if (identity.status !== 'authenticated') {
        if (identity.status === 'anonymous') navigation.navigate('Login')
        else showToast({ tone: 'information', message: identity.status === 'restoring' ? '正在恢复账号，请稍后再次开始。' : '暂时无法确认账号，请恢复登录后再次开始。' })
        return false
      }
      const generation = auth.getSessionGeneration()
      const valid = () => focused.current && auth.isAuthenticatedAt(generation)

      const profileController = new AbortController()
      cancel.current = () => profileController.abort()
      let profile: Rsp.Users.MyProfile
      try {
        const profileQuery = queries.profile()
        profile = await queryClient.ensureQueryData({
          ...profileQuery,
          queryFn: ({ signal }) => {
            const linked = new AbortController()
            const onCancel = () => linked.abort()
            if (profileController.signal.aborted || signal.aborted) {
              linked.abort()
            } else {
              profileController.signal.addEventListener('abort', onCancel, { once: true })
              signal.addEventListener('abort', onCancel, { once: true })
            }
            return profileQuery.queryFn({ signal: linked.signal }).finally(() => {
              profileController.signal.removeEventListener('abort', onCancel)
              signal.removeEventListener('abort', onCancel)
            })
          },
        })
      } catch {
        if (valid()) {
          showToast({ tone: 'error', message: profileMessages.get().gateProfileLoadFailed })
        }
        return false
      } finally {
        cancel.current = null
      }
      if (!valid()) return false

      const completeness = evaluateHealthProfileCompleteness(profile)
      if (!completeness.isComplete) {
        const messages = profileMessages.get()
        const shared = feedbackMessages.get()
        const isPassive = method === 'passive'
        const target: ProfileHealthGateTarget = isPassive
          ? { kind: 'passive' }
          : { kind: 'measurement', entry: options?.entry ?? METHOD_ENTRIES[method] }
        showModal({
          title: messages.gateModalTitle,
          content: createElement(HealthProfileGateDialogContent, {
            completeness,
            kind: isPassive ? 'passive' : 'measurement',
          }),
          closeLabel: shared.dismiss,
          actions: [
            {
              label: messages.gateModalPrimary,
              primary: true,
              onPress: () => navigation.navigate('ProfileHealth', { flow: { mode: 'gate', target } }),
            },
            {
              label: isPassive
                ? messages.gateModalSecondaryPassive
                : messages.gateModalSecondaryMeasurement,
            },
          ],
        })
        return false
      }

      const controller = new AbortController()
      cancel.current = () => controller.abort()
      try { await measurements.prepare(method, controller.signal) }
      catch {
        if (valid()) showToast({ tone: 'error', message: '当前渠道的统一检测场景不可用，未启动设备。请稍后再试。' })
        return false
      } finally { cancel.current = null }
      return valid()
    })().catch(() => {
      if (focused.current) showToast({ tone: 'error', message: '云端检测准备未完成，未启动设备。请再次明确开始。' })
      return false
    }).finally(() => releaseActivity?.())
    pending.current = operation
    void operation.finally(() => { if (pending.current === operation) pending.current = null })
    return operation
  }, [navigation, showModal, showToast])
}
