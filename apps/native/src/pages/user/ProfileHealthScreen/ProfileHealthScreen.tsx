/** 编辑健康资料页：专用性别单选卡、单日历、双列滚轮、三态凹槽分段病史与差量 PATCH 保存。 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView } from 'react-native'
import { useMutation } from '@tanstack/react-query'
import { useStore } from '@nanostores/react'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from 'styled-components/native'
import type { Req, Rsp } from '@health-cv-app/cloud-client'

import type { RootStackParamList } from '@/app/navigation/types'
import { useAppServices } from '@/app/providers/AppProviders'
import { ActionButton } from '@/shared/components/ActionButton'
import { AppText } from '@/shared/components/AppText'
import { BirthDateModal } from '@/shared/components/BirthDateModal'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { InsetTrack } from '@/shared/components/InsetTrack'
import { WheelPicker, type WheelPickerOption } from '@/shared/components/WheelPicker'
import { ChevronRight } from '@/shared/graphics'

import { profileMessages } from '../profileMessages'
import { GenderSymbolIcon, ProfileFieldIcon } from '../profile/profileIcons'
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
  SaveFooter,
  TriSegmentButton,
  TriSegmentContainer,
  TriSegmentTrackOverlay,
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

/** 渲染健康资料编辑页，仅在保存时按差量 PATCH 提交发生变化的字段。 */
export function ProfileHealthScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const services = useAppServices()
  const messages = useStore(profileMessages)
  const { showToast, replaceToast } = useFeedback()
  const { profile } = useUserAvatar()

  const [draft, setDraft] = useState<ProfileHealthDraft>(() => createProfileHealthDraft(profile))
  const initializedRef = useRef(profile !== undefined)
  const [birthDateOpen, setBirthDateOpen] = useState(false)
  const [wheelField, setWheelField] = useState<'heightCm' | 'weightKg' | null>(null)
  const [noteFocused, setNoteFocused] = useState(false)
  const [saving, setSaving] = useState(false)
  const saveLockRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // 若进入页面时资料仍在首次拉取，待首次返回后同步草稿，不覆盖用户已做的修改。
  useEffect(() => {
    if (!initializedRef.current && profile !== undefined) {
      initializedRef.current = true
      setDraft(createProfileHealthDraft(profile))
    }
  }, [profile])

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

  async function handleSave(): Promise<void> {
    if (saveLockRef.current || services == null) return
    Keyboard.dismiss()
    const patch = createProfilePatch(draft, profile)
    if (!hasProfilePatchChanges(patch)) {
      showToast({ tone: 'information', message: messages.healthUnchangedToast })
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
      await updateProfileMutation.mutateAsync({ profile: patch })
      replaceToast(toastId, {
        tone: 'success',
        message: messages.healthSavedToast,
      })
      if (mountedRef.current) {
        navigation.goBack()
      }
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
          <HealthEditBody>
            <AccuracyTipBar>
              <ProfileFieldIcon name="info" size={16} color={theme.colors.brand.action} />
              <AppText
                variant="caption"
                style={{ flex: 1, color: theme.colors.brand.action, lineHeight: 18 }}
              >
                {messages.accuracyTip}
              </AppText>
            </AccuracyTipBar>

            <FlatGroup>
              <FlatGroupTitleWrap>
                <AppText variant="label" tone="secondary" style={{ fontWeight: '600' }}>
                  {messages.basicSection}
                </AppText>
              </FlatGroupTitleWrap>
              <FlatSection>
                <NameInputRow>
                  <AppText>{messages.nameLabel}</AppText>
                  <NameTextInput
                    value={draft.name}
                    onChangeText={(text) => setDraft((current) => ({ ...current, name: text }))}
                    placeholder={messages.namePlaceholder}
                    placeholderTextColor={theme.colors.text.muted}
                    maxLength={MAX_PROFILE_NAME_LENGTH}
                    editable={!saving}
                    returnKeyType="done"
                  />
                </NameInputRow>

                <GenderField>
                  <GenderHeader>
                    <AppText>{messages.genderLabel}</AppText>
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
                  onPress={() => {
                    Keyboard.dismiss()
                    setBirthDateOpen(true)
                  }}
                  accessibilityRole="button"
                >
                  <AppText style={{ flex: 1 }}>{messages.birthDateLabel}</AppText>
                  <AppText
                    style={{
                      color: draft.birthDate ? theme.colors.text.primary : theme.colors.text.muted,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {draft.birthDate ?? messages.notFilled}
                  </AppText>
                  <ChevronRight size={18} color={theme.colors.text.muted} />
                </PickerRow>

                <PickerRow
                  $bordered
                  onPress={() => {
                    Keyboard.dismiss()
                    setWheelField('heightCm')
                  }}
                  accessibilityRole="button"
                >
                  <AppText style={{ flex: 1 }}>{messages.heightLabel}</AppText>
                  <AppText
                    style={{
                      color: draft.heightCm ? theme.colors.text.primary : theme.colors.text.muted,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {heightDisplay}
                  </AppText>
                  <ChevronRight size={18} color={theme.colors.text.muted} />
                </PickerRow>

                <PickerRow
                  $bordered
                  onPress={() => {
                    Keyboard.dismiss()
                    setWheelField('weightKg')
                  }}
                  accessibilityRole="button"
                >
                  <AppText style={{ flex: 1 }}>{messages.weightLabel}</AppText>
                  <AppText
                    style={{
                      color: draft.weightKg ? theme.colors.text.primary : theme.colors.text.muted,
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
              <ActionButton
                label={saving ? messages.savingHealth : messages.saveHealth}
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
