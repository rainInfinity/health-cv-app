/** 展示单一认证状态、76 dp 头像与称呼、重组双分组菜单及账户操作。 */

import { useRef, useState } from 'react'
import { useStore } from '@nanostores/react'
import { ChevronRight, FileText, Globe, Info, MessageSquareText, ShieldCheck, UserRound } from '@/shared/graphics'
import { Pressable, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useTheme } from 'styled-components/native'

import appConfig from '../../../../app.json'
import { useAuthState } from '@/app/auth/useAuthState'
import { requireLegalConsent } from '@/app/legal'
import { useAppServices } from '@/app/providers/AppProviders'
import type { RootStackParamList } from '@/app/navigation/types'
import { authMessages } from '@/pages/user/authMessages'
import { classifySignOutResult } from '@/pages/user/signOutFeedback'
import { userMessages } from '@/pages/user/userMessages'
import { useUserAvatar } from '@/pages/user/profile/useUserAvatar'
import { UserAvatar } from '@/pages/user/UserAvatar'
import { feedbackMessages } from '@/app/i18n/feedbackMessages'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { ActionButton } from '@/shared/components/ActionButton'
import { AppCard } from '@/shared/components/AppCard'
import { AppText } from '@/shared/components/AppText'
import { PageContainer } from '@/shared/components/PageContainer'
import { WheelPicker } from '@/shared/components/WheelPicker'

import {
  AccountCopy,
  AccountIdentity,
  AccountPanel,
  AccountAction,
  MenuGroups,
  MenuRow,
  PrivacyFootnote,
  RetryButton,
} from './styles'

const APP_VERSION_LABEL = `v${appConfig?.expo?.version ?? '1.0.3'}`

/** 渲染账号四态、76 dp 头像与称呼、双分组菜单及退出／登录主操作。 */
export function UserScreen() {
  const theme = useTheme()
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const services = useAppServices()
  const authState = useAuthState()
  const messages = useStore(userMessages)
  const authCopy = useStore(authMessages)
  const sharedCopy = useStore(feedbackMessages)
  const { showModal, showToast, replaceToast } = useFeedback()
  const { me, profile, avatarUri } = useUserAvatar()
  const [signingOut, setSigningOut] = useState(false)
  const [languagePickerVisible, setLanguagePickerVisible] = useState(false)
  const signOutLock = useRef(false)
  const isAuthenticated = authState.status === 'authenticated'
  const isRestoring = authState.status === 'restoring'
  const displayName = isAuthenticated
    ? (profile?.name?.trim() || me?.username || authState.username)
    : messages.guestName
  const statusMessage = isAuthenticated ? messages.authenticatedStatus : messages.guestStatus

  /** 退出本地会话并按实际远端撤销结果给出提示。 */
  async function signOut(): Promise<void> {
    if (services == null || signOutLock.current) return
    signOutLock.current = true
    setSigningOut(true)
    const toastId = showToast({
      tone: 'loading',
      message: authCopy.logoutProgressToast,
      dismissOnBack: false,
    })
    try {
      const result = await services.auth.signOut()
      const messageKey = classifySignOutResult(result)
      replaceToast(toastId, {
        tone: messageKey === 'logoutSuccess' ? 'success' : 'error',
        message: authCopy[messageKey],
        dismissOnBack: false,
      })
    } catch {
      replaceToast(toastId, {
        tone: 'error',
        message: authCopy.signOutError,
        dismissOnBack: false,
      })
    } finally {
      signOutLock.current = false
      setSigningOut(false)
    }
  }

  /** 显示确认弹窗；取消和系统返回均不调用退出命令。 */
  function confirmSignOut(): void {
    showModal({
      title: messages.signOutTitle,
      message: messages.signOutMessage,
      closeLabel: sharedCopy.dismiss,
      actions: [
        { label: messages.cancel, primary: false },
        { label: messages.confirmSignOut, primary: true, onPress: signOut },
      ],
    })
  }

  /** 按页面归属分流入口；个人资料、意见反馈与登录跳转遵循协议与认证门控，语言设置弹出页内滚轮，关于进入独立子页。 */
  function openMenu(key: string): void {
    if (key === 'personalProfile') {
      if (isAuthenticated) {
        navigation.navigate('Profile')
      } else {
        requireLegalConsent(() => navigation.navigate('Login'))
      }
      return
    }
    if (key === 'myRecords') {
      navigation.navigate('HistoryRecords', { source: 'account' })
      return
    }
    if (key === 'privacy') {
      navigation.navigate('PermissionSettings')
      return
    }
    if (key === 'language') {
      setLanguagePickerVisible(true)
      return
    }
    if (key === 'helpFeedback') {
      requireLegalConsent(() => navigation.navigate(isAuthenticated ? 'Feedback' : 'Login'))
      return
    }
    if (key === 'about') {
      navigation.navigate('About')
    }
  }

  const menuGroups = [
    [
      { key: 'personalProfile', label: messages.personalProfile, icon: UserRound },
      { key: 'myRecords', label: messages.myRecords, icon: FileText },
      { key: 'privacy', label: messages.privacy, icon: ShieldCheck },
    ],
    [
      { key: 'language', label: messages.language, value: messages.languageValue, icon: Globe },
      { key: 'helpFeedback', label: messages.helpFeedback, icon: MessageSquareText },
      { key: 'about', label: messages.about, value: APP_VERSION_LABEL, icon: Info },
    ],
  ]

  return (
    <PageContainer
      edges={['top', 'left', 'right']}
      backgroundVariant="account"
      contentContainerStyle={{ gap: theme.spacing.md, paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.xl }}
    >
      <AppText variant="title">{messages.title}</AppText>
      <AccountPanel>
        <Pressable
          disabled={signingOut}
          onPress={() => {
            if (isAuthenticated) navigation.navigate('Profile')
            else requireLegalConsent(() => navigation.navigate('Login'))
          }}
          accessibilityRole="button"
          accessibilityLabel={isAuthenticated ? messages.personalProfile : messages.login}
          accessibilityHint={isAuthenticated ? undefined : authCopy.switchToRegister}
          accessibilityState={{ disabled: signingOut }}
        >
          <AccountIdentity>
            <UserAvatar uri={avatarUri} size={76} hero loading={isRestoring} />
            <AccountCopy>
              <AppText variant="title" numberOfLines={1}>
                {displayName}
              </AppText>
              <AppText
                variant="label"
                tone="secondary"
                style={{ fontWeight: theme.typography.weight.regular }}
              >
                {statusMessage}
              </AppText>
            </AccountCopy>
            <ChevronRight size={theme.icon.compact} color={theme.colors.text.secondary} />
          </AccountIdentity>
        </Pressable>
        {!isAuthenticated && services != null && authState.status === 'unavailable' && (
          <RetryButton
            onPress={() => void services.auth.restore()}
            accessibilityRole="button"
            accessibilityLabel={messages.retryRestore}
          >
            <AppText variant="label" tone="secondary">{messages.retryRestore}</AppText>
            <ChevronRight size={theme.icon.compact} color={theme.colors.text.secondary} />
          </RetryButton>
        )}
      </AccountPanel>

      <MenuGroups>
        {menuGroups.map((group) => (
          <AppCard
            key={group[0].key}
            contentGap={0}
            contentPadding={{ horizontal: theme.spacing.lg, vertical: theme.spacing.xxs }}
          >
            {group.map((item, index) => {
              const Icon = item.icon
              return (
                <MenuRow
                  key={item.key}
                  onPress={() => openMenu(item.key)}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  style={index === group.length - 1 ? { borderBottomWidth: 0 } : undefined}
                >
                  <Icon size={theme.icon.compact} color={theme.colors.text.secondary} />
                  <View style={{ flex: 1 }}>
                    <AppText>{item.label}</AppText>
                  </View>
                  {'value' in item && <AppText variant="caption" tone="secondary">{item.value}</AppText>}
                  <ChevronRight size={theme.icon.compact} color={theme.colors.text.secondary} />
                </MenuRow>
              )
            })}
          </AppCard>
        ))}
      </MenuGroups>
      <PrivacyFootnote>
        <ShieldCheck size={theme.icon.compact} color={theme.colors.accent.blue} />
        <AppText variant="caption" tone="secondary">{messages.dataPrivacy}</AppText>
      </PrivacyFootnote>
      <AccountAction>
        {signingOut ? (
          <ActionButton
            danger
            label={authCopy.logoutProgressButton}
            loading
            disabled
            onPress={confirmSignOut}
          />
        ) : isAuthenticated ? (
          <ActionButton danger label={messages.signOut} onPress={confirmSignOut} />
        ) : (
          <ActionButton
            label={messages.login}
            onPress={() => requireLegalConsent(() => navigation.navigate('Login'))}
          />
        )}
      </AccountAction>
      <WheelPicker
        visible={languagePickerVisible}
        title={messages.languagePickerTitle}
        columns={[
          {
            key: 'language',
            label: messages.languageColumnLabel,
            value: 'zh-CN',
            options: [{ value: 'zh-CN', label: messages.languageValue }],
          },
        ]}
        onCancel={() => setLanguagePickerVisible(false)}
        onConfirm={() => setLanguagePickerVisible(false)}
      />
    </PageContainer>
  )
}
