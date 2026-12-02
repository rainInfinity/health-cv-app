/** 首页与功能页顶部共用的健康资料未完善轻量引导条，完善后自动隐藏。 */

import { useId } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { useStore } from '@nanostores/react'
import { useTheme } from 'styled-components/native'

import type { HealthProfileCompleteness } from '@/app/profile/healthProfileCompleteness'
import { ChevronRight } from '@/shared/graphics'
import { formatMissingHealthFields, profileMessages } from '@/pages/user/profileMessages'
import { ProfileFieldIcon } from '../profileIcons'
import {
  BannerCopy,
  BannerCta,
  BannerCtaText,
  BannerDesc,
  BannerGradientFill,
  BannerHead,
  BannerIconBox,
  BannerRow,
  BannerShadowWrap,
  BannerSurface,
  BannerTitle,
  ProgressPill,
  ProgressPillText,
} from './styles'

/** 健康资料未完善引导条属性。 */
export interface HealthProfileGuideBannerProps {
  /** 当前基本体征完善度评估结果；完整时不渲染。 */
  completeness: HealthProfileCompleteness
  /** 点击引导条进入健康资料编辑页引导模式。 */
  onPress: () => void
  /** 可选外边距等容器样式。 */
  style?: StyleProp<ViewStyle>
}

/** 渲染紧凑浅青渐变健康资料完善引导条，展示进度与缺失项摘要。 */
export function HealthProfileGuideBanner({
  completeness,
  onPress,
  style,
}: HealthProfileGuideBannerProps) {
  const theme = useTheme()
  const messages = useStore(profileMessages)
  const gradientId = useId().replace(/:/g, '')

  if (completeness.isComplete) return null

  const missing = formatMissingHealthFields(completeness.missingKeys, messages)
  const a11yLabel = messages.guideBannerA11y({
    completed: completeness.completedCount,
    total: completeness.totalCount,
    missing,
  })

  return (
    <BannerShadowWrap style={[theme.surfaceElevation.raised, style]}>
      <BannerSurface
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={a11yLabel}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
      >
        <BannerGradientFill pointerEvents="none">
          <Svg width="100%" height="100%" preserveAspectRatio="none" accessible={false}>
            <Defs>
              <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#EAF8F8" stopOpacity={1} />
                <Stop offset="100%" stopColor={theme.colors.surface.default} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width="100%" height="100%" fill={`url(#${gradientId})`} />
          </Svg>
        </BannerGradientFill>
        <BannerRow>
          <BannerIconBox>
            <ProfileFieldIcon name="clipboard" size={18} color={theme.colors.brand.action} />
          </BannerIconBox>
          <BannerCopy>
            <BannerHead>
              <BannerTitle numberOfLines={1}>{messages.guideBannerTitle}</BannerTitle>
              <ProgressPill>
                <ProgressPillText>
                  {completeness.completedCount}/{completeness.totalCount}
                </ProgressPillText>
              </ProgressPill>
            </BannerHead>
            <BannerDesc numberOfLines={1}>
              {messages.guideBannerMissing({ missing })}
            </BannerDesc>
          </BannerCopy>
          <BannerCta>
            <BannerCtaText>{messages.guideBannerAction}</BannerCtaText>
            <ChevronRight size={15} color={theme.colors.brand.action} />
          </BannerCta>
        </BannerRow>
      </BannerSurface>
    </BannerShadowWrap>
  )
}
