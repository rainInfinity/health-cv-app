/** 展示品牌信息、真实版本号、手动检查更新、官方邮箱复制及用户协议／隐私政策入口。 */

import { useCallback, useRef, useSyncExternalStore } from 'react'
import { ScrollView } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { useStore } from '@nanostores/react'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { useTheme } from 'styled-components/native'

import appConfig from '../../../../app.json'
import type { RootStackParamList } from '@/app/navigation/types'
import type { AppUpdateState } from '@/app/updates/coordinator'
import { updateCoordinator } from '@/app/updates/runtime'
import { aboutMessages, OFFICIAL_EMAIL } from '@/pages/user/aboutMessages'
import { ProfilePageShell } from '@/pages/user/profile/ProfilePageShell'
import { AppText } from '@/shared/components/AppText'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { ChevronRight, XinmuLogo } from '@/shared/graphics'

import {
  AboutFooter,
  AboutHero,
  ActionRow,
  CopyIconWrap,
  FlatGroup,
  FlatSection,
  GroupTitleWrap,
  ItemIconBadge,
  PageBody,
  StaticRow,
  UpdateDot,
  UpdatePill,
  VersionPill,
} from './styles'

const CLIENT_VERSION =
  typeof appConfig?.expo?.version === 'string' && appConfig.expo.version.trim().length > 0
    ? appConfig.expo.version.trim()
    : '1.0.3'

const noopSubscribe = () => () => {}
const emptyUpdateSnapshot = (): AppUpdateState | null => null

type AboutIconKind = 'tag' | 'refresh' | 'mail' | 'copy' | 'doc' | 'shield'

/** 渲染与 design-demo 一致的关于页线性图标。 */
function AboutRowIcon({
  kind,
  color,
  size = 18,
}: {
  kind: AboutIconKind
  color: string
  size?: number
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
    >
      {kind === 'tag' && (
        <>
          <Path d="M12 3H5a2 2 0 0 0-2 2v7l8.6 8.6a2 2 0 0 0 2.8 0l5.2-5.2a2 2 0 0 0 0-2.8Z" />
          <Circle cx={8} cy={8} r={1.2} fill={color} stroke="none" />
        </>
      )}
      {kind === 'refresh' && (
        <>
          <Path d="M20 11a8 8 0 1 0-2.3 5.7" />
          <Path d="M20 4v7h-7" />
        </>
      )}
      {kind === 'mail' && (
        <>
          <Rect x={3} y={5} width={18} height={14} rx={2.5} />
          <Path d="m4 7 8 6 8-6" />
        </>
      )}
      {kind === 'copy' && (
        <>
          <Rect x={9} y={9} width={11} height={11} rx={2} />
          <Path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </>
      )}
      {kind === 'doc' && (
        <>
          <Path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
          <Path d="M14 3v6h6M8 13h8M8 17h5" />
        </>
      )}
      {kind === 'shield' && (
        <>
          <Path d="M12 3 4 7v5c0 5 8 9 8 9s8-4 8-9V7Z" />
          <Path d="m9 12 2 2 4-4" />
        </>
      )}
    </Svg>
  )
}

/** 渲染去卡片化平铺「关于」页；仅在存在真实可用更新时显示新版本提示徽章。 */
export function AboutScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const messages = useStore(aboutMessages)
  const { showToast, replaceToast, dismissToast } = useFeedback()
  const checkingLock = useRef(false)
  const updateState = useSyncExternalStore(
    updateCoordinator ? updateCoordinator.subscribe : noopSubscribe,
    updateCoordinator ? updateCoordinator.getSnapshot : emptyUpdateSnapshot,
  )
  const hasAvailableUpdate = updateState?.update != null

  /** 执行显式手动检查更新；发现更新时关闭加载提示以释放 UpdateDialog 呈现。 */
  const handleCheckUpdate = useCallback(async () => {
    if (checkingLock.current) return
    if (updateCoordinator == null) {
      showToast({
        tone: 'information',
        message: messages.updateUnavailableToast,
        showLabel: false,
      })
      return
    }
    if (updateCoordinator.getSnapshot().update != null) {
      await updateCoordinator.manualCheck()
      return
    }

    checkingLock.current = true
    const toastId = showToast({
      tone: 'loading',
      message: messages.checkingUpdateToast,
      showLabel: false,
    })
    try {
      const result = await updateCoordinator.manualCheck()
      if (result === 'available' || result === 'downloading' || result === 'ready') {
        dismissToast(toastId)
        return
      }
      if (result === 'up-to-date') {
        replaceToast(toastId, {
          tone: 'success',
          message: messages.updateUpToDateToast,
          showLabel: false,
        })
        return
      }
      if (result === 'unavailable') {
        replaceToast(toastId, {
          tone: 'information',
          message: messages.updateUnavailableToast,
          showLabel: false,
        })
        return
      }
      replaceToast(toastId, {
        tone: 'error',
        message: messages.updateCheckFailedToast,
        showLabel: false,
      })
    } catch {
      replaceToast(toastId, {
        tone: 'error',
        message: messages.updateCheckFailedToast,
        showLabel: false,
      })
    } finally {
      checkingLock.current = false
    }
  }, [
    dismissToast,
    messages.checkingUpdateToast,
    messages.updateCheckFailedToast,
    messages.updateUnavailableToast,
    messages.updateUpToDateToast,
    replaceToast,
    showToast,
  ])

  /** 将官方联系邮箱写入系统剪贴板并弹出结果 Toast。 */
  const handleCopyEmail = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(OFFICIAL_EMAIL)
      showToast({
        tone: 'success',
        message: messages.copyEmailSuccessToast,
        showLabel: false,
      })
    } catch {
      showToast({
        tone: 'error',
        message: messages.copyEmailErrorToast,
        showLabel: false,
      })
    }
  }, [messages.copyEmailErrorToast, messages.copyEmailSuccessToast, showToast])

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
          <AboutHero>
            <XinmuLogo size={68} />
            <AppText
              style={{
                marginTop: 10,
                marginBottom: 6,
                fontSize: 22,
                lineHeight: 30,
                fontWeight: '600',
              }}
            >
              {messages.brandName}
            </AppText>
            <VersionPill>
              <AppText
                variant="caption"
                style={{ color: theme.colors.brand.action, fontWeight: '500' }}
              >
                {messages.versionPill({ version: CLIENT_VERSION })}
              </AppText>
            </VersionPill>
            <AppText
              variant="label"
              tone="secondary"
              style={{ marginTop: 8, fontSize: 13, lineHeight: 20, fontWeight: '400' }}
            >
              {messages.slogan}
            </AppText>
          </AboutHero>

          <FlatGroup>
            <GroupTitleWrap>
              <AppText variant="label" tone="secondary" style={{ fontWeight: '600' }}>
                {messages.appGroupTitle}
              </AppText>
            </GroupTitleWrap>
            <FlatSection>
              <StaticRow>
                <ItemIconBadge $tone="teal">
                  <AboutRowIcon kind="tag" color={theme.colors.brand.action} />
                </ItemIconBadge>
                <AppText style={{ flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '500' }}>
                  {messages.currentVersionLabel}
                </AppText>
                <AppText variant="label" tone="secondary" style={{ fontWeight: '400' }}>
                  {messages.currentVersionValue({ version: CLIENT_VERSION })}
                </AppText>
              </StaticRow>

              <ActionRow
                $bordered
                onPress={() => void handleCheckUpdate()}
                accessibilityRole="button"
                accessibilityLabel={messages.checkUpdateLabel}
              >
                <ItemIconBadge $tone="mint">
                  <AboutRowIcon kind="refresh" color={theme.colors.brand.action} />
                </ItemIconBadge>
                <AppText style={{ flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '500' }}>
                  {messages.checkUpdateLabel}
                </AppText>
                {hasAvailableUpdate ? (
                  <UpdatePill>
                    <UpdateDot />
                    <AppText
                      variant="caption"
                      style={{ color: theme.colors.brand.action, fontWeight: '500' }}
                    >
                      {messages.newVersionBadge}
                    </AppText>
                  </UpdatePill>
                ) : null}
                <ChevronRight size={18} color={theme.colors.text.muted} />
              </ActionRow>

              <ActionRow
                $bordered
                onPress={() => void handleCopyEmail()}
                accessibilityRole="button"
                accessibilityLabel={messages.copyEmailA11y({ email: OFFICIAL_EMAIL })}
              >
                <ItemIconBadge $tone="blue">
                  <AboutRowIcon kind="mail" color={theme.colors.accent.blue} />
                </ItemIconBadge>
                <AppText style={{ flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '500' }}>
                  {messages.officialEmailLabel}
                </AppText>
                <AppText
                  variant="caption"
                  tone="secondary"
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  style={{ fontSize: 13, lineHeight: 20, maxWidth: 180 }}
                >
                  {OFFICIAL_EMAIL}
                </AppText>
                <CopyIconWrap accessible={false}>
                  <AboutRowIcon kind="copy" color={theme.colors.brand.action} size={16} />
                </CopyIconWrap>
              </ActionRow>
            </FlatSection>
          </FlatGroup>

          <FlatGroup>
            <GroupTitleWrap>
              <AppText variant="label" tone="secondary" style={{ fontWeight: '600' }}>
                {messages.legalGroupTitle}
              </AppText>
            </GroupTitleWrap>
            <FlatSection>
              <ActionRow
                onPress={() => navigation.navigate('AboutTerms')}
                accessibilityRole="button"
                accessibilityLabel={messages.termsTitle}
              >
                <ItemIconBadge $tone="teal">
                  <AboutRowIcon kind="doc" color={theme.colors.brand.action} />
                </ItemIconBadge>
                <AppText style={{ flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '500' }}>
                  {messages.termsTitle}
                </AppText>
                <ChevronRight size={18} color={theme.colors.text.muted} />
              </ActionRow>

              <ActionRow
                $bordered
                onPress={() => navigation.navigate('AboutPrivacy')}
                accessibilityRole="button"
                accessibilityLabel={messages.privacyTitle}
              >
                <ItemIconBadge $tone="neutral">
                  <AboutRowIcon kind="shield" color={theme.colors.text.secondary} />
                </ItemIconBadge>
                <AppText style={{ flex: 1, fontSize: 15, lineHeight: 22, fontWeight: '500' }}>
                  {messages.privacyTitle}
                </AppText>
                <ChevronRight size={18} color={theme.colors.text.muted} />
              </ActionRow>
            </FlatSection>
          </FlatGroup>

          <AboutFooter>
            <AppText variant="caption" tone="muted" style={{ textAlign: 'center' }}>
              {messages.officialTeam}
            </AppText>
            <AppText variant="caption" tone="muted" style={{ textAlign: 'center' }}>
              {messages.footerDisclaimer}
            </AppText>
            <AppText
              variant="caption"
              style={{ marginTop: 4, color: 'rgba(102, 102, 102, 0.8)', textAlign: 'center' }}
            >
              {messages.footerCopyright}
            </AppText>
          </AboutFooter>
        </PageBody>
      </ScrollView>
    </ProfilePageShell>
  )
}
