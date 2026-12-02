/** 渲染登录后首次完善引导弹窗与检测前拦截弹窗的自定义正文，由 FeedbackHost 统一承载。 */

import { useId } from 'react'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { useStore } from '@nanostores/react'
import { useTheme } from 'styled-components/native'

import type { HealthProfileCompleteness } from '@/app/profile/healthProfileCompleteness'
import { getRequiredHealthFieldLabel, profileMessages } from '@/pages/user/profileMessages'
import { ProfileFieldIcon } from '../profileIcons'
import {
  CardMetaLabel,
  CardMetaRow,
  CardMetaValue,
  CheckDot,
  ChecklistItem,
  ChecklistLabel,
  ChecklistWrap,
  DialogBodyRoot,
  LeadText,
  MissingBox,
  MissingTag,
  MissingTagsWrap,
  MissingTagText,
  ProgressCard,
  ProgressFillWrap,
  ProgressTrack,
  StatusBadge,
} from './styles'

/** 首次完善引导弹窗正文属性。 */
export interface HealthProfileGuideDialogContentProps {
  /** 当前五项基本体征完善度评估结果。 */
  completeness: HealthProfileCompleteness
}

/** 渲染「完善健康资料」首次引导弹窗正文：圆形图标、引导说明、进度条与五项清单。 */
export function HealthProfileGuideDialogContent({
  completeness,
}: HealthProfileGuideDialogContentProps) {
  const theme = useTheme()
  const messages = useStore(profileMessages)
  const gradientId = useId().replace(/:/g, '')
  const percent = Math.round((completeness.completedCount / completeness.totalCount) * 100)

  return (
    <DialogBodyRoot>
      <StatusBadge $tone="guide">
        <ProfileFieldIcon name="clipboard" size={24} color={theme.colors.brand.action} />
      </StatusBadge>
      <LeadText>{messages.guideModalLead}</LeadText>
      <ProgressCard>
        <CardMetaRow>
          <CardMetaLabel>{messages.guideModalProgressLabel}</CardMetaLabel>
          <CardMetaValue $tone="guide">
            {messages.guideModalProgressDone({
              completed: completeness.completedCount,
              total: completeness.totalCount,
            })}
          </CardMetaValue>
        </CardMetaRow>
        <ProgressTrack
          accessibilityRole="progressbar"
          accessibilityValue={{
            min: 0,
            max: completeness.totalCount,
            now: completeness.completedCount,
          }}
        >
          {percent > 0 ? (
            <ProgressFillWrap style={{ width: `${percent}%` }}>
              <Svg width="100%" height="100%" preserveAspectRatio="none" accessible={false}>
                <Defs>
                  <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
                    <Stop offset="0%" stopColor={theme.colors.brand.gradient.start} stopOpacity={1} />
                    <Stop offset="100%" stopColor={theme.colors.brand.gradient.end} stopOpacity={1} />
                  </LinearGradient>
                </Defs>
                <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${gradientId})`} />
              </Svg>
            </ProgressFillWrap>
          ) : null}
        </ProgressTrack>
        <ChecklistWrap>
          {completeness.items.map((item) => (
            <ChecklistItem key={item.key} $filled={item.filled}>
              <CheckDot $filled={item.filled}>
                {item.filled ? (
                  <ProfileFieldIcon name="check" size={10} color={theme.colors.surface.default} />
                ) : null}
              </CheckDot>
              <ChecklistLabel $filled={item.filled}>
                {getRequiredHealthFieldLabel(item.key, messages)}
              </ChecklistLabel>
            </ChecklistItem>
          ))}
        </ChecklistWrap>
      </ProgressCard>
    </DialogBodyRoot>
  )
}

/** 检测前健康资料未完善拦截弹窗正文属性。 */
export interface HealthProfileGateDialogContentProps {
  /** 当前五项基本体征完善度评估结果。 */
  completeness: HealthProfileCompleteness
  /** 拦截来源：主动检测或无扰心率开启。 */
  kind: 'measurement' | 'passive'
}

/** 渲染「请先完善健康资料」拦截弹窗正文：提醒图标、场景说明与待补充必填项标签。 */
export function HealthProfileGateDialogContent({
  completeness,
  kind,
}: HealthProfileGateDialogContentProps) {
  const theme = useTheme()
  const messages = useStore(profileMessages)

  return (
    <DialogBodyRoot>
      <StatusBadge $tone="gate">
        <ProfileFieldIcon name="alert" size={24} color={theme.colors.accent.rose} />
      </StatusBadge>
      <LeadText>
        {kind === 'passive'
          ? messages.gateModalLeadPassive
          : messages.gateModalLeadMeasurement}
      </LeadText>
      <MissingBox>
        <CardMetaRow>
          <CardMetaLabel>{messages.gateModalMissingLabel}</CardMetaLabel>
          <CardMetaValue $tone="gate">
            {messages.gateModalMissingCount({ count: completeness.missingItems.length })}
          </CardMetaValue>
        </CardMetaRow>
        <MissingTagsWrap>
          {completeness.missingItems.map((item) => (
            <MissingTag key={item.key}>
              <MissingTagText>{getRequiredHealthFieldLabel(item.key, messages)}</MissingTagText>
            </MissingTag>
          ))}
        </MissingTagsWrap>
      </MissingBox>
    </DialogBodyRoot>
  )
}
