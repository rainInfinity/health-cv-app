/** 统一展示摄像头、传感器、通知与后台运行四项真实系统权限状态并提供按需授权与系统设置入口。 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, ScrollView } from 'react-native'
import { useStore } from '@nanostores/react'
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Path } from 'react-native-svg'
import { useTheme } from 'styled-components/native'

import { requireLegalConsent } from '@/app/legal'
import type { RootStackParamList } from '@/app/navigation/types'
import { permissionService } from '@/app/permissions'
import type {
  PermissionRequestResult,
  PermissionSettingsSnapshot,
  PermissionValue,
} from '@/app/permissions'
import { permissionMessages } from '@/pages/user/permissionMessages'
import { ProfilePageShell } from '@/pages/user/profile/ProfilePageShell'
import { AppText } from '@/shared/components/AppText'
import type { FeedbackAction } from '@/shared/components/FeedbackDialog'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { ChevronRight } from '@/shared/graphics'

import {
  FlatGroup,
  FlatSection,
  FootnoteWrap,
  GroupTitleWrap,
  ItemCopy,
  ItemIconBadge,
  PageBody,
  PermissionItemButton,
  StatusBadge,
  type PermissionBadgeTone,
  type PermissionIconTone,
} from './styles'

type PermissionMessages = ReturnType<typeof permissionMessages.get>
type PermissionKey = 'camera' | 'sensor' | 'notification' | 'background'

interface BadgePresentation {
  label: string
  tone: PermissionBadgeTone
}

/** 渲染与 design-demo 同源的四项权限线性图标。 */
function PermissionIcon({ kind, color }: { kind: PermissionKey; color: string }) {
  return (
    <Svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
    >
      {kind === 'camera' && (
        <>
          <Path d="M4 8h3l1.5-2h7L17 8h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z" />
          <Circle cx={12} cy={14} r={3} />
        </>
      )}
      {kind === 'sensor' && <Path d="M2 12h3l2.5-6 4 12 3-8 2 2H22" />}
      {kind === 'notification' && (
        <Path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
      )}
      {kind === 'background' && (
        <>
          <Circle cx={12} cy={12} r={9} />
          <Path d="M12 7v5l3 2" />
        </>
      )}
    </Svg>
  )
}

/** 将通知明细中单个子状态转为清晰中文标签。 */
function formatNotificationDetailValue(
  value: PermissionValue | undefined,
  messages: PermissionMessages,
): string {
  if (value === 'granted') return messages.statusEnabled
  if (value === 'denied') return messages.statusOff
  if (value === 'not-required') return messages.statusNotRequired
  if (value === 'not-created') return messages.statusNotCreated
  return messages.statusUnknown
}

/** 综合摄像头真实快照与是否永久拒绝映射行状态徽章。 */
function resolveCameraBadge(
  snapshot: PermissionSettingsSnapshot | null,
  blocked: boolean,
  messages: PermissionMessages,
): BadgePresentation {
  if (snapshot == null) return { label: messages.statusUnknown, tone: 'neutral' }
  if (snapshot.camera === 'granted') return { label: messages.statusGranted, tone: 'granted' }
  if (snapshot.camera === 'denied') {
    return blocked
      ? { label: messages.statusBlocked, tone: 'denied' }
      : { label: messages.statusDenied, tone: 'neutral' }
  }
  return { label: messages.statusUnknown, tone: 'neutral' }
}

/** 映射传感器硬件能力（加速度计与陀螺仪）可用性徽章。 */
function resolveSensorBadge(
  snapshot: PermissionSettingsSnapshot | null,
  messages: PermissionMessages,
): BadgePresentation {
  if (snapshot == null) return { label: messages.statusUnknown, tone: 'neutral' }
  if (snapshot.sensor === 'granted') return { label: messages.statusAvailable, tone: 'granted' }
  if (snapshot.sensor === 'denied') return { label: messages.statusUnsupported, tone: 'denied' }
  return { label: messages.statusUnknown, tone: 'neutral' }
}

/** 综合运行时权限、应用总开关与已有被动渠道状态，不将未创建渠道误判为关闭。 */
function resolveNotificationBadge(
  snapshot: PermissionSettingsSnapshot | null,
  blocked: boolean,
  messages: PermissionMessages,
): BadgePresentation {
  if (snapshot == null) return { label: messages.statusUnknown, tone: 'neutral' }
  const { notificationRuntime, notificationApp, notificationChannel } = snapshot
  if (notificationRuntime === 'denied') {
    return blocked
      ? { label: messages.statusBlocked, tone: 'denied' }
      : { label: messages.statusDenied, tone: 'neutral' }
  }
  if (notificationApp === 'denied' || notificationChannel === 'denied') {
    return { label: messages.statusOff, tone: 'neutral' }
  }
  if (
    notificationRuntime === 'unknown'
    || notificationApp === 'unknown'
    || notificationChannel === 'unknown'
  ) {
    return { label: messages.statusUnknown, tone: 'neutral' }
  }
  return { label: messages.statusGranted, tone: 'granted' }
}

/** 映射 Android 忽略电池优化白名单真实状态徽章。 */
function resolveBackgroundBadge(
  snapshot: PermissionSettingsSnapshot | null,
  messages: PermissionMessages,
): BadgePresentation {
  if (snapshot == null) return { label: messages.statusUnknown, tone: 'neutral' }
  if (snapshot.batteryOptimization === 'granted') {
    return { label: messages.statusEnabled, tone: 'granted' }
  }
  if (snapshot.batteryOptimization === 'denied') {
    return { label: messages.statusOff, tone: 'neutral' }
  }
  if (snapshot.batteryOptimization === 'not-required') {
    return { label: messages.statusNotRequired, tone: 'granted' }
  }
  return { label: messages.statusUnknown, tone: 'neutral' }
}

/** 渲染去卡片化平铺「权限设置」页；聚焦与回前台自动刷新真实系统快照，不启动采集。 */
export function PermissionSettingsScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const isFocused = useIsFocused()
  const messages = useStore(permissionMessages)
  const { showModal, showToast } = useFeedback()
  const [snapshot, setSnapshot] = useState<PermissionSettingsSnapshot | null>(null)
  const [cameraBlocked, setCameraBlocked] = useState(false)
  const [notificationsBlocked, setNotificationsBlocked] = useState(false)
  const refreshSequence = useRef(0)
  const requestLock = useRef(false)

  /** 刷新单次真实系统快照；较早完成的读取不覆盖最新结果。 */
  const refresh = useCallback(async () => {
    const sequence = ++refreshSequence.current
    try {
      const next = await permissionService.getSnapshot()
      if (sequence === refreshSequence.current) {
        setSnapshot(next)
        if (next.camera === 'granted') setCameraBlocked(false)
        if (next.notificationRuntime === 'granted') setNotificationsBlocked(false)
      }
    } catch {
      if (sequence === refreshSequence.current) setSnapshot(null)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      void refresh()
      return undefined
    }, [refresh]),
  )

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && isFocused) void refresh()
    })
    return () => subscription.remove()
  }, [isFocused, refresh])

  /** 执行单项显式系统权限申请，并立即刷新真实系统状态。 */
  const runRequest = useCallback(
    async (
      kind: 'camera' | 'notifications',
      request: () => Promise<PermissionRequestResult>,
    ) => {
      if (requestLock.current) return
      requestLock.current = true
      try {
        const result = await request()
        if (kind === 'camera') setCameraBlocked(result === 'blocked')
        else setNotificationsBlocked(result === 'blocked')
        await refresh()
      } catch {
        showToast({ tone: 'error', message: messages.requestErrorToast, showLabel: false })
      } finally {
        requestLock.current = false
      }
    },
    [messages.requestErrorToast, refresh, showToast],
  )

  /** 显式拉起系统忽略电池优化授权，并在返回后立即刷新真实状态。 */
  const runBatteryOptimizationRequest = useCallback(async () => {
    if (requestLock.current) return
    requestLock.current = true
    try {
      await permissionService.requestBatteryOptimization()
      await refresh()
    } catch {
      showToast({ tone: 'error', message: messages.requestErrorToast, showLabel: false })
    } finally {
      requestLock.current = false
    }
  }, [messages.requestErrorToast, refresh, showToast])

  /** 打开当前应用的系统设置页，返回前台时自动重新核对真实快照。 */
  const openSettings = useCallback(async () => {
    try {
      await permissionService.openAppSettings()
    } catch {
      showToast({ tone: 'error', message: messages.requestErrorToast, showLabel: false })
    }
  }, [messages.requestErrorToast, showToast])

  const cameraBadge = resolveCameraBadge(snapshot, cameraBlocked, messages)
  const sensorBadge = resolveSensorBadge(snapshot, messages)
  const notificationBadge = resolveNotificationBadge(snapshot, notificationsBlocked, messages)
  const backgroundBadge = resolveBackgroundBadge(snapshot, messages)

  const items: Array<{
    key: PermissionKey
    label: string
    desc: string
    tone: PermissionIconTone
    iconColor: string
    badge: BadgePresentation
  }> = [
    {
      key: 'camera',
      label: messages.cameraLabel,
      desc: messages.cameraDesc,
      tone: 'teal',
      iconColor: theme.colors.brand.action,
      badge: cameraBadge,
    },
    {
      key: 'sensor',
      label: messages.sensorLabel,
      desc: messages.sensorDesc,
      tone: 'mint',
      iconColor: theme.colors.brand.action,
      badge: sensorBadge,
    },
    {
      key: 'notification',
      label: messages.notificationLabel,
      desc: messages.notificationDesc,
      tone: 'teal',
      iconColor: theme.colors.brand.action,
      badge: notificationBadge,
    },
    {
      key: 'background',
      label: messages.backgroundLabel,
      desc: messages.backgroundDesc,
      tone: 'neutral',
      iconColor: theme.colors.text.secondary,
      badge: backgroundBadge,
    },
  ]

  /** 打开单项权限详情弹窗，展示真实系统明细与按需授权或系统设置入口。 */
  function openPermissionDetail(key: PermissionKey): void {
    const apiLevel = snapshot?.apiLevel ?? null

    if (key === 'camera') {
      const lines = [
        messages.detailCurrentStatus({ status: cameraBadge.label }),
        '',
        messages.cameraDetailHint,
      ]
      if (cameraBlocked) lines.push(messages.permanentDenialHint)
      const canRequest = snapshot?.camera === 'denied' && !cameraBlocked
      const actions: FeedbackAction[] = canRequest
        ? [
            {
              label: messages.requestNow,
              primary: true,
              onPress: () => {
                requireLegalConsent(() => {
                  void runRequest('camera', permissionService.requestCamera)
                })
              },
            },
            {
              label: messages.openSystemSettings,
              primary: false,
              onPress: openSettings,
            },
          ]
        : [
            {
              label: messages.openSystemSettings,
              primary: true,
              onPress: openSettings,
            },
            { label: messages.close, primary: false },
          ]
      showModal({
        title: messages.detailTitle({ name: messages.cameraLabel }),
        message: lines.join('\n'),
        closeLabel: messages.close,
        actions,
      })
      return
    }

    if (key === 'sensor') {
      showModal({
        title: messages.detailTitle({ name: messages.sensorLabel }),
        message: [
          messages.detailCurrentStatus({ status: sensorBadge.label }),
          '',
          messages.sensorDetailHint,
        ].join('\n'),
        closeLabel: messages.close,
        actions: [{ label: messages.close, primary: true }],
      })
      return
    }

    if (key === 'notification') {
      const runtimeText = snapshot?.notificationRuntime === 'granted'
        ? messages.statusGranted
        : snapshot?.notificationRuntime === 'denied'
          ? (notificationsBlocked ? messages.statusBlocked : messages.statusDenied)
          : formatNotificationDetailValue(snapshot?.notificationRuntime, messages)
      const lines = [
        messages.detailCurrentStatus({ status: notificationBadge.label }),
        '',
        messages.notificationDetailHint,
        messages.notificationRuntimeRow({ status: runtimeText }),
        messages.notificationAppRow({
          status: formatNotificationDetailValue(snapshot?.notificationApp, messages),
        }),
        messages.notificationChannelRow({
          status: formatNotificationDetailValue(snapshot?.notificationChannel, messages),
        }),
      ]
      if (notificationsBlocked) lines.push(messages.permanentDenialHint)
      const canRequestRuntime = apiLevel != null
        && apiLevel >= 33
        && snapshot?.notificationRuntime === 'denied'
        && !notificationsBlocked
      const actions: FeedbackAction[] = canRequestRuntime
        ? [
            {
              label: messages.requestNow,
              primary: true,
              onPress: () => {
                requireLegalConsent(() => {
                  void runRequest('notifications', permissionService.requestNotifications)
                })
              },
            },
            {
              label: messages.openSystemSettings,
              primary: false,
              onPress: openSettings,
            },
          ]
        : [
            {
              label: messages.openSystemSettings,
              primary: true,
              onPress: openSettings,
            },
            { label: messages.close, primary: false },
          ]
      showModal({
        title: messages.detailTitle({ name: messages.notificationLabel }),
        message: lines.join('\n'),
        closeLabel: messages.close,
        actions,
      })
      return
    }

    const canRequestBatteryOptimization = apiLevel != null
      && apiLevel >= 23
      && snapshot?.batteryOptimization === 'denied'
    const backgroundActions: FeedbackAction[] = canRequestBatteryOptimization
      ? [
          {
            label: messages.enableNow,
            primary: true,
            onPress: () => {
              requireLegalConsent(() => {
                void runBatteryOptimizationRequest()
              })
            },
          },
          {
            label: messages.openSystemSettings,
            primary: false,
            onPress: openSettings,
          },
        ]
      : [
          {
            label: messages.openSystemSettings,
            primary: true,
            onPress: openSettings,
          },
          { label: messages.close, primary: false },
        ]
    showModal({
      title: messages.detailTitle({ name: messages.backgroundLabel }),
      message: [
        messages.detailCurrentStatus({ status: backgroundBadge.label }),
        '',
        messages.backgroundDetailHint,
      ].join('\n'),
      closeLabel: messages.close,
      actions: backgroundActions,
    })
  }

  /** 将状态徽章语义映射到对应前景色。 */
  function badgeTextColor(tone: PermissionBadgeTone): string {
    if (tone === 'granted') return theme.colors.feedback.success
    if (tone === 'denied') return theme.colors.feedback.error
    return theme.colors.text.secondary
  }

  return (
    <ProfilePageShell
      title={messages.title}
      backLabel={messages.backToUser}
      onBack={() => navigation.goBack()}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 16) }}
        showsVerticalScrollIndicator={false}
      >
        <PageBody>
          <FlatGroup>
            <GroupTitleWrap>
              <AppText variant="label" tone="secondary" style={{ fontWeight: '600' }}>
                {messages.groupTitle}
              </AppText>
            </GroupTitleWrap>
            <FlatSection>
              {items.map((item, index) => (
                <PermissionItemButton
                  key={item.key}
                  $bordered={index > 0}
                  onPress={() => openPermissionDetail(item.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.label}，${item.badge.label}`}
                >
                  <ItemIconBadge $tone={item.tone}>
                    <PermissionIcon kind={item.key} color={item.iconColor} />
                  </ItemIconBadge>
                  <ItemCopy>
                    <AppText style={{ fontSize: 15, lineHeight: 22, fontWeight: '500' }}>
                      {item.label}
                    </AppText>
                    <AppText variant="caption" tone="muted" style={{ lineHeight: 17 }}>
                      {item.desc}
                    </AppText>
                  </ItemCopy>
                  <StatusBadge $tone={item.badge.tone}>
                    <AppText
                      variant="caption"
                      style={{ fontWeight: '500', color: badgeTextColor(item.badge.tone) }}
                    >
                      {item.badge.label}
                    </AppText>
                  </StatusBadge>
                  <ChevronRight size={18} color={theme.colors.text.muted} />
                </PermissionItemButton>
              ))}
            </FlatSection>
          </FlatGroup>
          <FootnoteWrap>
            <AppText variant="caption" tone="muted">
              {messages.footnote}
            </AppText>
          </FootnoteWrap>
        </PageBody>
      </ScrollView>
    </ProfilePageShell>
  )
}
