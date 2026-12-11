/** 维护原生端统一的动效时长常量与系统减少动态效果状态订阅。 */

import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'

/** 居中弹窗与局部过渡共用的动效时长（单位：毫秒）。 */
export const UI_MOTION = {
  /** 居中弹窗进场时长。 */
  modalEnterMs: 240,
  /** 居中弹窗退场时长。 */
  modalExitMs: 160,
  /** Toast 进场时长。 */
  toastEnterMs: 180,
  /** Toast 退场时长。 */
  toastExitMs: 150,
  /** Toast 替换切换结果图标轻弹入时长。 */
  toastIconPopMs: 160,
  /** 按压缩小与松手回弹时长。 */
  pressInMs: 80,
  pressOutMs: 140,
  /** 底栏选中图标轻回弹时长。 */
  tabIconBounceMs: 160,
  /** 首页读数淡入与折叠面板展开时长。 */
  contentFadeMs: 180,
  /** 首次引导两步方向轻位移淡入时长。 */
  onboardingStepMs: 220,
  /** 日历翻月及视图切换轻位移淡入时长。 */
  calendarSwitchMs: 160,
  /** 折叠箭头 180 度旋转时长。 */
  chevronRotateMs: 200,
  /** 折叠面板高度展开与收起时长（Reanimated 4 驱动）。 */
  collapsibleEnterMs: 240,
  collapsibleExitMs: 200,
  collapsibleResizeMs: 160,
  /** 顶部指标单步切换时长。 */
  metricStepMs: 260,
  /** 顶部指标跨多项切换每多跨一步增加的时长。 */
  metricJumpPerStepMs: 45,
  /** 顶部指标跨多项切换最大时长。 */
  metricJumpMaxMs: 400,
  /** 二级页跳转（右→左）局部平移淡入时长。 */
  pagePushMs: 220,
  /** 二级页返回（左→右）局部平移淡出时长。 */
  pagePopMs: 200,
  /** 二级页进出场水平局部平移距离（dp）。 */
  pageSlideOffsetDp: 32,
  /** 二级页切换时底层页面同步轻微水平位移（dp）。 */
  pageUnderSlideOffsetDp: 12,
  /** 二级页切换时底层页面同步透明度下限。 */
  pageUnderOpacity: 0.92,
  /** 底部抽屉与结果面板退场收起基准时长。 */
  sheetExitMs: 210,
  /** 底部抽屉退场收起最短时长（高速甩出时用于衔接手势速度）。 */
  sheetExitMinMs: 110,
  /** 底部抽屉拖拽关闭的比例阈值（占面板高度比例）。 */
  sheetDismissRatio: 0.25,
  /** 底部抽屉拖拽关闭的绝对位移上限阈值（dp）。 */
  sheetDismissDistanceDp: 96,
  /** 底部抽屉下拉甩出关闭的纵向速度阈值（dp/s）。 */
  sheetDismissVelocity: 700,
  /** 底部抽屉向上越界拖拽阻尼系数与最大上拉位移（dp）。 */
  sheetOverscrollDamping: 0.14,
  sheetOverscrollMaxDp: 18,
} as const

/** 底部抽屉与结果面板共用的无过冲临界阻尼弹簧参数（供 Reanimated withSpring 使用）。 */
export const SHEET_SPRING_CONFIG = {
  damping: 36,
  stiffness: 380,
  mass: 0.9,
  overshootClamping: true,
} as const

/** 模块级缓存系统减少动态效果设置，避免弹窗或按压首帧等待异步查询。 */
let cachedReducedMotion = false
let initialized = false
const subscribers = new Set<(enabled: boolean) => void>()

/** 初始化全局减少动态效果查询与监听，仅执行一次。 */
function ensureReducedMotionSubscription(): void {
  if (initialized) return
  initialized = true
  try {
    AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      cachedReducedMotion = Boolean(enabled)
      for (const listener of subscribers) listener(cachedReducedMotion)
    })
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => {
        const next = Boolean(enabled)
        if (next === cachedReducedMotion) return
        cachedReducedMotion = next
        for (const listener of subscribers) listener(next)
      },
      () => undefined,
    )
  } catch {
    // 非完整 RN 环境（如局部单测）下忽略系统监听初始化失败。
  }
}

/** 同步读取当前已缓存的系统减少动态效果状态。 */
export function getReducedMotion(): boolean {
  ensureReducedMotionSubscription()
  return cachedReducedMotion
}

/** 订阅系统减少动态效果偏好；调用方已持有外部布尔值时直接复用。 */
export function useReducedMotion(override?: boolean): boolean {
  const [systemReduced, setSystemReduced] = useState<boolean>(() =>
    override != null ? override : getReducedMotion(),
  )

  useEffect(() => {
    if (override != null) return
    ensureReducedMotionSubscription()
    setSystemReduced(cachedReducedMotion)
    const listener = (enabled: boolean) => setSystemReduced(enabled)
    subscribers.add(listener)
    return () => {
      subscribers.delete(listener)
    }
  }, [override])

  return override ?? systemReduced
}
