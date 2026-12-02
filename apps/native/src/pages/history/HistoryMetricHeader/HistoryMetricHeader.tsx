/** 居中当前指标＋下拉弹层入口与两侧相邻指标快捷切换。 */

import { useTheme } from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'
import { ChevronRight } from '@/shared/graphics'
import { adjacentHistoryMetric } from '../historyModel'
import type { HistoryMetric } from '../historyModel'
import { HeaderRow, MetricChoiceButton, NeighbourButton } from './styles'

/** 顶部指标切换栏属性。 */
export interface HistoryMetricHeaderProps {
  /** 当前已提交的指标。 */
  metric: HistoryMetric
  /** 五项指标的展示名称映射。 */
  names: Record<HistoryMetric, string>
  /** 中央指标选择按钮的无障碍名称。 */
  chooseMetricLabel: string
  /** 底部指标选择弹层当前是否展开。 */
  expanded: boolean
  /** 点击中央按钮打开指标选择弹层。 */
  onOpenSheet: () => void
  /** 点击左右相邻指标立即切换。 */
  onSelectMetric: (metric: HistoryMetric) => void
  /** 历史记录页使用更紧凑的底部间距。 */
  compact?: boolean
}

/** 复用趋势页与历史记录页一致的指标切换交互，不持有弹层状态。 */
export function HistoryMetricHeader({
  metric,
  names,
  chooseMetricLabel,
  expanded,
  onOpenSheet,
  onSelectMetric,
  compact = false,
}: HistoryMetricHeaderProps) {
  const theme = useTheme()
  const previousMetric = adjacentHistoryMetric(metric, -1)
  const nextMetric = adjacentHistoryMetric(metric, 1)

  return (
    <HeaderRow $compact={compact}>
      <NeighbourButton
        disabled={previousMetric === null}
        accessibilityRole="button"
        accessibilityLabel={previousMetric ? names[previousMetric] : undefined}
        onPress={() => previousMetric && onSelectMetric(previousMetric)}
      >
        {previousMetric && (
          <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ textAlign: 'center' }}>
            {names[previousMetric]}
          </AppText>
        )}
      </NeighbourButton>
      <MetricChoiceButton
        onPress={onOpenSheet}
        accessibilityRole="button"
        accessibilityLabel={chooseMetricLabel}
        accessibilityState={{ expanded }}
      >
        <AppText
          numberOfLines={1}
          style={{
            fontSize: 20,
            lineHeight: 28,
            fontWeight: '600',
            color: theme.colors.brand.action,
          }}
        >
          {names[metric]}
        </AppText>
        <ChevronRight
          size={16}
          color={theme.colors.brand.action}
          style={{ position: 'absolute', right: 8, transform: [{ rotate: '90deg' }] }}
        />
      </MetricChoiceButton>
      <NeighbourButton
        disabled={nextMetric === null}
        accessibilityRole="button"
        accessibilityLabel={nextMetric ? names[nextMetric] : undefined}
        onPress={() => nextMetric && onSelectMetric(nextMetric)}
      >
        {nextMetric && (
          <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ textAlign: 'center' }}>
            {names[nextMetric]}
          </AppText>
        )}
      </NeighbourButton>
    </HeaderRow>
  )
}
