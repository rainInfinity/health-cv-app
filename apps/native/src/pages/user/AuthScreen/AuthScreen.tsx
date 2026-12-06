/** 展示认证表单本地校验、协议勾选与快捷确认，并通过全局反馈呈现请求过程与结果。 */

import { useEffect, useId, useRef, useState } from 'react'
import { useStore } from '@nanostores/react'
import { ArrowLeft, ArrowRight, Eye, EyeOff, ShieldCheck, XinmuLogo } from '@/shared/graphics'
import { Text, View } from 'react-native'
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useTheme } from 'styled-components/native'

import { feedbackMessages } from '@/app/i18n/feedbackMessages'
import { hasAgreedLegalConsent, recordLegalConsent } from '@/app/legal'
import { useAppServices } from '@/app/providers/AppProviders'
import type { RootStackParamList } from '@/app/navigation/types'
import { authMessages } from '@/pages/user/authMessages'
import { classifyAuthFormError } from '@/pages/user/authFormErrors'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { ActionButton } from '@/shared/components/ActionButton'
import { AppCard } from '@/shared/components/AppCard'
import { AppInput } from '@/shared/components/AppInput'
import { AppText } from '@/shared/components/AppText'
import { PageContainer } from '@/shared/components/PageContainer'

import {
  AuthAgreementCheckbox,
  AuthAgreementLink,
  AuthAgreementRow,
  AuthAgreementText,
  AuthAlternate,
  AuthAlternateAction,
  AuthBrand,
  AuthBrandCopy,
  AuthFields,
  AuthPasswordField,
  AuthFootnote,
  AuthSubmit,
  AuthSwitch,
  AuthToolbar,
  BackButton,
  LegalConfirmCopy,
  PasswordToggle,
} from './styles'

/** 描述共享表单当前采用的认证命令。 */
export interface AuthScreenProps {
  /** 登录会建立会话；注册只创建账号并返回登录页。 */
  mode: 'login' | 'register'
  /** 可选的回填用户名，不包含密码或令牌。 */
  initialUsername?: string
}

/** 渲染登录或注册表单，包含默认未勾选的圆形协议复选框与未勾选快捷确认弹窗。 */
export function AuthScreen({ mode, initialUsername = '' }: AuthScreenProps) {
  const theme = useTheme()
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const services = useAppServices()
  const messages = useStore(authMessages)
  const sharedMessages = useStore(feedbackMessages)
  const { showModal, dismissModal, showToast, replaceToast } = useFeedback()
  const checkboxGradientId = useId()
  const isRegister = mode === 'register'
  const [username, setUsername] = useState(initialUsername)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [confirmationVisible, setConfirmationVisible] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [usernameError, setUsernameError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [confirmationError, setConfirmationError] = useState<string | null>(null)
  const submitLock = useRef(false)
  const mountedRef = useRef(true)
  const focusGeneration = useRef(0)
  const agreedRef = useRef(false)
  const reopenLegalConfirmRef = useRef(false)
  const reopenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const openLegalConfirmRef = useRef<() => void>(() => {})
  agreedRef.current = agreed

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (reopenTimerRef.current != null) {
        clearTimeout(reopenTimerRef.current)
        reopenTimerRef.current = null
      }
    }
  }, [])

  useEffect(
    () => navigation.addListener('blur', () => {
      focusGeneration.current += 1
    }),
    [navigation],
  )

  useEffect(
    () => navigation.addListener('focus', () => {
      if (!reopenLegalConfirmRef.current) return
      reopenLegalConfirmRef.current = false
      if (agreedRef.current || submitLock.current) return
      if (reopenTimerRef.current != null) clearTimeout(reopenTimerRef.current)
      // 延后到路由切换监听清理完毕后重新打开快捷确认弹窗，避免被切页 dismissModal 立即关闭。
      reopenTimerRef.current = setTimeout(() => {
        reopenTimerRef.current = null
        if (!mountedRef.current || !navigation.isFocused() || agreedRef.current || submitLock.current) return
        openLegalConfirmRef.current()
      }, 0)
    }),
    [navigation],
  )

  useEffect(() => {
    if (mode !== 'login' || initialUsername == null) return
    setUsername(initialUsername)
    setPassword('')
    setPasswordVisible(false)
    setUsernameError(null)
    setPasswordError(null)
  }, [initialUsername, mode])

  /** 切换表单协议勾选态，提交加载期间忽略操作。 */
  function toggleAgreed(): void {
    if (submitting) return
    setAgreed((current) => {
      const next = !current
      agreedRef.current = next
      return next
    })
  }

  /** 从协议行跳转至独立阅读页，原生栈保留当前表单输入与勾选态。 */
  function openLegalDocument(route: 'AboutTerms' | 'AboutPrivacy'): void {
    if (submitting) return
    navigation.navigate(route)
  }

  /** 从快捷确认弹窗跳入独立阅读页，并标记返回认证页时自动重开快捷确认弹窗。 */
  function openLegalDocumentFromConfirm(route: 'AboutTerms' | 'AboutPrivacy'): void {
    reopenLegalConfirmRef.current = true
    dismissModal()
    navigation.navigate(route)
  }

  /** 检查仅由界面负责的必填、长度和确认密码约束。 */
  function validate(): boolean {
    setUsernameError(null)
    setPasswordError(null)
    setConfirmationError(null)
    let valid = true
    if (username.trim().length === 0) {
      setUsernameError(messages.usernameRequired)
      valid = false
    } else if (username.length > 150) {
      setUsernameError(messages.usernameTooLong)
      valid = false
    }
    if (password.length === 0) {
      setPasswordError(messages.passwordRequired)
      valid = false
    }
    if (isRegister && confirmation !== password) {
      setConfirmationError(messages.passwordMismatch)
      valid = false
    }
    return valid
  }

  /** 弹出未勾选协议时的居中快捷确认弹窗，支持阅读协议往返恢复。 */
  function openLegalConfirmModal(): void {
    showModal({
      title: messages.legalConfirmTitle,
      closeLabel: sharedMessages.dismiss,
      content: (
        <LegalConfirmCopy>
          {messages.legalConfirmPrefix}
          <AuthAgreementLink
            onPress={() => openLegalDocumentFromConfirm('AboutTerms')}
            accessibilityRole="link"
          >
            {messages.termsLink}
          </AuthAgreementLink>
          {messages.agreementConnector}
          <AuthAgreementLink
            onPress={() => openLegalDocumentFromConfirm('AboutPrivacy')}
            accessibilityRole="link"
          >
            {messages.privacyLink}
          </AuthAgreementLink>
          {isRegister ? messages.legalConfirmRegisterSuffix : messages.legalConfirmLoginSuffix}
        </LegalConfirmCopy>
      ),
      actions: [
        {
          label: isRegister ? messages.legalConfirmRegisterAction : messages.legalConfirmLoginAction,
          primary: true,
          onPress: () => {
            agreedRef.current = true
            setAgreed(true)
            recordLegalConsent()
            void submit(true)
          },
        },
        {
          label: messages.legalConfirmCancel,
          primary: false,
        },
      ],
    })
  }
  openLegalConfirmRef.current = openLegalConfirmModal

  /** 提交凭据；基础字段校验通过但未勾选协议时先弹出快捷确认弹窗。 */
  async function submit(agreementConfirmed = false): Promise<void> {
    if (submitLock.current || services == null || !validate()) return
    if (!agreementConfirmed && !agreedRef.current) {
      openLegalConfirmModal()
      return
    }
    if (!hasAgreedLegalConsent()) {
      recordLegalConsent()
    }
    submitLock.current = true
    setSubmitting(true)
    const operationFocusGeneration = focusGeneration.current
    const operationToastId = showToast({
      tone: 'loading',
      message: isRegister ? messages.registerProgressToast : messages.loginProgressToast,
      dismissOnBack: false,
    })
    try {
      if (isRegister) {
        const account = await services.auth.register({ username, password })
        replaceToast(operationToastId, {
          tone: 'success',
          message: messages.registerSuccess,
          dismissOnBack: false,
        })
        if (
          mountedRef.current
          && focusGeneration.current === operationFocusGeneration
          && navigation.isFocused()
        ) {
          navigation.popTo('Login', { username: account.username })
        }
        return
      }
      await services.auth.signIn({ username, password })
      replaceToast(operationToastId, {
        tone: 'success',
        message: messages.loginSuccess,
        dismissOnBack: false,
      })
      if (
        mountedRef.current
        && focusGeneration.current === operationFocusGeneration
        && navigation.isFocused()
      ) {
        navigation.goBack()
      }
    } catch (error) {
      const messageKey = classifyAuthFormError(error, isRegister ? 'register' : 'login')
      replaceToast(operationToastId, {
        tone: 'error',
        message: messages[messageKey],
        dismissOnBack: false,
      })
    } finally {
      submitLock.current = false
      if (mountedRef.current) setSubmitting(false)
    }
  }

  /** 在登录与注册模式间切换并保留用户名，不保留密码。 */
  function switchMode(): void {
    if (isRegister) {
      navigation.popTo('Login', { username })
      return
    }
    navigation.navigate('Register', { username })
  }

  /** 以同一品牌控件显示密码显隐状态。 */
  function renderPasswordToggle(field: string, visible: boolean, toggle: () => void) {
    const label = visible ? messages.hidePassword({ field }) : messages.showPassword({ field })
    const Icon = visible ? EyeOff : Eye
    return (
      <PasswordToggle onPress={toggle} accessibilityRole="button" accessibilityLabel={label}>
        <Icon size={theme.icon.compact} color={theme.colors.brand.action} />
      </PasswordToggle>
    )
  }

  return (
    <PageContainer
      edges={['top', 'left', 'right', 'bottom']}
      backgroundVariant="auth"
      contentContainerStyle={{ gap: 0, paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.lg }}
    >
      <AuthToolbar>
        <BackButton
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel={messages.back}
        >
          <ArrowLeft size={theme.icon.default} color={theme.colors.text.primary} />
        </BackButton>
        <AuthSwitch
          onPress={switchMode}
          accessibilityRole="button"
          accessibilityLabel={isRegister ? messages.switchToLogin : messages.switchToRegister}
        >
          <AppText variant="label" style={{ color: theme.colors.brand.action }}>
            {isRegister ? messages.switchToLogin : messages.switchToRegister}
          </AppText>
        </AuthSwitch>
      </AuthToolbar>
      <AuthBrand>
        <XinmuLogo size={64} />
        <AuthBrandCopy>
          <AppText variant="title">{messages.brand}</AppText>
          <AppText variant="caption" tone="secondary">{messages.slogan}</AppText>
        </AuthBrandCopy>
      </AuthBrand>
      <AppCard
        contentPadding={{
          horizontal: theme.spacing.xl,
          vertical: isRegister ? theme.spacing.lg : theme.spacing.xl,
        }}
      >
        <AuthFields $register={isRegister}>
          <AppInput
            label={messages.username}
            placeholder={messages.usernamePlaceholder}
            value={username}
            onChangeText={(value) => {
              setUsername(value)
              setUsernameError(null)
            }}
            error={usernameError}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            maxLength={151}
            editable={!submitting}
            returnKeyType="next"
          />
          <AuthPasswordField $register={isRegister}>
            <View>
              <AppInput
                label={messages.password}
                placeholder={messages.passwordPlaceholder}
                value={password}
                onChangeText={(value) => {
                  setPassword(value)
                  setPasswordError(null)
                }}
                error={passwordError}
                secureTextEntry={!passwordVisible}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                textContentType={isRegister ? 'newPassword' : 'password'}
                editable={!submitting}
                returnKeyType={isRegister ? 'next' : 'done'}
                onSubmitEditing={() => isRegister ? undefined : void submit()}
                style={{ paddingRight: theme.spacing.xxxxl }}
              />
              {renderPasswordToggle(messages.password, passwordVisible, () => setPasswordVisible((value) => !value))}
            </View>
            {isRegister && (
              <AppText variant="caption" tone="secondary">{messages.registerPasswordHint}</AppText>
            )}
          </AuthPasswordField>
          {isRegister && (
            <AppInput
              label={messages.confirmPassword}
              placeholder={messages.confirmPasswordPlaceholder}
              value={confirmation}
              onChangeText={(value) => {
                setConfirmation(value)
                setConfirmationError(null)
              }}
              error={confirmationError}
              secureTextEntry={!confirmationVisible}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              editable={!submitting}
              returnKeyType="done"
              onSubmitEditing={() => void submit()}
              style={{ paddingRight: theme.spacing.xxxxl }}
            />
          )}
          <AuthAgreementRow $register={isRegister}>
            <AuthAgreementCheckbox
              disabled={submitting}
              onPress={toggleAgreed}
              accessibilityRole="checkbox"
              accessibilityLabel={messages.agreementCheckLabel}
              accessibilityState={{ checked: agreed, disabled: submitting }}
            >
              <Svg width={18} height={18} viewBox="0 0 18 18" accessible={false}>
                {agreed ? (
                  <>
                    <Defs>
                      <LinearGradient id={checkboxGradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                        {theme.gradients.button.colors.map((color, index) => (
                          <Stop
                            key={index}
                            offset={theme.gradients.button.locations[index]}
                            stopColor={color}
                          />
                        ))}
                      </LinearGradient>
                    </Defs>
                    <Circle cx={9} cy={9} r={9} fill={`url(#${checkboxGradientId})`} />
                    <Path
                      d="M5.2 9.3L7.8 11.9L12.8 6.5"
                      fill="none"
                      stroke={theme.colors.surface.default}
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                ) : (
                  <Circle
                    cx={9}
                    cy={9}
                    r={8.25}
                    fill={theme.colors.surface.default}
                    stroke={theme.colors.text.muted}
                    strokeOpacity={0.55}
                    strokeWidth={1.5}
                  />
                )}
              </Svg>
            </AuthAgreementCheckbox>
            <AuthAgreementText>
              <Text onPress={toggleAgreed}>{messages.agreementPrefix}</Text>
              <AuthAgreementLink
                onPress={() => openLegalDocument('AboutTerms')}
                accessibilityRole="link"
              >
                {messages.termsLink}
              </AuthAgreementLink>
              {messages.agreementConnector}
              <AuthAgreementLink
                onPress={() => openLegalDocument('AboutPrivacy')}
                accessibilityRole="link"
              >
                {messages.privacyLink}
              </AuthAgreementLink>
            </AuthAgreementText>
          </AuthAgreementRow>
          <AuthSubmit $register={isRegister}>
            <ActionButton
              label={submitting
                ? isRegister ? messages.registeringButton : messages.loggingInButton
                : isRegister ? messages.submitRegister : messages.submitLogin}
              loading={submitting}
              disabled={services == null || submitting}
              icon={(
                <ArrowRight
                  size={theme.icon.compact}
                  color={services == null || submitting
                    ? theme.roles.button.disabled.foreground
                    : theme.colors.surface.default}
                />
              )}
              iconPosition="trailing"
              onPress={() => void submit()}
            />
            {isRegister && (
              <AppText variant="caption" tone="secondary" style={{ textAlign: 'center' }}>
                {messages.registerSuccessNote}
              </AppText>
            )}
          </AuthSubmit>
        </AuthFields>
      </AppCard>
      <AuthAlternate $register={isRegister}>
        <AppText variant="label" tone="secondary" style={{ fontWeight: '400' }}>
          {isRegister ? messages.alternateHasAccount : messages.alternateNoAccount}
        </AppText>
        <AuthAlternateAction
          onPress={switchMode}
          accessibilityRole="button"
          accessibilityLabel={isRegister ? messages.switchToLogin : messages.switchToRegister}
        >
          <AppText variant="label" style={{ color: theme.colors.brand.action }}>
            {isRegister ? messages.loginTitle : messages.switchToRegister}
          </AppText>
        </AuthAlternateAction>
      </AuthAlternate>
      <AuthFootnote $register={isRegister}>
        <ShieldCheck size={theme.spacing.md} color={theme.colors.brand.action} />
        <AppText variant="caption" tone="secondary">{messages.privacyNote}</AppText>
      </AuthFootnote>
    </PageContainer>
  )
}
