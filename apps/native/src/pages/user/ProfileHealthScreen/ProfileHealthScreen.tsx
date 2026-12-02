/** 编辑健康资料页：专用性别单选卡、单日历、双列滚轮、三态凹槽分段病史、必填进度校验与续接。 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, type TextInput } from 'react-native'
import { useMutation } from '@tanstack/react-query'
import { useStore } from '@nanostores/react'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from 'styled-components/native'
import type { Req, Rsp } from '@health-cv-app/cloud-client'

import { resolveMeasurementEntry } from '@/app/measurement/entry'
import type { ProfileHealthFlow, RootStackParamList } from '@/app/navigation/types'
import { measurementGuideSkipped } from '@/app/preferences'
import {
  evaluateHealthProfileCompleteness,
  type HealthProfileCompleteness,
  type RequiredHealthFieldKey,
} from '@/app/profile/healthProfileCompleteness'
import { schedulePassiveEnableResume } from '@/app/profile/passiveResume'
import { useAppServices } from '@/app/providers/AppProviders'
import { updateActivities } from '@/app/updates/activity'
import { ActionButton } from '@/shared/components/ActionButton'
import { AppText } from '@/shared/components/AppText'
import { BirthDateModal } from '@/shared/components/BirthDateModal'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { InsetTrack } from '@/shared/components/InsetTrack'
import { WheelPicker, type WheelPickerOption } from '@/shared/components/WheelPicker'
import { ChevronRight } from '@/shared/graphics'

import {
  formatMissingHealthFields,
  profileMessages,
  type ProfileMessagesSnapshot,
} from '../profileMessages'
import { GenderSymbolIcon, ProfileFieldIcon, type ProfileFieldIconName } from '../profile/profileIcons'
import { ProfilePageShell } from '../profile/ProfilePageShell'
import { useUserAvatar } from '../profile/useUserAvatar'
import {
  createProfileHealthDraft,
  createProfilePatch,
  hasProfilePatchChanges,
  type HistoryAnswer,
  MAX_MEDICAL_HISTORY_LENGTH,
  MAX_PROFILE_NAME_LENGTH,
  type ProfileHealthDraft,
  splitDecimalForWheel,
} from './profilePatch'
import {
  AccuracyTipBar,
  CompletenessTag,
  FieldLabelRow,
  FlatGroup,
  FlatGroupTitleWrap,
  FlatSection,
  GenderCardButton,
  GenderChoicesRow,
  GenderField,
  GenderHeader,
  HealthEditBody,
  HistoryRow,
  InlineClearButton,
  NameInputRow,
  NameTextInput,
  NoteBox,
  NoteField,
  NoteHead,
  NoteTextInput,
  NoteTools,
  PickerRow,
  RequiredMark,
  SaveFooter,
  TriSegmentButton,
  TriSegmentContainer,
  TriSegmentTrackOverlay,
  ValidationErrorText,
} from './styles'

function buildIntegerOptions(min: number, max: number): WheelPickerOption[] {
  return Array.from({ length: max - min + 1 }, (_, index) => {
    const value = String(min + index)
    return { value, label: value }
  })
}

const HEIGHT_INT_OPTIONS = buildIntegerOptions(100, 230)
const WEIGHT_INT_OPTIONS = buildIntegerOptions(25, 200)
const DECIMAL_OPTIONS: WheelPickerOption[] = Array.from({ length: 10 }, (_, index) => ({
  value: String(index),
  label: `.${index}`,
}))

function formatMeasureText(value: string | null, unit: 'cm' | 'kg', emptyLabel: string): string {
  if (!value || value.trim() === '') return emptyLabel
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return emptyLabel
  return `${parsed.toFixed(1)} ${unit}`
}

/** 顶部填写提示条的展示语义。 */
interface EditTipDisplay {
  /** 提示条配色语义。 */
  tone: 'default' | 'warning' | 'ready'
  /** 左侧线性图标名称。 */
  iconName: ProfileFieldIconName
  /** 实时提示文案。 */
  text: string
}

/** 根据入口流程与当前草稿完善度计算顶部提示条内容与配色。 */
function resolveEditTip(
  completeness: HealthProfileCompleteness,
  flow: ProfileHealthFlow | undefined,
  messages: ProfileMessagesSnapshot,
): EditTipDisplay {
  const missing = formatMissingHealthFields(completeness.missingKeys, messages)
  if (flow?.mode === 'gate') {
    const action =
      flow.target.kind === 'passive'
        ? messages.editGateActionPassive
        : messages.editGateActionMeasurement
    if (completeness.isComplete) {
      return {
        tone: 'ready',
        iconName: 'check',
        text: messages.editTipGateReady({ action }),
      }
    }
    return {
      tone: 'warning',
      iconName: 'alert',
      text: messages.editTipGateMissing({
        action,
        completed: completeness.completedCount,
        total: completeness.totalCount,
        missing,
      }),
    }
  }
  if (flow?.mode === 'guide') {
    if (completeness.isComplete) {
      return {
        tone: 'ready',
        iconName: 'check',
        text: messages.editTipGuideReady,
      }
    }
    return {
      tone: 'default',
      iconName: 'info',
      text: messages.editTipGuideMissing({
        completed: completeness.completedCount,
        total: completeness.totalCount,
        missing,
      }),
    }
  }
  if (!completeness.isComplete) {
    return {
      tone: 'default',
      iconName: 'info',
      text: messages.editTipProfileMissing({
        missing,
        completed: completeness.completedCount,
        total: completeness.totalCount,
      }),
    }
  }
  return {
    tone: 'default',
    iconName: 'info',
    text: messages.accuracyTip,
  }
}

/** 根据入口意图返回页底提交按钮文案。 */
function resolveSubmitLabel(
  flow: ProfileHealthFlow | undefined,
  messages: ProfileMessagesSnapshot,
): string {
  if (flow?.mode === 'gate') {
    return flow.target.kind === 'passive'
      ? messages.saveHealthGatePassive
      : messages.saveHealthGateMeasurement
  }
  if (flow?.mode === 'guide') {
    return messages.saveHealthGuide
  }
  return messages.saveHealth
}

/** 渲染三态病史凹槽分段胶囊（无 / 有 / 不清楚）。 */
function TriStateHistorySegment({
  label,
  value,
  labels,
  onChange,
}: {
  label: string
  value: HistoryAnswer
  labels: { no: string; yes: string; unknown: string }
  onChange: (next: HistoryAnswer) => void
}) {
  const theme = useTheme()
  const items: { answer: HistoryAnswer; text: string; width: number }[] = [
    { answer: 'false', text: labels.no, width: 44 },
    { answer: 'true', text: labels.yes, width: 44 },
    { answer: 'unknown', text: labels.unknown, width: 64 },
  ]

  return (
    <TriSegmentContainer accessibilityRole="radiogroup" accessibilityLabel={label}>
      <TriSegmentTrackOverlay pointerEvents="none">
        <InsetTrack width={162} height={40} highlighted={false} recessed />
      </TriSegmentTrackOverlay>
      {items.map((item) => {
        const selected = value === item.answer
        return (
          <TriSegmentButton
            key={item.answer}
            $width={item.width}
            $selected={selected}
            style={selected ? theme.surfaceElevation.raised : undefined}
            onPress={() => onChange(item.answer)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
          >
            <AppText
              variant="caption"
              style={{
                fontWeight: selected ? '600' : '400',
                color: selected
                  ? item.answer === 'unknown'
                    ? theme.colors.text.primary
                    : theme.colors.brand.action
                  : theme.colors.text.secondary,
              }}
            >
              {item.text}
            </AppText>
          </TriSegmentButton>
        )
      })}
    </TriSegmentContainer>
  )
}

/** 渲染健康资料编辑页；常规入口自由差量保存，引导与检测拦截入口强制校验五项基本体征并自动续接。 */
export function ProfileHealthScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const route = useRoute<RouteProp<RootStackParamList, 'ProfileHealth'>>()
  const flow = route.params?.flow
  const isStrictRequired = flow?.mode === 'guide' || flow?.mode === 'gate'
  const services = useAppServices()
  const messages = useStore(profileMessages)
  const { showToast, replaceToast, dismissToast } = useFeedback()
  const { profile } = useUserAvatar()

  const [draft, setDraft] = useState<ProfileHealthDraft>(() => createProfileHealthDraft(profile))
  const initializedRef = useRef(profile !== undefined)
  const [birthDateOpen, setBirthDateOpen] = useState(false)
  const [wheelField, setWheelField] = useState<'heightCm' | 'weightKg' | null>(null)
  const [noteFocused, setNoteFocused] = useState(false)
  const [saving, setSaving] = useState(false)
  const [missingErrorKeys, setMissingErrorKeys] = useState<RequiredHealthFieldKey[]>([])
  const [validationError, setValidationError] = useState<string | null>(null)

  const saveLockRef = useRef(false)
  const mountedRef = useRef(true)
  const prepareAbortRef = useRef<AbortController | null>(null)
  const scrollViewRef = useRef<ScrollView | null>(null)
  const nameInputRef = useRef<TextInput | null>(null)
  const basicGroupYRef = useRef(0)
  const basicSectionYRef = useRef(0)
  const fieldYRef = useRef<Partial<Record<RequiredHealthFieldKey, number>>>({})

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      prepareAbortRef.current?.abort()
      prepareAbortRef.current = null
    }
  }, [])

  // 若进入页面时资料仍在首次拉取，待首次返回后同步草稿，不覆盖用户已做的修改。
  useEffect(() => {
    if (!initializedRef.current && profile !== undefined) {
      initializedRef.current = true
      setDraft(createProfileHealthDraft(profile))
    }
  }, [profile])

  const completeness = useMemo(() => evaluateHealthProfileCompleteness(draft), [draft])
  const missingErrorSet = useMemo(() => new Set(missingErrorKeys), [missingErrorKeys])

  // 任一缺失字段补填后立即清除其错误态；全部补齐后收起底部错误提示。
  useEffect(() => {
    if (missingErrorKeys.length === 0 && validationError == null) return
    const nextMissing = missingErrorKeys.filter((key) => completeness.missingKeys.includes(key))
    if (nextMissing.length !== missingErrorKeys.length) {
      setMissingErrorKeys(nextMissing)
    }
    if (completeness.isComplete && validationError != null) {
      setValidationError(null)
    }
  }, [completeness.isComplete, completeness.missingKeys, missingErrorKeys, validationError])

  const updateProfileMutation = useMutation<
    Rsp.Users.MyProfile,
    unknown,
    { profile: Req.Users.ProfilePatchRequest }
  >(
    services != null
      ? services.queries.updateProfile()
      : {
          mutationFn: async () => {
            throw new Error('服务未就绪')
          },
          retry: false,
        },
  )

  const wheelConfig = useMemo(() => {
    if (!wheelField) return null
    const isHeight = wheelField === 'heightCm'
    const current = isHeight ? draft.heightCm : draft.weightKg
    const initial = splitDecimalForWheel(current, isHeight ? 100 : 25, isHeight ? 230 : 200, isHeight ? 170 : 60)
    return {
      title: isHeight ? messages.heightPickerTitle : messages.weightPickerTitle,
      unit: isHeight ? 'cm' : 'kg',
      clearLabel: current ? (isHeight ? messages.clearHeightLabel : messages.clearWeightLabel) : undefined,
      columns: [
        {
          key: 'whole',
          label: isHeight ? messages.heightLabel : messages.weightLabel,
          value: initial.whole,
          options: isHeight ? HEIGHT_INT_OPTIONS : WEIGHT_INT_OPTIONS,
        },
        {
          key: 'decimal',
          label: isHeight ? messages.heightLabel : messages.weightLabel,
          value: initial.decimal,
          options: DECIMAL_OPTIONS,
          unit: isHeight ? 'cm' : 'kg',
        },
      ],
    }
  }, [wheelField, draft.heightCm, draft.weightKg, messages])

  /** 将缺失项标记为错误态并平滑滚动到首个缺失基本体征字段。 */
  function reportMissingRequiredFields(status: HealthProfileCompleteness): void {
    setMissingErrorKeys(status.missingKeys)
    setValidationError(
      messages.requiredFieldsMissingError({
        missing: formatMissingHealthFields(status.missingKeys, messages),
      }),
    )
    const firstKey = status.missingKeys[0]
    if (!firstKey) return
    const fieldOffset = fieldYRef.current[firstKey] ?? 0
    const targetY = Math.max(0, basicGroupYRef.current + basicSectionYRef.current + fieldOffset - 24)
    scrollViewRef.current?.scrollTo({ y: targetY, animated: true })
    if (firstKey === 'name') {
      nameInputRef.current?.focus()
    }
  }

  /** 按入口意图完成保存后的返回或自动续接（主动检测经模型核验 replace 进入，无扰写一次性标记返回功能页）。 */
  async function completePostSave(
    savedProfile: Rsp.Users.MyProfile | undefined,
    generation: number,
    loadingToastId: number | null,
  ): Promise<void> {
    if (!services || !mountedRef.current || !services.auth.isAuthenticatedAt(generation)) {
      if (loadingToastId != null) dismissToast(loadingToastId)
      return
    }

    if (flow?.mode === 'gate' && flow.target.kind === 'measurement') {
      const { entry } = flow.target
      const controller = new AbortController()
      prepareAbortRef.current = controller
      const releaseActivity = updateActivities.begin('CAPTURE_PREPARING')
      try {
        await services.measurements.prepare(entry.method, controller.signal)
        if (!mountedRef.current || !services.auth.isAuthenticatedAt(generation)) {
          if (loadingToastId != null) dismissToast(loadingToastId)
          return
        }
        if (loadingToastId != null) dismissToast(loadingToastId)
        const destination = resolveMeasurementEntry(
          entry,
          measurementGuideSkipped[entry.method].get(),
        )
        navigation.replace(...destination)
      } catch {
        if (!mountedRef.current || !services.auth.isAuthenticatedAt(generation)) {
          if (loadingToastId != null) dismissToast(loadingToastId)
          return
        }
        if (loadingToastId != null) {
          replaceToast(loadingToastId, { tone: 'error', message: messages.gateModelUnavailable })
        } else {
          showToast({ tone: 'error', message: messages.gateModelUnavailable })
        }
        navigation.goBack()
      } finally {
        if (prepareAbortRef.current === controller) {
          prepareAbortRef.current = null
        }
        releaseActivity()
      }
      return
    }

    if (flow?.mode === 'gate' && flow.target.kind === 'passive') {
      if (loadingToastId != null) {
        replaceToast(loadingToastId, { tone: 'success', message: messages.healthCompletedToast })
      } else {
        showToast({ tone: 'success', message: messages.healthCompletedToast })
      }
      schedulePassiveEnableResume(generation)
      navigation.goBack()
      return
    }

    if (flow?.mode === 'guide') {
      if (loadingToastId != null) {
        replaceToast(loadingToastId, { tone: 'success', message: messages.healthCompletedToast })
      } else {
        showToast({ tone: 'success', message: messages.healthCompletedToast })
      }
      navigation.goBack()
      return
    }

    const savedComplete = evaluateHealthProfileCompleteness(savedProfile ?? draft).isComplete
    const successMessage = savedComplete
      ? messages.healthSavedToast
      : messages.healthSavedIncompleteToast
    if (loadingToastId != null) {
      replaceToast(loadingToastId, { tone: 'success', message: successMessage })
    } else {
      showToast({ tone: 'success', message: successMessage })
    }
    navigation.goBack()
  }

  async function handleSave(): Promise<void> {
    if (saveLockRef.current || services == null) return
    Keyboard.dismiss()

    if (isStrictRequired && !completeness.isComplete) {
      reportMissingRequiredFields(completeness)
      return
    }

    const generation = services.auth.getSessionGeneration()
    const patch = createProfilePatch(draft, profile)
    if (!hasProfilePatchChanges(patch)) {
      if (!isStrictRequired) {
        showToast({ tone: 'information', message: messages.healthUnchangedToast })
        return
      }
      saveLockRef.current = true
      setSaving(true)
      try {
        await completePostSave(profile, generation, null)
      } finally {
        saveLockRef.current = false
        if (mountedRef.current) setSaving(false)
      }
      return
    }

    saveLockRef.current = true
    setSaving(true)
    const toastId = showToast({
      tone: 'loading',
      message: messages.savingHealth,
      dismissOnBack: false,
    })
    try {
      const savedProfile = await updateProfileMutation.mutateAsync({ profile: patch })
      await completePostSave(savedProfile, generation, toastId)
    } catch {
      replaceToast(toastId, {
        tone: 'error',
        message: messages.healthSaveFailed,
      })
    } finally {
      saveLockRef.current = false
      if (mountedRef.current) setSaving(false)
    }
  }

  const tip = resolveEditTip(completeness, flow, messages)
  const tipForegroundColor =
    tip.tone === 'warning' ? theme.colors.accent.roseMuted : theme.colors.brand.action
  const submitLabel = saving ? messages.savingHealth : resolveSubmitLabel(flow, messages)
  const heightDisplay = formatMeasureText(draft.heightCm, 'cm', messages.notFilled)
  const weightDisplay = formatMeasureText(draft.weightKg, 'kg', messages.notFilled)
  const historyLabels = {
    no: messages.historyNo,
    yes: messages.historyYes,
    unknown: messages.historyUnknown,
  }

  return (
    <ProfilePageShell
      title={messages.healthTitle}
      backLabel={flow?.mode === 'guide' || flow?.mode === 'gate' ? messages.backToPrevious : messages.backToProfile}
      onBack={() => navigation.goBack()}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          ref={scrollViewRef}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 16) }}
          showsVerticalScrollIndicator={false}
        >
          <HealthEditBody>
            <AccuracyTipBar $tone={tip.tone}>
              <ProfileFieldIcon name={tip.iconName} size={16} color={tipForegroundColor} />
              <AppText
                variant="caption"
                style={{ flex: 1, color: tipForegroundColor, lineHeight: 18 }}
              >
                {tip.text}
              </AppText>
            </AccuracyTipBar>

            <FlatGroup
              onLayout={(event) => {
                basicGroupYRef.current = event.nativeEvent.layout.y
              }}
            >
              <FlatGroupTitleWrap>
                <AppText variant="label" tone="secondary" style={{ fontWeight: '600' }}>
                  {messages.basicSection}
                </AppText>
                <CompletenessTag $complete={completeness.isComplete}>
                  <AppText
                    style={{
                      fontSize: 11,
                      lineHeight: 16,
                      fontWeight: '500',
                      fontVariant: ['tabular-nums'],
                      color: completeness.isComplete
                        ? theme.colors.brand.action
                        : theme.colors.text.secondary,
                    }}
                  >
                    {completeness.isComplete
                      ? messages.completenessDone({
                          completed: completeness.completedCount,
                          total: completeness.totalCount,
                        })
                      : messages.completenessProgress({
                          completed: completeness.completedCount,
                          total: completeness.totalCount,
                        })}
                  </AppText>
                </CompletenessTag>
              </FlatGroupTitleWrap>
              <FlatSection
                onLayout={(event) => {
                  basicSectionYRef.current = event.nativeEvent.layout.y
                }}
              >
                <NameInputRow
                  onLayout={(event) => {
                    fieldYRef.current.name = event.nativeEvent.layout.y
                  }}
                >
                  <FieldLabelRow>
                    <AppText>{messages.nameLabel}</AppText>
                    <RequiredMark accessible={false}>*</RequiredMark>
                  </FieldLabelRow>
                  <NameTextInput
                    ref={nameInputRef}
                    $error={missingErrorSet.has('name')}
                    value={draft.name}
                    onChangeText={(text) => setDraft((current) => ({ ...current, name: text }))}
                    placeholder={messages.namePlaceholder}
                    placeholderTextColor={theme.colors.text.muted}
                    maxLength={MAX_PROFILE_NAME_LENGTH}
                    editable={!saving}
                    returnKeyType="done"
                  />
                </NameInputRow>

                <GenderField
                  onLayout={(event) => {
                    fieldYRef.current.gender = event.nativeEvent.layout.y
                  }}
                >
                  <GenderHeader>
                    <FieldLabelRow>
                      <AppText>{messages.genderLabel}</AppText>
                      <RequiredMark accessible={false}>*</RequiredMark>
                    </FieldLabelRow>
                    {draft.gender !== 0 ? (
                      <InlineClearButton
                        onPress={() => setDraft((current) => ({ ...current, gender: 0 }))}
                        accessibilityRole="button"
                      >
                        <AppText variant="caption" style={{ color: theme.colors.brand.action }}>
                          {messages.clear}
                        </AppText>
                      </InlineClearButton>
                    ) : null}
                  </GenderHeader>
                  <GenderChoicesRow>
                    <GenderCardButton
                      $kind="male"
                      $selected={draft.gender === 1}
                      $error={missingErrorSet.has('gender')}
                      onPress={() => setDraft((current) => ({ ...current, gender: 1 }))}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: draft.gender === 1 }}
                    >
                      <GenderSymbolIcon
                        kind="male"
                        size={30}
                        color={draft.gender === 1 ? theme.colors.accent.blue : '#5B7E91'}
                      />
                      <AppText
                        style={{
                          fontWeight: draft.gender === 1 ? '600' : '500',
                          color: draft.gender === 1 ? theme.colors.accent.blue : theme.colors.text.secondary,
                        }}
                      >
                        {messages.genderMale}
                      </AppText>
                    </GenderCardButton>

                    <GenderCardButton
                      $kind="female"
                      $selected={draft.gender === 2}
                      $error={missingErrorSet.has('gender')}
                      onPress={() => setDraft((current) => ({ ...current, gender: 2 }))}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: draft.gender === 2 }}
                    >
                      <GenderSymbolIcon
                        kind="female"
                        size={30}
                        color={draft.gender === 2 ? theme.colors.accent.rose : '#9E6271'}
                      />
                      <AppText
                        style={{
                          fontWeight: draft.gender === 2 ? '600' : '500',
                          color: draft.gender === 2 ? theme.colors.accent.rose : theme.colors.text.secondary,
                        }}
                      >
                        {messages.genderFemale}
                      </AppText>
                    </GenderCardButton>
                  </GenderChoicesRow>
                </GenderField>

                <PickerRow
                  $error={missingErrorSet.has('birthDate')}
                  onLayout={(event) => {
                    fieldYRef.current.birthDate = event.nativeEvent.layout.y
                  }}
                  onPress={() => {
                    Keyboard.dismiss()
                    setBirthDateOpen(true)
                  }}
                  accessibilityRole="button"
                >
                  <FieldLabelRow $flex>
                    <AppText>{messages.birthDateLabel}</AppText>
                    <RequiredMark accessible={false}>*</RequiredMark>
                  </FieldLabelRow>
                  <AppText
                    style={{
                      color: draft.birthDate
                        ? theme.colors.text.primary
                        : missingErrorSet.has('birthDate')
                          ? theme.colors.feedback.error
                          : theme.colors.text.muted,
                      fontWeight: !draft.birthDate && missingErrorSet.has('birthDate') ? '500' : '400',
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {draft.birthDate ?? messages.notFilled}
                  </AppText>
                  <ChevronRight size={18} color={theme.colors.text.muted} />
                </PickerRow>

                <PickerRow
                  $bordered
                  $error={missingErrorSet.has('heightCm')}
                  onLayout={(event) => {
                    fieldYRef.current.heightCm = event.nativeEvent.layout.y
                  }}
                  onPress={() => {
                    Keyboard.dismiss()
                    setWheelField('heightCm')
                  }}
                  accessibilityRole="button"
                >
                  <FieldLabelRow $flex>
                    <AppText>{messages.heightLabel}</AppText>
                    <RequiredMark accessible={false}>*</RequiredMark>
                  </FieldLabelRow>
                  <AppText
                    style={{
                      color: draft.heightCm
                        ? theme.colors.text.primary
                        : missingErrorSet.has('heightCm')
                          ? theme.colors.feedback.error
                          : theme.colors.text.muted,
                      fontWeight: !draft.heightCm && missingErrorSet.has('heightCm') ? '500' : '400',
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {heightDisplay}
                  </AppText>
                  <ChevronRight size={18} color={theme.colors.text.muted} />
                </PickerRow>

                <PickerRow
                  $bordered
                  $error={missingErrorSet.has('weightKg')}
                  onLayout={(event) => {
                    fieldYRef.current.weightKg = event.nativeEvent.layout.y
                  }}
                  onPress={() => {
                    Keyboard.dismiss()
                    setWheelField('weightKg')
                  }}
                  accessibilityRole="button"
                >
                  <FieldLabelRow $flex>
                    <AppText>{messages.weightLabel}</AppText>
                    <RequiredMark accessible={false}>*</RequiredMark>
                  </FieldLabelRow>
                  <AppText
                    style={{
                      color: draft.weightKg
                        ? theme.colors.text.primary
                        : missingErrorSet.has('weightKg')
                          ? theme.colors.feedback.error
                          : theme.colors.text.muted,
                      fontWeight: !draft.weightKg && missingErrorSet.has('weightKg') ? '500' : '400',
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {weightDisplay}
                  </AppText>
                  <ChevronRight size={18} color={theme.colors.text.muted} />
                </PickerRow>
              </FlatSection>
            </FlatGroup>

            <FlatGroup>
              <FlatGroupTitleWrap>
                <AppText variant="label" tone="secondary" style={{ fontWeight: '600' }}>
                  {messages.historySection}
                </AppText>
              </FlatGroupTitleWrap>
              <FlatSection>
                <HistoryRow>
                  <AppText style={{ flex: 1 }}>{messages.hypertensionLabel}</AppText>
                  <TriStateHistorySegment
                    label={messages.hypertensionLabel}
                    value={draft.isHypertensive}
                    labels={historyLabels}
                    onChange={(next) => setDraft((current) => ({ ...current, isHypertensive: next }))}
                  />
                </HistoryRow>

                <HistoryRow $bordered>
                  <AppText style={{ flex: 1 }}>{messages.diabetesLabel}</AppText>
                  <TriStateHistorySegment
                    label={messages.diabetesLabel}
                    value={draft.isDiabetic}
                    labels={historyLabels}
                    onChange={(next) => setDraft((current) => ({ ...current, isDiabetic: next }))}
                  />
                </HistoryRow>

                <NoteField>
                  <NoteHead>
                    <AppText>{messages.otherHistoryLabel}</AppText>
                    <NoteTools>
                      {draft.medicalHistory.length > 0 ? (
                        <InlineClearButton
                          onPress={() => setDraft((current) => ({ ...current, medicalHistory: '' }))}
                          accessibilityRole="button"
                        >
                          <AppText variant="caption" style={{ color: theme.colors.brand.action }}>
                            {messages.clearAll}
                          </AppText>
                        </InlineClearButton>
                      ) : null}
                      <AppText
                        variant="caption"
                        tone="muted"
                        style={{ fontVariant: ['tabular-nums'] }}
                      >
                        {draft.medicalHistory.length}/{MAX_MEDICAL_HISTORY_LENGTH}
                      </AppText>
                    </NoteTools>
                  </NoteHead>
                  <NoteBox $focused={noteFocused}>
                    <NoteTextInput
                      value={draft.medicalHistory}
                      onChangeText={(text) =>
                        setDraft((current) => ({
                          ...current,
                          medicalHistory: text.slice(0, MAX_MEDICAL_HISTORY_LENGTH),
                        }))
                      }
                      placeholder={messages.otherHistoryPlaceholder}
                      placeholderTextColor={theme.colors.text.muted}
                      multiline
                      maxLength={MAX_MEDICAL_HISTORY_LENGTH}
                      scrollEnabled
                      editable={!saving}
                      onFocus={() => setNoteFocused(true)}
                      onBlur={() => setNoteFocused(false)}
                    />
                  </NoteBox>
                </NoteField>
              </FlatSection>
            </FlatGroup>

            <SaveFooter>
              {validationError ? (
                <ValidationErrorText accessibilityRole="alert">{validationError}</ValidationErrorText>
              ) : null}
              <ActionButton
                label={submitLabel}
                loading={saving}
                disabled={saving}
                onPress={() => void handleSave()}
              />
            </SaveFooter>
          </HealthEditBody>
        </ScrollView>
      </KeyboardAvoidingView>

      <BirthDateModal
        visible={birthDateOpen}
        value={draft.birthDate}
        title={messages.birthDatePickerTitle}
        onCancel={() => setBirthDateOpen(false)}
        onConfirm={(nextDate) => {
          setDraft((current) => ({ ...current, birthDate: nextDate }))
          setBirthDateOpen(false)
        }}
      />

      {wheelConfig ? (
        <WheelPicker
          visible={wheelField !== null}
          title={wheelConfig.title}
          cancelLabel={messages.cancel}
          confirmLabel={messages.confirm}
          columns={wheelConfig.columns}
          clearLabel={wheelConfig.clearLabel}
          onCancel={() => setWheelField(null)}
          onClear={() => {
            const target = wheelField
            setWheelField(null)
            if (!target) return
            setDraft((current) => ({ ...current, [target]: null }))
          }}
          onConfirm={(values) => {
            const target = wheelField
            setWheelField(null)
            if (!target) return
            const nextValue = `${values.whole}.${values.decimal}`
            setDraft((current) => ({ ...current, [target]: nextValue }))
          }}
        />
      ) : null}
    </ProfilePageShell>
  )
}
