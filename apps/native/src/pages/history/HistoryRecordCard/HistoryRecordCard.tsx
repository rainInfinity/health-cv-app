/** 单条独立历史记录卡片；展示双来源标签、中性读数及接触式详细报告跳转入口。 */

import { useTheme } from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'
import { PressableScale } from '@/shared/components/PressableScale'
import { ChevronRight } from '@/shared/graphics'
import { formatBeijingDateTime } from '@/shared/dateTime'
import {
  formatHistoryValue,
  historyRecordSourceTags,
  historyRecordTargetRoute,
} from '../historyModel'
import type { HistoryRecord, HistoryRecordTargetRoute, HistorySourceTagTone } from '../historyModel'
import {
  CardFrame,
  ChevronSpacer,
  DateColumn,
  MetaRow,
  ReadingColumn,
  SourceTagBadge,
  StaticRow,
  TagsRow,
} from './styles'

/** 单条历史记录卡片属性。 */
export interface HistoryRecordCardProps {
  /** 已投影的单条历史记录。 */
  record: HistoryRecord
  /** 当前指标单位；糖尿病风险为空字符串。 */
  unit: string
  /** 跨年列表时展示完整年份，默认仅展示月日。 */
  showYear?: boolean
  /** 点击可跳转记录时触发，携带目标详细结果页路由与原记录。 */
  onOpenDetail?: (route: Exclude<HistoryRecordTargetRoute, null>, record: HistoryRecord) => void
}

/** 渲染单条白底细边框卡片；不可跳转记录保持静态展示并用等宽留白对齐读数。 */
export function HistoryRecordCard({ record, unit, showYear = false, onOpenDetail }: HistoryRecordCardProps) {
  const theme = useTheme()
  const tags = historyRecordSourceTags(record)
  const targetRoute = historyRecordTargetRoute(record)
  const isRisk = record.metric === 'diabetesRisk'
  const dateLabel = formatBeijingDateTime(record.measuredAt, showYear ? 'fullDate' : 'date')
  const timeLabel = formatBeijingDateTime(record.measuredAt, 'time')
  const readingText = record.values.map((value) => formatHistoryValue(record, value)).join(' / ')

  /** 按来源标签类别返回对应前景色。 */
  function tagTextColor(tone: HistorySourceTagTone): string {
    if (tone === 'face') return theme.colors.accent.blue
    if (tone === 'passive') return theme.colors.accent.roseMuted
    return theme.colors.brand.action
  }

  const content = (
    <>
      <DateColumn>
        <AppText variant="label" style={{ fontWeight: '400' }}>{dateLabel}</AppText>
        <MetaRow>
          <AppText variant="caption" tone="muted">{timeLabel}</AppText>
          {tags.length > 0 && (
            <TagsRow>
              {tags.map((tag) => (
                <SourceTagBadge key={`${tag.tone}-${tag.text}`} $tone={tag.tone}>
                  <AppText
                    style={{
                      fontSize: 11,
                      lineHeight: 16,
                      fontWeight: '400',
                      color: tagTextColor(tag.tone),
                    }}
                  >
                    {tag.text}
                  </AppText>
                </SourceTagBadge>
              ))}
            </TagsRow>
          )}
        </MetaRow>
      </DateColumn>
      <ReadingColumn>
        <AppText
          numberOfLines={isRisk ? 2 : 1}
          style={
            isRisk
              ? {
                fontSize: 16,
                lineHeight: 22,
                fontWeight: '600',
                textAlign: 'center',
                color: theme.colors.text.primary,
              }
              : {
                fontSize: 20,
                lineHeight: 26,
                fontWeight: '500',
                color: theme.colors.text.primary,
                fontVariant: ['tabular-nums'],
              }
          }
        >
          {readingText}
        </AppText>
        {unit !== '' && <AppText variant="caption" tone="muted">{unit}</AppText>}
      </ReadingColumn>
      {targetRoute ? (
        <ChevronRight size={16} color={theme.colors.text.muted} />
      ) : (
        <ChevronSpacer accessible={false} />
      )}
    </>
  )

  if (targetRoute && onOpenDetail) {
    return (
      <PressableScale
        activeScale={0.985}
        activeOpacity={0.92}
        accessibilityRole="button"
        onPress={() => onOpenDetail(targetRoute, record)}
      >
        <CardFrame>
          <StaticRow>{content}</StaticRow>
        </CardFrame>
      </PressableScale>
    )
  }

  return (
    <CardFrame>
      <StaticRow>{content}</StaticRow>
    </CardFrame>
  )
}
