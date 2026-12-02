/** 个人资料只读展示页；去卡片化全宽平铺呈现账号资料与健康资料及各自编辑入口。 */

import { ScrollView, View } from 'react-native'
import { useStore } from '@nanostores/react'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from 'styled-components/native'

import { useAuthState } from '@/app/auth/useAuthState'
import type { RootStackParamList } from '@/app/navigation/types'
import { AppText } from '@/shared/components/AppText'

import { profileMessages } from '../profileMessages'
import { GenderSymbolIcon, ProfileFieldIcon } from '../profile/profileIcons'
import { ProfilePageShell } from '../profile/ProfilePageShell'
import { useUserAvatar } from '../profile/useUserAvatar'
import { UserAvatar } from '../UserAvatar'
import {
  DisplayRow,
  EditEntryButton,
  FlatGroup,
  FlatGroupHeader,
  FlatSection,
  GenderBadge,
  HeroSection,
  HistorySubBlock,
  ItemIconBadge,
  NoteBlock,
  NoteBodyBox,
  NoteHeader,
  OverviewBody,
  StatusPill,
} from './styles'

/** 将身高或体重十进制字符串格式化为带单位的 1 位小数展示文本。 */
function formatMeasure(value: string | null | undefined, unit: 'cm' | 'kg', emptyLabel: string): string {
  if (value == null || value.trim() === '') return emptyLabel
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return emptyLabel
  return `${parsed.toFixed(1)} ${unit}`
}

/** 将三态结构化病史值映射为展示文案与样式标记；缺键统一视为「不清楚」。 */
function resolveHistoryStatus(
  value: boolean | undefined,
  labels: { yes: string; no: string; unknown: string },
): { text: string; tone: 'yes' | 'no' | 'unknown' } {
  if (value === true) return { text: labels.yes, tone: 'yes' }
  if (value === false) return { text: labels.no, tone: 'no' }
  return { text: labels.unknown, tone: 'unknown' }
}

/** 渲染个人资料只读页：顶部居中头像、账号资料组与健康资料组。 */
export function ProfileScreen() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const authState = useAuthState()
  const messages = useStore(profileMessages)
  const { me, profile, avatarUri } = useUserAvatar()

  const isAuthenticated = authState.status === 'authenticated'
  const accountName = isAuthenticated ? (me?.username ?? authState.username) : ''
  const nameText = profile?.name?.trim() || ''
  const genderValue = profile?.gender ?? 0
  const birthDateText = profile?.birthDate?.trim() || ''
  const heightText = formatMeasure(profile?.heightCm, 'cm', messages.notFilled)
  const weightText = formatMeasure(profile?.weightKg, 'kg', messages.notFilled)
  const historyLabels = {
    yes: messages.historyYes,
    no: messages.historyNo,
    unknown: messages.historyUnknown,
  }
  const hypertensive = resolveHistoryStatus(profile?.historyJson?.isHypertensive, historyLabels)
  const diabetic = resolveHistoryStatus(profile?.historyJson?.isDiabetic, historyLabels)
  const otherHistoryText = profile?.medicalHistory?.trim() || ''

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
        <OverviewBody>
          <HeroSection>
            <UserAvatar uri={avatarUri} size={104} hero />
          </HeroSection>

          <FlatGroup>
            <FlatGroupHeader>
              <AppText variant="label" tone="secondary" style={{ fontWeight: '600' }}>
                {messages.accountSection}
              </AppText>
              <EditEntryButton
                onPress={() => navigation.navigate('ProfileAccount')}
                accessibilityRole="button"
                accessibilityLabel={messages.accountTitle}
              >
                <ProfileFieldIcon name="edit" size={15} color={theme.colors.brand.action} />
                <AppText variant="label" style={{ color: theme.colors.brand.action, fontWeight: '500' }}>
                  {messages.edit}
                </AppText>
              </EditEntryButton>
            </FlatGroupHeader>
            <FlatSection>
              <DisplayRow>
                <ItemIconBadge $tone="teal">
                  <ProfileFieldIcon name="account" color={theme.colors.brand.action} />
                </ItemIconBadge>
                <AppText style={{ flex: 1 }}>{messages.accountLabel}</AppText>
                <AppText tone="secondary" numberOfLines={1} style={{ maxWidth: '58%' }}>
                  {accountName || messages.notFilled}
                </AppText>
              </DisplayRow>
              <DisplayRow $bordered>
                <ItemIconBadge $tone="blue">
                  <ProfileFieldIcon name="lock" color={theme.colors.accent.blue} />
                </ItemIconBadge>
                <AppText style={{ flex: 1 }}>{messages.passwordLabel}</AppText>
                <AppText tone="secondary" style={{ letterSpacing: 1 }}>
                  {messages.passwordMask}
                </AppText>
              </DisplayRow>
            </FlatSection>
          </FlatGroup>

          <FlatGroup>
            <FlatGroupHeader>
              <AppText variant="label" tone="secondary" style={{ fontWeight: '600' }}>
                {messages.healthSection}
              </AppText>
              <EditEntryButton
                onPress={() => navigation.navigate('ProfileHealth')}
                accessibilityRole="button"
                accessibilityLabel={messages.healthTitle}
              >
                <ProfileFieldIcon name="edit" size={15} color={theme.colors.brand.action} />
                <AppText variant="label" style={{ color: theme.colors.brand.action, fontWeight: '500' }}>
                  {messages.edit}
                </AppText>
              </EditEntryButton>
            </FlatGroupHeader>
            <FlatSection>
              <DisplayRow>
                <ItemIconBadge $tone="teal">
                  <ProfileFieldIcon name="badge" color={theme.colors.brand.action} />
                </ItemIconBadge>
                <AppText style={{ flex: 1 }}>{messages.nameLabel}</AppText>
                <AppText
                  style={{
                    color: nameText ? theme.colors.text.secondary : theme.colors.text.muted,
                    maxWidth: '55%',
                  }}
                  numberOfLines={1}
                >
                  {nameText || messages.notFilled}
                </AppText>
              </DisplayRow>

              <DisplayRow $bordered>
                <ItemIconBadge $tone="blue">
                  <ProfileFieldIcon name="gender" color={theme.colors.accent.blue} />
                </ItemIconBadge>
                <AppText style={{ flex: 1 }}>{messages.genderLabel}</AppText>
                {genderValue === 1 ? (
                  <GenderBadge $kind="male">
                    <GenderSymbolIcon kind="male" size={18} color={theme.colors.accent.blue} />
                    <AppText variant="label" style={{ color: theme.colors.accent.blue }}>
                      {messages.genderMale}
                    </AppText>
                  </GenderBadge>
                ) : genderValue === 2 ? (
                  <GenderBadge $kind="female">
                    <GenderSymbolIcon kind="female" size={18} color={theme.colors.accent.rose} />
                    <AppText variant="label" style={{ color: theme.colors.accent.rose }}>
                      {messages.genderFemale}
                    </AppText>
                  </GenderBadge>
                ) : (
                  <AppText tone="muted">{messages.notFilled}</AppText>
                )}
              </DisplayRow>

              <DisplayRow $bordered>
                <ItemIconBadge $tone="mint">
                  <ProfileFieldIcon name="calendar" color={theme.colors.brand.action} />
                </ItemIconBadge>
                <AppText style={{ flex: 1 }}>{messages.birthDateLabel}</AppText>
                <AppText
                  style={{
                    color: birthDateText ? theme.colors.text.secondary : theme.colors.text.muted,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {birthDateText || messages.notFilled}
                </AppText>
              </DisplayRow>

              <DisplayRow $bordered>
                <ItemIconBadge $tone="teal">
                  <ProfileFieldIcon name="ruler" color={theme.colors.brand.action} />
                </ItemIconBadge>
                <AppText style={{ flex: 1 }}>{messages.heightLabel}</AppText>
                <AppText
                  style={{
                    color: heightText === messages.notFilled ? theme.colors.text.muted : theme.colors.text.secondary,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {heightText}
                </AppText>
              </DisplayRow>

              <DisplayRow $bordered>
                <ItemIconBadge $tone="mint">
                  <ProfileFieldIcon name="scale" color={theme.colors.brand.action} />
                </ItemIconBadge>
                <AppText style={{ flex: 1 }}>{messages.weightLabel}</AppText>
                <AppText
                  style={{
                    color: weightText === messages.notFilled ? theme.colors.text.muted : theme.colors.text.secondary,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {weightText}
                </AppText>
              </DisplayRow>

              <HistorySubBlock>
                <View style={{ paddingBottom: 6 }}>
                  <AppText variant="label" tone="secondary" style={{ fontWeight: '600' }}>
                    {messages.historySection}
                  </AppText>
                </View>

                <DisplayRow>
                  <ItemIconBadge $tone="rose">
                    <ProfileFieldIcon name="heart" color={theme.colors.accent.rose} />
                  </ItemIconBadge>
                  <AppText style={{ flex: 1 }}>{messages.hypertensionLabel}</AppText>
                  <StatusPill $tone={hypertensive.tone}>
                    <AppText
                      variant="caption"
                      style={{
                        fontWeight: '500',
                        color:
                          hypertensive.tone === 'yes'
                            ? theme.colors.accent.roseMuted
                            : hypertensive.tone === 'no'
                              ? theme.colors.brand.action
                              : theme.colors.text.secondary,
                      }}
                    >
                      {hypertensive.text}
                    </AppText>
                  </StatusPill>
                </DisplayRow>

                <DisplayRow $bordered>
                  <ItemIconBadge $tone="rose">
                    <ProfileFieldIcon name="droplet" color={theme.colors.accent.rose} />
                  </ItemIconBadge>
                  <AppText style={{ flex: 1 }}>{messages.diabetesLabel}</AppText>
                  <StatusPill $tone={diabetic.tone}>
                    <AppText
                      variant="caption"
                      style={{
                        fontWeight: '500',
                        color:
                          diabetic.tone === 'yes'
                            ? theme.colors.accent.roseMuted
                            : diabetic.tone === 'no'
                              ? theme.colors.brand.action
                              : theme.colors.text.secondary,
                      }}
                    >
                      {diabetic.text}
                    </AppText>
                  </StatusPill>
                </DisplayRow>

                <NoteBlock>
                  <NoteHeader>
                    <ItemIconBadge $tone="neutral">
                      <ProfileFieldIcon name="note" color={theme.colors.text.secondary} />
                    </ItemIconBadge>
                    <AppText>{messages.otherHistoryLabel}</AppText>
                  </NoteHeader>
                  <NoteBodyBox>
                    <AppText
                      variant="label"
                      style={{
                        fontWeight: '400',
                        lineHeight: 22,
                        color: otherHistoryText ? theme.colors.text.secondary : theme.colors.text.muted,
                      }}
                    >
                      {otherHistoryText || messages.notFilled}
                    </AppText>
                  </NoteBodyBox>
                </NoteBlock>
              </HistorySubBlock>
            </FlatSection>
          </FlatGroup>
        </OverviewBody>
      </ScrollView>
    </ProfilePageShell>
  )
}
