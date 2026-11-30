/** 只读取关联 RPPG 任务顶层结果，不借用接触式报告、评分或输出文件。 */
import type { Rsp } from '@health-cv-app/cloud-client'
import type { RPPGSyncRecord } from '@health-cv-app/cloud-sync'

/** 面部结果只保留展示所需的真实结论，失败不含替代读数。 */
export type RPPGTaskResult =
  | { state: 'pending' | 'no_signal' | 'failed' | 'unavailable'; hr: null }
  | { state: 'succeeded'; hr: number }

/** 任务来源、会话与采集属性须同时匹配原生持久项才采用最终读数。 */
export function adaptRPPGResult(task: Rsp.Tasks.TaskDetail, record: RPPGSyncRecord): RPPGTaskResult {
  const unavailable: RPPGTaskResult = { state: 'unavailable', hr: null }
  if (task.taskId !== record.taskId || task.isExample !== false || task.modelCode !== `rppg.${record.source}.offline.hr`) return unavailable
  if (task.status === 'SUBMITTED' || task.status === 'RUNNING') return { state: 'pending', hr: null }
  if (task.status === 'FAILED') {
    return { state: task.failureCode === 'INFERENCE.QUALITY_REJECTED' && task.qualityFailure?.reason === 'NO_VALID_SIGNAL' ? 'no_signal' : 'failed', hr: null }
  }
  if (task.status !== 'SUCCEEDED') return unavailable
  const result = task.result
  const measurement = task.measurement
  if (!result || result.sessionId !== record.sessionId || result.source !== record.source ||
      measurement?.captureMethod !== 'face' || measurement.captureMode !== record.source || measurement.durationMs !== record.durationMs ||
      typeof result.hr !== 'number' || !Number.isFinite(result.hr) ||
      typeof result.validWindowCount !== 'number' || !Number.isSafeInteger(result.validWindowCount) || result.validWindowCount < 1 ||
      typeof result.algorithmVersion !== 'string' || !result.algorithmVersion || typeof result.configVersion !== 'string' || !result.configVersion ||
      (result.termination !== 'target_duration' && result.termination !== 'observation_timeout') || result.signalStatus !== 'valid_heart_rate') return unavailable
  return { state: 'succeeded', hr: result.hr }
}
