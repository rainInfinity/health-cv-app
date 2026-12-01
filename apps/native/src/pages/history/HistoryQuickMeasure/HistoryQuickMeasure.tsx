/** 趋势页快速检测入口；复用统一测量门控与设备跳过偏好，心率支持面部／指尖二选一。 */

import { useEffect, useState } from 'react'
import { Modal } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStore } from '@nanostores/react'
import { useTheme } from 'styled-components/native'
import { METRIC_ENTRIES, resolveMeasurementEntry } from '@/app/measurement/entry'
import { useMeasurementAccess } from '@/app/measurement/useMeasurementAccess'
import type { MeasurementRouteParams, RootStackParamList } from '@/app/navigation/types'
import { measurementGuideSkipped } from '@/app/preferences'
import { AppText } from '@/shared/components/AppText'
import { ArrowRight, ChevronRight, X } from '@/shared/graphics'
import { historyMessages } from '../historyMessages'
import type { HistoryMetric } from '../historyModel'
import {
  ActionRow,
  ChoiceCard,
  ChoiceCopy,
  ChoiceHeader,
  ChoiceList,
  ChoiceSheet,
  CloseButton,
  CopyRow,
  QuickMeasureButton,
  Scrim,
} from './styles'

/** 快速检测入口属性。 */
export interface HistoryQuickMeasureProps {
  /** 当前展示的指标。 */
  metric: HistoryMetric
  /** 所在页面当前是否处于焦点态，失焦时自动关闭方式选择弹层。 */
  focused: boolean
}

/** 按当前指标呈现快速检测入口，统一经身份、模型目录门控与跳过偏好进入对应流程。 */
export function HistoryQuickMeasure({ metric, focused }: HistoryQuickMeasureProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const messages = useStore(historyMessages)
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const checkAccess = useMeasurementAccess()
  const [choiceVisible, setChoiceVisible] = useState(false)

  useEffect(() => {
    if (!focused) setChoiceVisible(false)
  }, [focused])

  const quickCopy: Record<HistoryMetric, { label: string; method: string }> = {
    bloodPressure: { label: messages.quickMeasureBloodPressure, method: messages.quickMethodChest },
    heartRate: { label: messages.quickMeasureHeartRate, method: messages.quickMethodHeart },
    respirationRate: { label: messages.quickMeasureRespirationRate, method: messages.quickMethodFingertip },
    oxygenSaturation: { label: messages.quickMeasureOxygenSaturation, method: messages.quickMethodFingertip },
    diabetesRisk: { label: messages.quickMeasureDiabetesRisk, method: messages.quickMethodFingertip },
  }

  /** 按入口配置检查认证与模型目录，通过后依据设备跳过偏好跳转准备页或检测页。 */
  async function startMeasurement(entry: MeasurementRouteParams) {
    setChoiceVisible(false)
    if (!await checkAccess(entry.method)) return
    const destination = resolveMeasurementEntry(entry, measurementGuideSkipped[entry.method].get())
    navigation.navigate(...destination)
  }

  /** 心率弹出面部／指尖二选一，其余指标直接进入对应部位流程。 */
  function handlePress() {
    if (metric === 'heartRate') {
      setChoiceVisible(true)
      return
    }
    void startMeasurement(METRIC_ENTRIES[metric])
  }

  const current = quickCopy[metric]

  return (
    <>
      <QuickMeasureButton
        accessibilityRole="button"
        accessibilityLabel={`${current.label}，${current.method}`}
        onPress={handlePress}
        style={({ pressed }) =>
          pressed ? { backgroundColor: theme.colors.brand.subtle } : undefined
        }
      >
        <CopyRow>
          <AppText variant="label" style={{ fontWeight: '600' }} numberOfLines={1}>
            {current.label}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {current.method}
          </AppText>
        </CopyRow>
        <ActionRow>
          <AppText
            style={{
              fontSize: 13,
              lineHeight: 18,
              fontWeight: '600',
              color: theme.colors.brand.action,
            }}
          >
            {messages.quickMeasureAction}
          </AppText>
          <ArrowRight size={14} color={theme.colors.brand.action} />
        </ActionRow>
      </QuickMeasureButton>

      <Modal
        visible={focused && choiceVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setChoiceVisible(false)}
      >
        <Scrim
          onPress={() => setChoiceVisible(false)}
          style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}
        >
          <ChoiceSheet onStartShouldSetResponder={() => true} accessibilityViewIsModal>
            <ChoiceHeader>
              <AppText variant="section" style={{ flex: 1 }}>
                {messages.heartRateMethodTitle}
              </AppText>
              <CloseButton
                accessibilityRole="button"
                accessibilityLabel={messages.close}
                onPress={() => setChoiceVisible(false)}
              >
                <X size={20} color={theme.colors.text.secondary} />
              </CloseButton>
            </ChoiceHeader>
            <AppText variant="caption" tone="secondary">
              {messages.heartRateMethodSubtitle}
            </AppText>
            <ChoiceList>
              <ChoiceCard
                accessibilityRole="button"
                onPress={() => void startMeasurement({ method: 'face', target: 'faceHeartRate' })}
                style={({ pressed }) =>
                  pressed
                    ? { backgroundColor: theme.colors.brand.subtle, borderColor: theme.colors.brand.primary }
                    : undefined
                }
              >
                <ChoiceCopy>
                  <AppText style={{ fontSize: 15, lineHeight: 22, fontWeight: '600' }}>
                    {messages.faceHeartRateChoiceTitle}
                  </AppText>
                  <AppText variant="caption" tone="muted">
                    {messages.faceHeartRateChoiceDesc}
                  </AppText>
                </ChoiceCopy>
                <ChevronRight size={16} color={theme.colors.brand.action} />
              </ChoiceCard>
              <ChoiceCard
                accessibilityRole="button"
                onPress={() => void startMeasurement({ method: 'fingertip', target: 'heartRate' })}
                style={({ pressed }) =>
                  pressed
                    ? { backgroundColor: theme.colors.brand.subtle, borderColor: theme.colors.brand.primary }
                    : undefined
                }
              >
                <ChoiceCopy>
                  <AppText style={{ fontSize: 15, lineHeight: 22, fontWeight: '600' }}>
                    {messages.fingertipHeartRateChoiceTitle}
                  </AppText>
                  <AppText variant="caption" tone="muted">
                    {messages.fingertipHeartRateChoiceDesc}
                  </AppText>
                </ChoiceCopy>
                <ChevronRight size={16} color={theme.colors.brand.action} />
              </ChoiceCard>
            </ChoiceList>
          </ChoiceSheet>
        </Scrim>
      </Modal>
    </>
  )
}
