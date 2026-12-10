/** 指标解读复用趋势页参考区间按原始数值分级，仅作健康管理参考展示。 */
import { useStore } from '@nanostores/react'
import type { MeasurementReport } from '@/app/measurement/resultAdapter'
import { classifyHistoryReading, HISTORY_NORMAL_RANGES } from '@/pages/history/historyModel'
import type { HistoryReadingStatus } from '@/pages/history/historyModel'
import { AppText } from '@/shared/components/AppText'
import { HealthIndicatorArtwork } from '@/shared/graphics'
import { formatHealthNumber, formatRiskLevel } from '@/shared/healthNumber'
import { fingertipResultsMessages } from '../fingertipResultsMessages'
import { Advice, Assessment, Content, Identity, IdentityTitle, InterpretationCard, Interpretations, Introduction, MainRow, Reading, ReadingHeader, ReadingNumber, RiskGuidance, RiskParagraph, SectionHeading } from './styles'

type FingertipVitalKind = 'heartRate' | 'respirationRate' | 'oxygenSaturation'
type FingertipResultsMessages = ReturnType<typeof fingertipResultsMessages.get>

/** 按原始数值与指标参考区间生成右上角评估标签文案。 */
function assessmentLabel(kind: FingertipVitalKind, status: HistoryReadingStatus, messages: FingertipResultsMessages): string {
  if (status === 'low') return messages.assessmentLow
  if (status === 'high') return messages.assessmentHigh
  return kind === 'oxygenSaturation' ? messages.assessmentReferenceNormal : messages.assessmentRestingNormal
}

/** 按原始数值区间状态返回拼接在概念介绍后的动态参考结论句。 */
function vitalConclusion(kind: FingertipVitalKind, status: HistoryReadingStatus, messages: FingertipResultsMessages): string {
  if (kind === 'heartRate') {
    if (status === 'low') return messages.heartRateLowConclusion
    if (status === 'high') return messages.heartRateHighConclusion
    return messages.heartRateNormalConclusion
  }
  if (kind === 'respirationRate') {
    if (status === 'low') return messages.respirationRateLowConclusion
    if (status === 'high') return messages.respirationRateHighConclusion
    return messages.respirationRateNormalConclusion
  }
  return status === 'low' ? messages.oxygenSaturationLowConclusion : messages.oxygenSaturationNormalConclusion
}

/** 同源读数与区间解读分开呈现，失败成员隐藏评估标签且不附带成功结论。 */
export function FingertipResultInterpretations({ report }: { report?: MeasurementReport | null }) {
  const messages = useStore(fingertipResultsMessages)
  return (
    <Interpretations>
      <SectionHeading><AppText variant="section" accessibilityRole="header">{messages.interpretation}</AppText><AppText variant="caption" tone="muted">{messages.restingReference}</AppText></SectionHeading>
      {(['heartRate', 'respirationRate', 'oxygenSaturation', 'diabetesRisk'] as const).map((kind) => {
        const item = report?.metrics[kind]
        const value = item?.status === 'succeeded' ? item.readings[0]?.value : undefined
        const status = kind !== 'diabetesRisk' && value !== undefined && Number.isFinite(value)
          ? classifyHistoryReading(value, HISTORY_NORMAL_RANGES[kind][0])
          : null
        let introduction: string
        if (item?.status !== 'succeeded') {
          introduction = item?.failureReason === 'quality' ? messages.qualityRejected : messages.notGenerated
        } else if (kind === 'diabetesRisk') {
          if (item.riskLevel === 0) {
            introduction = messages.diabetesRiskLowSummary({ level: formatRiskLevel(0, false) })
          } else if (item.riskLevel === 1 || item.riskLevel === 2) {
            introduction = messages.diabetesRiskElevatedSummary({ level: formatRiskLevel(item.riskLevel, false) })
          } else {
            introduction = messages.diabetesRiskIntroduction
          }
        } else {
          introduction = status
            ? `${messages[`${kind}Introduction`]}${vitalConclusion(kind, status, messages)}`
            : messages[`${kind}Introduction`]
        }
        return (
          <InterpretationCard key={kind}>
            <MainRow>
              <Identity><IdentityTitle accessibilityRole="header">{messages[`${kind}Name`]}</IdentityTitle><HealthIndicatorArtwork kind={kind} presentation="result" oxygenStyle="symbol" width={48} height={48} /></Identity>
              <Content>
                <ReadingHeader>
                  <Reading>
                    {kind === 'diabetesRisk'
                      ? <AppText variant="section" numberOfLines={1} style={{ fontSize: 20, lineHeight: 26, textAlign: 'center' }}>{item?.status === 'succeeded' ? formatRiskLevel(item.riskLevel, false) : '--'}</AppText>
                      : <ReadingNumber numberOfLines={1}>{value === undefined ? '--' : formatHealthNumber(value)}</ReadingNumber>}
                    {kind !== 'diabetesRisk' && <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flexShrink: 0 }}>{messages[`${kind}Unit`]}</AppText>}
                  </Reading>
                  {kind !== 'diabetesRisk' && status !== null && (
                    <Assessment variant="caption" $tone={status}>{assessmentLabel(kind, status, messages)}</Assessment>
                  )}
                </ReadingHeader>
                <Introduction tone="secondary">{introduction}</Introduction>
              </Content>
            </MainRow>
            {item?.status === 'succeeded' && (kind === 'diabetesRisk' ? (
              <RiskGuidance>
                <AppText variant="label" style={{ fontWeight: '500' }}>{messages.riskGuidanceTitle}</AppText>
                <RiskParagraph tone="secondary">{messages.riskGuidance}</RiskParagraph>
              </RiskGuidance>
            ) : <Advice tone="muted">{messages[`${kind}Advice`]}</Advice>)}
          </InterpretationCard>
        )
      })}
    </Interpretations>
  )
}
