/** 展示统一强制更新弹窗（热更新与原生安装包），所有命令和窗口所有权由根协调器管理。 */

import { useId, useMemo, useState } from 'react'
import { useStore } from '@nanostores/react'
import { StyleSheet, useWindowDimensions, type LayoutChangeEvent } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg'
import { useTheme } from 'styled-components/native'

import { updateMessages } from '@/app/i18n/updateMessages'
import { ActionButton } from '@/shared/components/ActionButton'
import { AppText } from '@/shared/components/AppText'
import { LoadingIndicator } from '@/shared/components/LoadingIndicator'
import { CircleAlert, SquareCheckBig, Upload } from '@/shared/graphics'
import {
  ArtworkFrame, BytesText, DialogActions, DialogHeader, DialogSurface,
  DialogTitle, DownloadSection, FallbackGuide, HintText, NoteMarker, NoteRow,
  NotesList, NoteText, Notice, Overlay, ProgressFill, ProgressTrack, ReleaseNotes,
  SecondaryAction, StatusLabel, StatusRow, UpdateBody, VersionGroup,
} from './styles'

/** 强制更新弹窗完全受控；不提供关闭入口，重载与下载期间隐藏退出按钮。 */
export interface UpdateDialogProps {
  /** 更新类型：热更新或原生安装包过期引导。 */
  kind: 'hot' | 'native'
  /** 只有协调器确认包准备成功后才能进入 ready。 */
  phase: 'available' | 'downloading' | 'ready' | 'reloading' | 'error'
  /** 目标版本号；热更新为发布名称，原生包为官网清单版本（不可达时为 null）。 */
  versionName: string | null
  /** 当前更新的真实发布说明；原生降级态为空字符串。 */
  description: string
  /** SDK 报告的已接收字节数。 */
  received: number
  /** SDK 报告的总字节数，未知时为 null。 */
  total: number | null
  /** 协调器映射的安全错误说明，不直接传入底层异常。 */
  error: string | null
  /** 真实业务或资源忙碌原因，只影响立即重启。 */
  busyReason: string | null
  /** 用户明确确认开始或重试热更新下载。 */
  onDownload(): void
  /** 用户明确确认立即重启，协调器仍须独立原子准入。 */
  onRestart(): void
  /** 用户明确确认通过系统浏览器前往官网下载最新原生安装包。 */
  onOpenDownload(): void
  /** 用户在允许阶段选择退出当前应用。 */
  onExit(): void
}

/** 仅换算真实字节的显示单位；完成判定仍由原始字节与协调器负责。 */
function formatBytes(bytes: number): string {
  return `${byteFormatter.format(bytes / 1_000_000)} MB`
}

const byteFormatter = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 渲染统一浅色强制更新弹窗，所有状态均由真实协调器控制。 */
export function UpdateDialog({
  kind,
  phase,
  versionName,
  description,
  received,
  total,
  error,
  busyReason,
  onDownload,
  onRestart,
  onOpenDownload,
  onExit,
}: UpdateDialogProps) {
  const messages = useStore(updateMessages)
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { height, fontScale } = useWindowDimensions()
  const gradientId = useId()
  const [surfaceSize, setSurfaceSize] = useState({ width: 0, height: 0 })
  const notes = useMemo(() => description.split(/\r?\n+/)
    .map((line) => line.trim().replace(/^[-*•]\s+/, ''))
    .filter(Boolean), [description])
  const isNative = kind === 'native'
  const showNativeFallback = isNative && versionName == null
  const reloading = !isNative && phase === 'reloading'
  const knownTotal = total != null && total > 0 ? total : null
  const progress = knownTotal == null ? null : Math.max(0, Math.min(1, received / knownTotal))
  const percent = progress == null ? null : Math.floor(progress * 100)
  const preparing = !isNative && phase === 'downloading' && knownTotal != null && received >= knownTotal
  const title = isNative
    ? messages.nativeAvailableTitle
    : preparing
      ? messages.preparingTitle
      : {
        available: messages.availableTitle,
        downloading: messages.downloadingTitle,
        ready: messages.readyTitle,
        reloading: messages.reloadingTitle,
        error: messages.errorTitle,
      }[phase]
  const isErrorVisual = !isNative && phase === 'error'
  const ArtworkIcon = isErrorVisual ? CircleAlert : (!isNative && phase === 'ready') ? SquareCheckBig : Upload
  const artworkSize = theme.layout.updateDialog.artworkSize
  const maximumHeight = Math.max(0, height - insets.top - insets.bottom - theme.spacing.xxl * 2)
  const showActions = isNative || phase !== 'downloading'

  /** 使用表面实测尺寸，避免绝对定位 SVG 的百分比按正文内宽计算。 */
  function onSurfaceLayout(event: LayoutChangeEvent) {
    const { width, height: surfaceHeight } = event.nativeEvent.layout
    setSurfaceSize((current) => current.width === width && current.height === surfaceHeight
      ? current
      : { width, height: surfaceHeight })
  }

  return (
    <Overlay style={{ paddingTop: insets.top + theme.spacing.xxl, paddingBottom: insets.bottom + theme.spacing.xxl }}>
      <DialogSurface accessibilityViewIsModal onLayout={onSurfaceLayout} style={[theme.surfaceElevation.overlay, { maxHeight: maximumHeight }]}>
        <Svg style={StyleSheet.absoluteFill} width={surfaceSize.width} height={surfaceSize.height} pointerEvents="none" accessible={false}>
          <Defs>
            <RadialGradient id={`${gradientId}-glow`} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform={`translate(${surfaceSize.width / 2} 0) scale(${theme.layout.updateDialog.glowRadiusX} ${theme.layout.updateDialog.glowRadiusY})`}>
              <Stop offset="0" stopColor={theme.colors.brand.gradient.end} stopOpacity={0.16} />
              <Stop offset="1" stopColor={theme.colors.brand.gradient.end} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={surfaceSize.width} height={surfaceSize.height} fill={`url(#${gradientId}-glow)`} />
        </Svg>
        <DialogHeader>
          <ArtworkFrame accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Svg style={StyleSheet.absoluteFill} width={artworkSize} height={artworkSize} pointerEvents="none" accessible={false}>
              <Defs>
                <LinearGradient id={`${gradientId}-artwork`} x1="10%" y1="-7%" x2="90%" y2="107%">
                  <Stop offset="0" stopColor={theme.colors.brand.subtle} />
                  <Stop offset="1" stopColor={theme.colors.brand.gradient.end} stopOpacity={0.24} />
                </LinearGradient>
              </Defs>
              <Rect x={0.5} y={0.5} width={artworkSize - 1} height={artworkSize - 1} rx={theme.radius.lg} fill={theme.colors.surface.default} />
              <Rect x={0.5} y={0.5} width={artworkSize - 1} height={artworkSize - 1} rx={theme.radius.lg} fill={`url(#${gradientId}-artwork)`} stroke={theme.colors.brand.primary} strokeOpacity={0.14} />
            </Svg>
            <ArtworkIcon size={theme.layout.updateDialog.artworkIconSize} strokeWidth={1.6} color={isErrorVisual ? theme.colors.feedback.error : theme.colors.brand.action} accessible={false} />
          </ArtworkFrame>
          <DialogTitle $fontScale={fontScale} accessibilityRole="header">{title}</DialogTitle>
        </DialogHeader>
        <UpdateBody keyboardShouldPersistTaps="handled">
          {showNativeFallback ? (
            <FallbackGuide>
              <NoteText $fontScale={fontScale} tone="secondary" style={{ textAlign: 'center' }}>{messages.nativeFallbackGuide}</NoteText>
            </FallbackGuide>
          ) : (
            <>
              <VersionGroup>
                <AppText variant="caption" tone="secondary">{isNative ? messages.nativeVersionLabel : messages.versionLabel}</AppText>
                <AppText variant="title" selectable style={{ textAlign: 'center', fontVariant: ['tabular-nums'] }}>{versionName}</AppText>
              </VersionGroup>
              <ReleaseNotes>
                <AppText variant="label" accessibilityRole="header" style={{ fontWeight: theme.typography.weight.semibold }}>{messages.descriptionLabel}</AppText>
                <NotesList>
                  {notes.length > 0 ? notes.map((note, index) => (
                    <NoteRow key={index}>
                      <NoteMarker $fontScale={fontScale} accessible={false} />
                      <NoteText $fontScale={fontScale} tone="secondary">{note}</NoteText>
                    </NoteRow>
                  )) : (
                    <NoteRow><NoteText $fontScale={fontScale} tone="secondary">{messages.emptyDescription}</NoteText></NoteRow>
                  )}
                </NotesList>
              </ReleaseNotes>
            </>
          )}
        </UpdateBody>
        {isNative && <HintText>{messages.nativeHint}</HintText>}
        {isNative && error != null && (
          <Notice $error accessibilityRole="alert" accessibilityLiveRegion="polite">
            <AppText variant="label" style={{ color: theme.colors.feedback.error }}>{messages.openDownloadErrorLabel}</AppText>
            <AppText variant="caption" tone="secondary">{error}</AppText>
          </Notice>
        )}
        {!isNative && phase === 'downloading' && (
          <>
            <DownloadSection>
              <StatusRow accessibilityLiveRegion="polite">
                <StatusLabel>
                  <LoadingIndicator size={theme.icon.compact} />
                  <AppText variant="label">{preparing ? messages.preparing : messages.downloading}</AppText>
                </StatusLabel>
                {percent != null && <AppText variant="label" style={{ color: theme.colors.brand.action, fontWeight: theme.typography.weight.semibold, fontVariant: ['tabular-nums'] }}>{percent}%</AppText>}
              </StatusRow>
              {progress != null && percent != null && (
                <ProgressTrack accessibilityRole="progressbar" accessibilityLabel={messages.progressLabel} accessibilityValue={{ min: 0, max: 100, now: percent }}>
                  <ProgressFill style={{ width: `${progress * 100}%` }}>
                    <Svg width="100%" height="100%" pointerEvents="none" accessible={false}>
                      <Defs>
                        <LinearGradient id={`${gradientId}-progress`} x1="0%" y1="0%" x2="100%" y2="0%">
                          {theme.gradients.button.colors.map((color, index) => <Stop key={index} offset={theme.gradients.button.locations[index]} stopColor={color} />)}
                        </LinearGradient>
                      </Defs>
                      <Rect width="100%" height="100%" fill={`url(#${gradientId}-progress)`} />
                    </Svg>
                  </ProgressFill>
                </ProgressTrack>
              )}
              <BytesText style={{ fontVariant: ['tabular-nums'] }}>{messages.receivedLabel} {knownTotal == null ? formatBytes(received) : `${formatBytes(received)} / ${formatBytes(knownTotal)}`}</BytesText>
            </DownloadSection>
            <HintText>{messages.downloadingHint}</HintText>
          </>
        )}
        {!isNative && phase === 'ready' && <HintText>{messages.readyHint}</HintText>}
        {!isNative && phase === 'ready' && busyReason != null && (
          <Notice $error={false} accessibilityLiveRegion="polite">
            <AppText variant="label">{messages.busyLabel}</AppText>
            <AppText variant="caption" tone="secondary">{busyReason}</AppText>
          </Notice>
        )}
        {!isNative && (error != null || phase === 'error') && (
          <Notice $error accessibilityRole="alert" accessibilityLiveRegion="polite">
            <AppText variant="label" style={{ color: theme.colors.feedback.error }}>{phase === 'error' ? messages.downloadErrorLabel : messages.applyErrorLabel}</AppText>
            <AppText variant="caption" tone="secondary">{error || messages.errorFallback}</AppText>
          </Notice>
        )}
        {reloading && <HintText accessibilityState={{ busy: true }}>{messages.reloadingHint}</HintText>}
        {showActions && (
          <DialogActions>
            {isNative && <>
              <ActionButton label={messages.openDownload} onPress={onOpenDownload} />
              <SecondaryAction onPress={onExit} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                <AppText variant="label" tone="secondary" style={{ fontWeight: theme.typography.weight.regular }}>{messages.exitApp}</AppText>
              </SecondaryAction>
            </>}
            {!isNative && phase === 'available' && <>
              <ActionButton label={messages.download} onPress={onDownload} />
              <SecondaryAction onPress={onExit} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                <AppText variant="label" tone="secondary" style={{ fontWeight: theme.typography.weight.regular }}>{messages.exitApp}</AppText>
              </SecondaryAction>
            </>}
            {!isNative && phase === 'ready' && <>
              <ActionButton label={messages.restart} disabled={busyReason != null} disabledAppearance="gradient" accessibilityHint={busyReason ?? undefined} onPress={onRestart} />
              <SecondaryAction onPress={onExit} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                <AppText variant="label" tone="secondary" style={{ fontWeight: theme.typography.weight.regular }}>{messages.exitApp}</AppText>
              </SecondaryAction>
            </>}
            {!isNative && phase === 'error' && <>
              <ActionButton label={messages.retry} onPress={onDownload} />
              <SecondaryAction onPress={onExit} accessibilityRole="button" style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                <AppText variant="label" tone="secondary" style={{ fontWeight: theme.typography.weight.regular }}>{messages.exitApp}</AppText>
              </SecondaryAction>
            </>}
            {reloading && <ActionButton label={messages.reloadingTitle} loading onPress={onRestart} />}
          </DialogActions>
        )}
      </DialogSurface>
    </Overlay>
  )
}
