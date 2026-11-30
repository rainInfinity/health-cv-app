/** 区分采集预览、同步确认与最终心率，未确认时不沿用本地均值。 */
import type { RPPGSyncView } from './syncResults'

/** 状态与说明使用面部页面现有资源命名空间。 */
export type RPPGCompletionTextKey =
  | 'syncReadFailed' | 'syncReadFailedHint' | 'synced' | 'syncedHint'
  | 'noSignal' | 'noSignalHint' | 'resultFailed' | 'resultFailedHint'
  | 'syncing' | 'syncingHint' | 'submitted' | 'submittedHint'
  | 'createUnknown' | 'createUnknownHint' | 'syncFailed' | 'syncFailedHint'
  | 'syncPending' | 'syncPendingHint'

/** 正常结束区域的文案和读数；不存在有效终态时读数始终为空。 */
export interface RPPGCompletionPresentation {
  /** 状态标签。 */
  status: RPPGCompletionTextKey
  /** 状态辅助说明。 */
  hint: RPPGCompletionTextKey
  /** 关联任务的有效最终心率，原精度。 */
  hr: number | null
  /** 只允许重新读取原任务或持久项，不重传。 */
  canRefresh: boolean
}

/** 使用原生持久阶段和真实查询结论，不把提交当有效心率。 */
export function presentRPPGCompletion(view: RPPGSyncView | null, readFailed: boolean): RPPGCompletionPresentation {
  if (readFailed || view?.queryFailed) return { status: 'syncReadFailed', hint: 'syncReadFailedHint', hr: null, canRefresh: true }
  const result = view?.result
  if (result?.state === 'succeeded') return { status: 'synced', hint: 'syncedHint', hr: result.hr, canRefresh: false }
  if (result?.state === 'no_signal') return { status: 'noSignal', hint: 'noSignalHint', hr: null, canRefresh: false }
  if (result?.state === 'failed') return { status: 'resultFailed', hint: 'resultFailedHint', hr: null, canRefresh: false }
  if (result?.state === 'unavailable') return { status: 'syncReadFailed', hint: 'syncReadFailedHint', hr: null, canRefresh: true }
  switch (view?.record.phase) {
    case 'creating': case 'uploading': case 'submitting':
      return { status: 'syncing', hint: 'syncingHint', hr: null, canRefresh: false }
    case 'submitted': case 'terminal':
      return { status: 'submitted', hint: 'submittedHint', hr: null, canRefresh: false }
    case 'create_unknown':
      return { status: 'createUnknown', hint: 'createUnknownHint', hr: null, canRefresh: false }
    case 'error':
      return { status: 'syncFailed', hint: 'syncFailedHint', hr: null, canRefresh: false }
    default:
      return { status: 'syncPending', hint: 'syncPendingHint', hr: null, canRefresh: false }
  }
}
