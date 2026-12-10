/** 用普通 View 与 useSafeAreaInsets 同步计算安全区 padding，避免 Android Fabric 下原生 SafeAreaView 阻塞首帧绘制干扰切页转场。 */

import { StyleSheet, View } from 'react-native'
import type { ViewProps, ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Edge, EdgeMode, Edges } from 'react-native-safe-area-context'

const ALL_EDGES: readonly Edge[] = ['top', 'right', 'bottom', 'left']

/** 描述同步安全区容器属性，接口与常见 SafeAreaView 用法保持一致。 */
export interface SafeAreaBoxProps extends ViewProps {
  /** 需要应用安全区 padding 的边缘集合或各边模式；未传时默认四边均按叠加模式生效。 */
  edges?: Edges
}

/** 解析指定边缘的安全区计算模式。 */
function resolveEdgeMode(edges: Edges | undefined, edge: Edge): EdgeMode {
  if (edges === undefined) return 'additive'
  if (Array.isArray(edges)) {
    return edges.includes(edge) ? 'additive' : 'off'
  }
  return (edges as Partial<Record<Edge, EdgeMode>>)[edge] ?? 'off'
}

/** 按 RN 样式优先级读取外部样式中某条边的原始内边距值，以便叠加而不覆盖调用方自定义内边距。 */
function readRawPadding(
  flat: ViewStyle | undefined,
  specific: 'paddingTop' | 'paddingRight' | 'paddingBottom' | 'paddingLeft',
  axis: 'paddingVertical' | 'paddingHorizontal',
): ViewStyle[typeof specific] {
  if (!flat) return undefined
  if (flat[specific] !== undefined) return flat[specific]
  if (flat[axis] !== undefined) return flat[axis]
  return flat.padding
}

/** 根据模式与安全区数值计算单边最终内边距；若外部显式传入百分比等非数值样式则不强行覆盖。 */
function computeEdgePadding(
  mode: EdgeMode,
  rawBase: ViewStyle['paddingTop'],
  inset: number,
): number | undefined {
  if (mode === 'off') return undefined
  if (rawBase !== undefined && typeof rawBase !== 'number') return undefined
  const base = rawBase ?? 0
  return mode === 'maximum' ? Math.max(base, inset) : base + inset
}

/** 以普通 View 同步施加安全区 padding，并与外部 style（含 styled-components）中的自定义内边距叠加。 */
export function SafeAreaBox({ edges, style, ...viewProps }: SafeAreaBoxProps) {
  const insets = useSafeAreaInsets()
  const flatStyle = style != null ? StyleSheet.flatten(style) : undefined
  const insetStyle: ViewStyle = {}

  for (const edge of ALL_EDGES) {
    const mode = resolveEdgeMode(edges, edge)
    if (mode === 'off') continue

    if (edge === 'top') {
      const value = computeEdgePadding(mode, readRawPadding(flatStyle, 'paddingTop', 'paddingVertical'), insets.top)
      if (value !== undefined) insetStyle.paddingTop = value
    } else if (edge === 'right') {
      const value = computeEdgePadding(mode, readRawPadding(flatStyle, 'paddingRight', 'paddingHorizontal'), insets.right)
      if (value !== undefined) insetStyle.paddingRight = value
    } else if (edge === 'bottom') {
      const value = computeEdgePadding(mode, readRawPadding(flatStyle, 'paddingBottom', 'paddingVertical'), insets.bottom)
      if (value !== undefined) insetStyle.paddingBottom = value
    } else {
      const value = computeEdgePadding(mode, readRawPadding(flatStyle, 'paddingLeft', 'paddingHorizontal'), insets.left)
      if (value !== undefined) insetStyle.paddingLeft = value
    }
  }

  return <View {...viewProps} style={[style, insetStyle]} />
}
