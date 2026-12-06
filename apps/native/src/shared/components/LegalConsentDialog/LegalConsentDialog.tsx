/** 展示首次启动与仅浏览拦截共用的受控协议同意弹窗，不含关闭入口与路由依赖。 */

import { useId, useState } from 'react'
import { StyleSheet, useWindowDimensions, type LayoutChangeEvent } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { useTheme } from 'styled-components/native'

import { ActionButton } from '@/shared/components/ActionButton'
import { ShieldCheck } from '@/shared/graphics'

import {
  BadgeFrame,
  BodyScroll,
  DialogActions,
  DialogHeader,
  DialogSurface,
  DialogTitle,
  FootnoteText,
  InlineLink,
  LeadText,
  Overlay,
  PointBody,
  PointCopy,
  PointDot,
  PointRow,
  PointsBox,
  PointTitle,
} from './styles'

/** 协议弹窗中的单条要点摘要。 */
export interface LegalConsentPoint {
  /** 要点标题。 */
  title: string
  /** 要点正文说明。 */
  body: string
}

/** 受控协议同意弹窗所需文案与动作回调。 */
export interface LegalConsentDialogProps {
  /** 居中主标题。 */
  title: string
  /** 引导语前半段。 */
  leadPrefix: string
  /** 《用户协议》链接文案。 */
  termsLink: string
  /** 两份协议之间的连接词。 */
  leadConnector: string
  /** 《隐私政策》链接文案。 */
  privacyLink: string
  /** 引导语结尾标点。 */
  leadSuffix: string
  /** 三项核心要点摘要。 */
  points: readonly LegalConsentPoint[]
  /** 仅浏览模式补充说明。 */
  browseOnlyNote: string
  /** 主按钮文案（「同意并继续」）。 */
  agreeLabel: string
  /** 副按钮文案（「暂不同意，仅浏览」或「继续仅浏览」）。 */
  browseOnlyLabel: string
  /** 点击《用户协议》链接时触发。 */
  onOpenTerms: () => void
  /** 点击《隐私政策》链接时触发。 */
  onOpenPrivacy: () => void
  /** 点击主按钮「同意并继续」时触发。 */
  onAgree: () => void
  /** 点击副按钮「暂不同意，仅浏览／继续仅浏览」时触发。 */
  onBrowseOnly: () => void
}

const BADGE_SIZE = 52
const BADGE_RADIUS = 18

/** 渲染协议同意弹窗内容；窗口挂载与 Android 返回拦截由外层宿主负责。 */
export function LegalConsentDialog({
  title,
  leadPrefix,
  termsLink,
  leadConnector,
  privacyLink,
  leadSuffix,
  points,
  browseOnlyNote,
  agreeLabel,
  browseOnlyLabel,
  onOpenTerms,
  onOpenPrivacy,
  onAgree,
  onBrowseOnly,
}: LegalConsentDialogProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { height, fontScale } = useWindowDimensions()
  const gradientId = useId()
  const [surfaceSize, setSurfaceSize] = useState({ width: 0, height: 0 })
  const verticalMargin = 28
  const maximumHeight = Math.max(240, height - insets.top - insets.bottom - verticalMargin * 2)

  /** 测量弹窗实际尺寸，使顶部径向光晕覆盖整张卡片宽度而无硬边。 */
  function onSurfaceLayout(event: LayoutChangeEvent): void {
    const { width, height: surfaceHeight } = event.nativeEvent.layout
    setSurfaceSize((current) =>
      current.width === width && current.height === surfaceHeight
        ? current
        : { width, height: surfaceHeight },
    )
  }

  return (
    <Overlay
      style={{
        paddingTop: insets.top + verticalMargin,
        paddingBottom: insets.bottom + verticalMargin,
      }}
    >
      <DialogSurface
        accessibilityViewIsModal
        onLayout={onSurfaceLayout}
        style={[theme.surfaceElevation.overlay, { maxHeight: maximumHeight }]}
      >
        {surfaceSize.width > 0 && surfaceSize.height > 0 && (
          <Svg
            style={StyleSheet.absoluteFill}
            width={surfaceSize.width}
            height={surfaceSize.height}
            pointerEvents="none"
            accessible={false}
          >
            <Defs>
              <RadialGradient
                id={`${gradientId}-glow`}
                cx="0"
                cy="0"
                r="1"
                gradientUnits="userSpaceOnUse"
                gradientTransform={`translate(${surfaceSize.width / 2} 0) scale(240 150)`}
              >
                <Stop offset="0" stopColor={theme.colors.brand.gradient.end} stopOpacity={0.16} />
                <Stop offset="1" stopColor={theme.colors.brand.gradient.end} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect
              width={surfaceSize.width}
              height={surfaceSize.height}
              fill={`url(#${gradientId}-glow)`}
            />
          </Svg>
        )}

        <DialogHeader>
          <BadgeFrame
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Svg
              style={StyleSheet.absoluteFill}
              width={BADGE_SIZE}
              height={BADGE_SIZE}
              pointerEvents="none"
              accessible={false}
            >
              <Defs>
                <LinearGradient id={`${gradientId}-badge`} x1="10%" y1="-7%" x2="90%" y2="107%">
                  <Stop offset="0" stopColor={theme.colors.brand.subtle} />
                  <Stop offset="1" stopColor={theme.colors.brand.gradient.end} stopOpacity={0.24} />
                </LinearGradient>
              </Defs>
              <Rect
                x={0.5}
                y={0.5}
                width={BADGE_SIZE - 1}
                height={BADGE_SIZE - 1}
                rx={BADGE_RADIUS}
                fill={theme.colors.surface.default}
              />
              <Rect
                x={0.5}
                y={0.5}
                width={BADGE_SIZE - 1}
                height={BADGE_SIZE - 1}
                rx={BADGE_RADIUS}
                fill={`url(#${gradientId}-badge)`}
                stroke={theme.colors.brand.primary}
                strokeOpacity={0.14}
              />
            </Svg>
            <ShieldCheck
              size={28}
              strokeWidth={1.8}
              color={theme.colors.brand.action}
              accessible={false}
            />
          </BadgeFrame>
          <DialogTitle $fontScale={fontScale} accessibilityRole="header">
            {title}
          </DialogTitle>
        </DialogHeader>

        <BodyScroll keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <LeadText $fontScale={fontScale}>
            {leadPrefix}
            <InlineLink onPress={onOpenTerms} accessibilityRole="link">
              {termsLink}
            </InlineLink>
            {leadConnector}
            <InlineLink onPress={onOpenPrivacy} accessibilityRole="link">
              {privacyLink}
            </InlineLink>
            {leadSuffix}
          </LeadText>

          <PointsBox>
            {points.map((point) => (
              <PointRow key={point.title}>
                <PointDot $fontScale={fontScale} accessible={false} />
                <PointCopy>
                  <PointTitle $fontScale={fontScale}>{point.title}</PointTitle>
                  <PointBody $fontScale={fontScale}>{point.body}</PointBody>
                </PointCopy>
              </PointRow>
            ))}
          </PointsBox>

          <FootnoteText $fontScale={fontScale}>{browseOnlyNote}</FootnoteText>
        </BodyScroll>

        <DialogActions>
          <ActionButton label={agreeLabel} onPress={onAgree} />
          <ActionButton label={browseOnlyLabel} secondary onPress={onBrowseOnly} />
        </DialogActions>
      </DialogSurface>
    </Overlay>
  )
}
