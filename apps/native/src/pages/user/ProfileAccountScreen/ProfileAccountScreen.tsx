/** 编辑账号资料页：顶部私有头像即时更新（7 预设＋相册 1:1 裁切），下方账号与密码表单互斥展开独立提交。 */

import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, Keyboard, KeyboardAvoidingView, Platform, ScrollView } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import * as ImagePicker from 'expo-image-picker'
import { FileSystem } from 'react-native-file-access'
import { useMutation } from '@tanstack/react-query'
import { useStore } from '@nanostores/react'
import { useNavigation } from '@react-navigation/native'
import type { StackNavigationProp } from '@react-navigation/stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from 'styled-components/native'
import type { Req, Rsp } from '@health-cv-app/cloud-client'

import { useAuthState } from '@/app/auth/useAuthState'
import type { RootStackParamList } from '@/app/navigation/types'
import { useAppServices } from '@/app/providers/AppProviders'
import { ActionButton } from '@/shared/components/ActionButton'
import { AppInput } from '@/shared/components/AppInput'
import { AppText } from '@/shared/components/AppText'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { Eye, EyeOff } from '@/shared/graphics'
import { UI_MOTION, useReducedMotion } from '@/shared/motion'

import { profileMessages } from '../profileMessages'
import {
  type AvatarPresetItem,
  ProfileFieldIcon,
  resolvePresetAvatarFile,
} from '../profile/profileIcons'
import { ProfilePageShell } from '../profile/ProfilePageShell'
import { useUserAvatar } from '../profile/useUserAvatar'
import { UserAvatar } from '../UserAvatar'
import {
  classifyAccountSecurityError,
  isAvatarInvalidInputError,
  isAvatarSizeAllowed,
  validateChangePasswordForm,
  validateChangeUsernameForm,
} from './accountSecurityValidation'
import { AvatarPickerSheet } from './AvatarPickerSheet'
import {
  AccountEditBody,
  AvatarHeroSection,
  AvatarLinkButton,
  AvatarTrigger,
  CameraBadge,
  FlatGroup,
  FlatGroupTitleWrap,
  FlatSection,
  PanelForm,
  PasswordToggleButton,
  PasswordWrap,
  SecurityBlock,
  SecurityCopy,
  SecurityRow,
  SubmitWrap,
  ToggleButton,
  ToggleChevronWrap,
} from './styles'

/** 折叠开关按钮中的紧凑向下箭头图标。 */
function ToggleChevronIcon({ color }: { /** 图标描边颜色。 */ color: string }) {
  return (
    <Svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
    >
      <Path d="m6 9 6 6 6-6" />
    </Svg>
  )
}

type ActiveSecurityPanel = 'account' | 'password' | null

/** 解析选定图片的实际文件字节数，优先使用 picker 回传值，缺席时回退本地 stat。 */
async function resolvePickedFileSize(asset: ImagePicker.ImagePickerAsset): Promise<number | null> {
  if (typeof asset.fileSize === 'number' && Number.isFinite(asset.fileSize) && asset.fileSize > 0) {
    return asset.fileSize
  }
  try {
    const localPath = asset.uri.startsWith('file://') ? asset.uri.slice(7) : asset.uri
    const stat = await FileSystem.stat(localPath)
    if (typeof stat.size === 'number' && Number.isFinite(stat.size) && stat.size > 0) {
      return stat.size
    }
  } catch {
    // 无法读取本地体积时交由服务端最终校验。
  }
  return null
}

/** 渲染编辑账号资料页，无页底统一提交按钮。 */
export function ProfileAccountScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>()
  const services = useAppServices()
  const authState = useAuthState()
  const messages = useStore(profileMessages)
  const { showToast, replaceToast } = useFeedback()
  const { me, avatarUri } = useUserAvatar()

  const isAuthenticated = authState.status === 'authenticated'
  const currentAccount = isAuthenticated ? (me?.username ?? authState.username) : ''

  const [avatarSheetVisible, setAvatarSheetVisible] = useState(false)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const avatarLockRef = useRef(false)

  const [activePanel, setActivePanel] = useState<ActiveSecurityPanel>(null)
  const reducedMotion = useReducedMotion()
  const accountChevron = useRef(new Animated.Value(0)).current
  const passwordChevron = useRef(new Animated.Value(0)).current
  const panelOpacity = useRef(new Animated.Value(1)).current
  const panelTranslateY = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const accountTarget = activePanel === 'account' ? 1 : 0
    const passwordTarget = activePanel === 'password' ? 1 : 0
    if (reducedMotion) {
      accountChevron.setValue(accountTarget)
      passwordChevron.setValue(passwordTarget)
      panelOpacity.setValue(1)
      panelTranslateY.setValue(0)
      return
    }
    const animations: Animated.CompositeAnimation[] = [
      Animated.timing(accountChevron, {
        toValue: accountTarget,
        duration: UI_MOTION.chevronRotateMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(passwordChevron, {
        toValue: passwordTarget,
        duration: UI_MOTION.chevronRotateMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]
    if (activePanel != null) {
      panelOpacity.setValue(0)
      panelTranslateY.setValue(-6)
      animations.push(
        Animated.timing(panelOpacity, {
          toValue: 1,
          duration: UI_MOTION.contentFadeMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(panelTranslateY, {
          toValue: 0,
          duration: UI_MOTION.contentFadeMs,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      )
    }
    const anim = Animated.parallel(animations)
    anim.start()
    return () => anim.stop()
  }, [activePanel, reducedMotion, accountChevron, passwordChevron, panelOpacity, panelTranslateY])

  const accountChevronRotate = accountChevron.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  })
  const passwordChevronRotate = passwordChevron.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  })

  // 修改账号表单状态
  const [currentUsernameInput, setCurrentUsernameInput] = useState('')
  const [usernamePasswordInput, setUsernamePasswordInput] = useState('')
  const [newUsernameInput, setNewUsernameInput] = useState('')
  const [usernamePasswordVisible, setUsernamePasswordVisible] = useState(false)
  const [usernameError, setUsernameError] = useState<string | null>(null)
  const [submittingUsername, setSubmittingUsername] = useState(false)

  // 修改密码表单状态
  const [currentPasswordInput, setCurrentPasswordInput] = useState('')
  const [newPasswordInput, setNewPasswordInput] = useState('')
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('')
  const [currentPasswordVisible, setCurrentPasswordVisible] = useState(false)
  const [newPasswordVisible, setNewPasswordVisible] = useState(false)
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [submittingPassword, setSubmittingPassword] = useState(false)

  const submitLockRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const uploadAvatarMutation = useMutation<
    Rsp.Users.AvatarUploadResponse,
    unknown,
    { file: Req.Users.AvatarFileReference }
  >(
    services != null
      ? services.queries.uploadAvatar()
      : {
          mutationFn: async () => {
            throw new Error('服务未就绪')
          },
          retry: false,
        },
  )

  const deleteAvatarMutation = useMutation<null, unknown, void>(
    services != null
      ? {
          ...services.queries.deleteAvatar(),
          mutationFn: () => services.queries.deleteAvatar().mutationFn(),
        }
      : {
          mutationFn: async () => {
            throw new Error('服务未就绪')
          },
          retry: false,
        },
  )

  const changeUsernameMutation = useMutation<
    Rsp.Users.UserAccount,
    unknown,
    { payload: Req.Users.ChangeUsernameRequest }
  >(
    services != null
      ? services.queries.changeUsername()
      : {
          mutationFn: async () => {
            throw new Error('服务未就绪')
          },
          retry: false,
        },
  )

  const changePasswordMutation = useMutation<
    null,
    unknown,
    { payload: Req.Users.ChangePasswordRequest }
  >(
    services != null
      ? services.queries.changePassword()
      : {
          mutationFn: async () => {
            throw new Error('服务未就绪')
          },
          retry: false,
        },
  )

  /** 重置修改账号表单的输入、显隐和错误。 */
  function resetUsernameForm(): void {
    setCurrentUsernameInput('')
    setUsernamePasswordInput('')
    setNewUsernameInput('')
    setUsernamePasswordVisible(false)
    setUsernameError(null)
  }

  /** 重置修改密码表单的输入、显隐和错误。 */
  function resetPasswordForm(): void {
    setCurrentPasswordInput('')
    setNewPasswordInput('')
    setConfirmPasswordInput('')
    setCurrentPasswordVisible(false)
    setNewPasswordVisible(false)
    setConfirmPasswordVisible(false)
    setPasswordError(null)
  }

  /** 严格互斥展开账号或密码表单，收起时立即清空原表单输入与错误态。 */
  function togglePanel(panel: 'account' | 'password'): void {
    if (submittingUsername || submittingPassword) return
    Keyboard.dismiss()
    const next = activePanel === panel ? null : panel
    if (next !== 'account') resetUsernameForm()
    if (next !== 'password') resetPasswordForm()
    setActivePanel(next)
  }

  /** 执行头像上传或删除默认操作，并在完成后同步全局三页缓存。 */
  async function handleConfirmPreset(preset: AvatarPresetItem): Promise<void> {
    setAvatarSheetVisible(false)
    if (services == null || avatarLockRef.current) return
    avatarLockRef.current = true
    setAvatarBusy(true)
    const toastId = showToast({
      tone: 'loading',
      message: messages.avatarUpdatingToast,
      dismissOnBack: false,
    })
    try {
      if (preset.id === 'default') {
        await deleteAvatarMutation.mutateAsync()
        replaceToast(toastId, {
          tone: 'success',
          message: messages.avatarRestoredToast,
        })
      } else {
        const file = await resolvePresetAvatarFile(preset)
        await uploadAvatarMutation.mutateAsync({ file })
        replaceToast(toastId, {
          tone: 'success',
          message: messages.avatarUpdatedToast,
        })
      }
    } catch (error) {
      replaceToast(toastId, {
        tone: 'error',
        message: isAvatarInvalidInputError(error)
          ? messages.avatarInvalidError
          : messages.avatarUpdateFailed,
      })
    } finally {
      avatarLockRef.current = false
      if (mountedRef.current) setAvatarBusy(false)
    }
  }

  /** 打开系统相册 1:1 裁切选图，校验 ≤ 5 MiB 后调用 PUT 上传。 */
  async function handlePickCustomAvatar(): Promise<void> {
    setAvatarSheetVisible(false)
    if (services == null || avatarLockRef.current) return

    let picked: ImagePicker.ImagePickerResult
    try {
      picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.9,
      })
    } catch {
      showToast({ tone: 'error', message: messages.avatarPermissionDenied })
      return
    }

    if (picked.canceled || !picked.assets?.[0]) {
      return
    }

    const asset = picked.assets[0]
    const sizeBytes = await resolvePickedFileSize(asset)
    if (!isAvatarSizeAllowed(sizeBytes)) {
      showToast({ tone: 'error', message: messages.avatarTooLargeError })
      return
    }

    avatarLockRef.current = true
    setAvatarBusy(true)
    const toastId = showToast({
      tone: 'loading',
      message: messages.avatarUpdatingToast,
      dismissOnBack: false,
    })
    try {
      const mimeType = asset.mimeType && asset.mimeType.startsWith('image/') ? asset.mimeType : 'image/jpeg'
      const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg'
      const fileName = asset.fileName?.trim() || `avatar.${extension}`
      await uploadAvatarMutation.mutateAsync({
        file: {
          uri: asset.uri,
          name: fileName,
          type: mimeType,
        },
      })
      replaceToast(toastId, {
        tone: 'success',
        message: messages.avatarUpdatedToast,
      })
    } catch (error) {
      replaceToast(toastId, {
        tone: 'error',
        message: isAvatarInvalidInputError(error)
          ? messages.avatarInvalidError
          : messages.avatarUpdateFailed,
      })
    } finally {
      avatarLockRef.current = false
      if (mountedRef.current) setAvatarBusy(false)
    }
  }

  /** 凭据变更导致全端撤销后，立即清理本地会话并重置导航进入登录页。 */
  async function finishRevokedSession(nextUsername?: string): Promise<void> {
    if (services == null) return
    try {
      await services.auth.clearRevokedSession()
    } catch {
      // 原生与查询缓存已尽可能撤销，仍继续引导重新登录。
    }
    navigation.reset({
      index: 1,
      routes: [
        { name: 'ProductTabs', params: { screen: 'User' } },
        nextUsername ? { name: 'Login', params: { username: nextUsername } } : { name: 'Login' },
      ],
    })
  }

  /** 提交修改账号；成功后若用户名实际变化则清理会话并跳登录页预填新账号。 */
  async function handleSubmitUsername(): Promise<void> {
    if (submitLockRef.current || services == null || !isAuthenticated) return
    Keyboard.dismiss()
    const validationKey = validateChangeUsernameForm({
      currentUsername: currentUsernameInput,
      expectedUsername: currentAccount,
      currentPassword: usernamePasswordInput,
      newUsername: newUsernameInput,
    })
    if (validationKey) {
      setUsernameError(messages[validationKey])
      return
    }

    setUsernameError(null)
    submitLockRef.current = true
    setSubmittingUsername(true)
    const toastId = showToast({
      tone: 'loading',
      message: messages.usernameSubmitProgress,
      dismissOnBack: false,
    })
    try {
      const updated = await changeUsernameMutation.mutateAsync({
        payload: {
          currentPassword: usernamePasswordInput,
          username: newUsernameInput.trim(),
        },
      })
      if (updated.username !== currentAccount) {
        replaceToast(toastId, {
          tone: 'success',
          message: messages.usernameChangedToast,
        })
        await finishRevokedSession(updated.username)
        return
      }
      replaceToast(toastId, {
        tone: 'success',
        message: messages.usernameChangedToast,
      })
      if (mountedRef.current) {
        resetUsernameForm()
        setActivePanel(null)
      }
    } catch (error) {
      const errorKey = classifyAccountSecurityError(error)
      if (mountedRef.current) {
        setUsernameError(messages[errorKey])
      }
      replaceToast(toastId, {
        tone: 'error',
        message: messages[errorKey],
      })
    } finally {
      submitLockRef.current = false
      if (mountedRef.current) setSubmittingUsername(false)
    }
  }

  /** 提交修改登录密码；成功后清理本地会话并跳登录页（不自动回填密码）。 */
  async function handleSubmitPassword(): Promise<void> {
    if (submitLockRef.current || services == null || !isAuthenticated) return
    Keyboard.dismiss()
    const validationKey = validateChangePasswordForm({
      currentPassword: currentPasswordInput,
      newPassword: newPasswordInput,
      confirmPassword: confirmPasswordInput,
    })
    if (validationKey) {
      setPasswordError(messages[validationKey])
      return
    }

    setPasswordError(null)
    submitLockRef.current = true
    setSubmittingPassword(true)
    const toastId = showToast({
      tone: 'loading',
      message: messages.passwordSubmitProgress,
      dismissOnBack: false,
    })
    try {
      await changePasswordMutation.mutateAsync({
        payload: {
          currentPassword: currentPasswordInput,
          newPassword: newPasswordInput,
        },
      })
      replaceToast(toastId, {
        tone: 'success',
        message: messages.passwordChangedToast,
      })
      await finishRevokedSession()
    } catch (error) {
      const errorKey = classifyAccountSecurityError(error)
      if (mountedRef.current) {
        setPasswordError(messages[errorKey])
      }
      replaceToast(toastId, {
        tone: 'error',
        message: messages[errorKey],
      })
    } finally {
      submitLockRef.current = false
      if (mountedRef.current) setSubmittingPassword(false)
    }
  }

  return (
    <ProfilePageShell
      title={messages.accountTitle}
      backLabel={messages.backToProfile}
      onBack={() => navigation.goBack()}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 16) }}
          showsVerticalScrollIndicator={false}
        >
          <AccountEditBody>
            <AvatarHeroSection>
              <AvatarTrigger
                disabled={avatarBusy}
                onPress={() => setAvatarSheetVisible(true)}
                accessibilityRole="button"
                accessibilityLabel={messages.changeAvatar}
              >
                <UserAvatar uri={avatarUri} size={104} hero loading={avatarBusy} />
                <CameraBadge accessible={false}>
                  <ProfileFieldIcon name="camera" size={15} color={theme.colors.surface.default} />
                </CameraBadge>
              </AvatarTrigger>
              <AvatarLinkButton
                disabled={avatarBusy}
                onPress={() => setAvatarSheetVisible(true)}
                accessibilityRole="button"
              >
                <AppText variant="label" style={{ color: theme.colors.brand.action, fontWeight: '500' }}>
                  {messages.changeAvatar}
                </AppText>
              </AvatarLinkButton>
            </AvatarHeroSection>

            <FlatGroup>
              <FlatGroupTitleWrap>
                <AppText variant="label" tone="secondary" style={{ fontWeight: '600' }}>
                  {messages.accountSecuritySection}
                </AppText>
              </FlatGroupTitleWrap>
              <FlatSection>
                <SecurityBlock>
                  <SecurityRow>
                    <SecurityCopy>
                      <AppText style={{ fontWeight: '500' }}>{messages.accountLabel}</AppText>
                      <AppText variant="caption" tone="secondary" numberOfLines={1}>
                        {messages.currentAccountHint({ username: currentAccount })}
                      </AppText>
                    </SecurityCopy>
                    <ToggleButton
                      $open={activePanel === 'account'}
                      onPress={() => togglePanel('account')}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: activePanel === 'account' }}
                    >
                      <AppText
                        variant="caption"
                        style={{
                          fontWeight: '500',
                          color:
                            activePanel === 'account'
                              ? theme.colors.text.secondary
                              : theme.colors.brand.action,
                        }}
                      >
                        {activePanel === 'account'
                          ? messages.cancelEditAction
                          : messages.changeUsernameAction}
                      </AppText>
                      <ToggleChevronWrap style={{ transform: [{ rotate: accountChevronRotate }] }} accessible={false}>
                        <ToggleChevronIcon
                          color={activePanel === 'account' ? theme.colors.text.secondary : theme.colors.brand.action}
                        />
                      </ToggleChevronWrap>
                    </ToggleButton>
                  </SecurityRow>

                  {activePanel === 'account' ? (
                    <PanelForm style={{ opacity: panelOpacity, transform: [{ translateY: panelTranslateY }] }}>
                      <AppText variant="caption" tone="secondary" style={{ lineHeight: 18 }}>
                        {messages.usernamePanelTip}
                      </AppText>

                      <AppInput
                        label={messages.currentUsernameLabel}
                        value={currentUsernameInput}
                        onChangeText={(text) => {
                          setCurrentUsernameInput(text)
                          if (usernameError) setUsernameError(null)
                        }}
                        placeholder={messages.currentUsernamePlaceholder}
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={150}
                        editable={!submittingUsername}
                      />

                      <PasswordWrap>
                        <AppInput
                          label={messages.currentPasswordLabel}
                          value={usernamePasswordInput}
                          onChangeText={(text) => {
                            setUsernamePasswordInput(text)
                            if (usernameError) setUsernameError(null)
                          }}
                          placeholder={messages.currentPasswordPlaceholder}
                          secureTextEntry={!usernamePasswordVisible}
                          autoCapitalize="none"
                          autoCorrect={false}
                          editable={!submittingUsername}
                          style={{ paddingRight: 48 }}
                        />
                        <PasswordToggleButton
                          onPress={() => setUsernamePasswordVisible((value) => !value)}
                          accessibilityRole="button"
                          accessibilityLabel={messages.currentPasswordLabel}
                        >
                          {usernamePasswordVisible ? (
                            <EyeOff size={20} color={theme.colors.text.secondary} />
                          ) : (
                            <Eye size={20} color={theme.colors.text.secondary} />
                          )}
                        </PasswordToggleButton>
                      </PasswordWrap>

                      <AppInput
                        label={messages.newUsernameLabel}
                        value={newUsernameInput}
                        onChangeText={(text) => {
                          setNewUsernameInput(text)
                          if (usernameError) setUsernameError(null)
                        }}
                        placeholder={messages.newUsernamePlaceholder}
                        autoCapitalize="none"
                        autoCorrect={false}
                        maxLength={150}
                        editable={!submittingUsername}
                      />

                      {usernameError ? (
                        <AppText
                          variant="caption"
                          accessibilityRole="alert"
                          style={{ color: theme.colors.feedback.error }}
                        >
                          {usernameError}
                        </AppText>
                      ) : null}

                      <SubmitWrap>
                        <ActionButton
                          label={messages.confirmChangeUsername}
                          loading={submittingUsername}
                          disabled={submittingUsername}
                          onPress={() => void handleSubmitUsername()}
                        />
                      </SubmitWrap>
                    </PanelForm>
                  ) : null}
                </SecurityBlock>

                <SecurityBlock $bordered>
                  <SecurityRow>
                    <SecurityCopy>
                      <AppText style={{ fontWeight: '500' }}>{messages.loginPasswordLabel}</AppText>
                      <AppText variant="caption" tone="secondary">
                        {messages.loginPasswordHint}
                      </AppText>
                    </SecurityCopy>
                    <ToggleButton
                      $open={activePanel === 'password'}
                      onPress={() => togglePanel('password')}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: activePanel === 'password' }}
                    >
                      <AppText
                        variant="caption"
                        style={{
                          fontWeight: '500',
                          color:
                            activePanel === 'password'
                              ? theme.colors.text.secondary
                              : theme.colors.brand.action,
                        }}
                      >
                        {activePanel === 'password'
                          ? messages.cancelEditAction
                          : messages.changePasswordAction}
                      </AppText>
                      <ToggleChevronWrap style={{ transform: [{ rotate: passwordChevronRotate }] }} accessible={false}>
                        <ToggleChevronIcon
                          color={activePanel === 'password' ? theme.colors.text.secondary : theme.colors.brand.action}
                        />
                      </ToggleChevronWrap>
                    </ToggleButton>
                  </SecurityRow>

                  {activePanel === 'password' ? (
                    <PanelForm style={{ opacity: panelOpacity, transform: [{ translateY: panelTranslateY }] }}>
                      <AppText variant="caption" tone="secondary" style={{ lineHeight: 18 }}>
                        {messages.passwordPanelTip}
                      </AppText>

                      <PasswordWrap>
                        <AppInput
                          label={messages.currentPasswordLabel}
                          value={currentPasswordInput}
                          onChangeText={(text) => {
                            setCurrentPasswordInput(text)
                            if (passwordError) setPasswordError(null)
                          }}
                          placeholder={messages.currentPasswordPlaceholder}
                          secureTextEntry={!currentPasswordVisible}
                          autoCapitalize="none"
                          autoCorrect={false}
                          editable={!submittingPassword}
                          style={{ paddingRight: 48 }}
                        />
                        <PasswordToggleButton
                          onPress={() => setCurrentPasswordVisible((value) => !value)}
                          accessibilityRole="button"
                          accessibilityLabel={messages.currentPasswordLabel}
                        >
                          {currentPasswordVisible ? (
                            <EyeOff size={20} color={theme.colors.text.secondary} />
                          ) : (
                            <Eye size={20} color={theme.colors.text.secondary} />
                          )}
                        </PasswordToggleButton>
                      </PasswordWrap>

                      <PasswordWrap>
                        <AppInput
                          label={messages.newPasswordLabel}
                          value={newPasswordInput}
                          onChangeText={(text) => {
                            setNewPasswordInput(text)
                            if (passwordError) setPasswordError(null)
                          }}
                          placeholder={messages.newPasswordPlaceholder}
                          secureTextEntry={!newPasswordVisible}
                          autoCapitalize="none"
                          autoCorrect={false}
                          editable={!submittingPassword}
                          style={{ paddingRight: 48 }}
                        />
                        <PasswordToggleButton
                          onPress={() => setNewPasswordVisible((value) => !value)}
                          accessibilityRole="button"
                          accessibilityLabel={messages.newPasswordLabel}
                        >
                          {newPasswordVisible ? (
                            <EyeOff size={20} color={theme.colors.text.secondary} />
                          ) : (
                            <Eye size={20} color={theme.colors.text.secondary} />
                          )}
                        </PasswordToggleButton>
                      </PasswordWrap>

                      <PasswordWrap>
                        <AppInput
                          label={messages.confirmPasswordLabel}
                          value={confirmPasswordInput}
                          onChangeText={(text) => {
                            setConfirmPasswordInput(text)
                            if (passwordError) setPasswordError(null)
                          }}
                          placeholder={messages.confirmPasswordPlaceholder}
                          secureTextEntry={!confirmPasswordVisible}
                          autoCapitalize="none"
                          autoCorrect={false}
                          editable={!submittingPassword}
                          style={{ paddingRight: 48 }}
                        />
                        <PasswordToggleButton
                          onPress={() => setConfirmPasswordVisible((value) => !value)}
                          accessibilityRole="button"
                          accessibilityLabel={messages.confirmPasswordLabel}
                        >
                          {confirmPasswordVisible ? (
                            <EyeOff size={20} color={theme.colors.text.secondary} />
                          ) : (
                            <Eye size={20} color={theme.colors.text.secondary} />
                          )}
                        </PasswordToggleButton>
                      </PasswordWrap>

                      {passwordError ? (
                        <AppText
                          variant="caption"
                          accessibilityRole="alert"
                          style={{ color: theme.colors.feedback.error }}
                        >
                          {passwordError}
                        </AppText>
                      ) : null}

                      <SubmitWrap>
                        <ActionButton
                          label={messages.confirmChangePassword}
                          loading={submittingPassword}
                          disabled={submittingPassword}
                          onPress={() => void handleSubmitPassword()}
                        />
                      </SubmitWrap>
                    </PanelForm>
                  ) : null}
                </SecurityBlock>
              </FlatSection>
            </FlatGroup>
          </AccountEditBody>
        </ScrollView>
      </KeyboardAvoidingView>

      <AvatarPickerSheet
        visible={avatarSheetVisible}
        title={messages.chooseAvatarTitle}
        cancelLabel={messages.cancel}
        confirmLabel={messages.confirm}
        customLabel={messages.customAvatar}
        hasCurrentAvatar={Boolean(avatarUri)}
        onCancel={() => setAvatarSheetVisible(false)}
        onConfirmPreset={(preset) => void handleConfirmPreset(preset)}
        onPickCustom={() => void handlePickCustomAvatar()}
      />
    </ProfilePageShell>
  )
}
