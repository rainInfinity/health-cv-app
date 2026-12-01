/** 提供与 React Native 解耦的历史反馈分页状态控制器，支持按需展开、去重追加与会话重置。 */

import type { Req, Rsp } from '@health-cv-app/cloud-client'

import { mergeFeedbackPages, prependCreatedFeedback } from './feedbackValidation'

/** 每页拉取的历史反馈条数。 */
export const FEEDBACK_HISTORY_PAGE_SIZE = 10

/** 历史反馈区受控展示状态。 */
export interface FeedbackHistoryState {
  /** 历史反馈折叠区是否展开；默认收起。 */
  expanded: boolean
  /** 当前已加载并按 feedbackId 去重的反馈列表（按时间倒序）。 */
  items: Rsp.Feedbacks.FeedbackDetail[]
  /** 服务端反馈总条数；未完成首次加载时为 null。 */
  total: number | null
  /** 是否已完成过当前会话的首次服务端加载。 */
  hasLoaded: boolean
  /** 首次展开加载中状态。 */
  loading: boolean
  /** 触底／点击加载下一页中状态。 */
  loadingMore: boolean
  /** 最近一次加载或加载更多是否失败。 */
  error: boolean
}

/** 历史反馈控制器的外部数据读取与会话状态依赖。 */
export interface FeedbackHistoryLoader {
  /** 拉取单页历史反馈；调用方负责走认证门控。 */
  fetchPage(params: Req.Feedbacks.FeedbackListParams): Promise<Rsp.Feedbacks.FeedbackPage>
  /** 当前是否处于已确认登录状态。 */
  isAuthenticated(): boolean
}

/** 独立可测的历史反馈状态控制器，用于驱动 Hook 与单元测试。 */
export interface FeedbackHistoryController {
  /** 读取当前只读状态快照。 */
  getState(): FeedbackHistoryState
  /** 订阅状态变更，返回取消订阅函数。 */
  subscribe(listener: () => void): () => void
  /** 切换历史反馈展开／收起；首次展开时触发第 1 页拉取。 */
  toggleExpanded(): Promise<void>
  /** 加载下一页历史反馈；展开态且仍有更多记录时生效，防并发重复触发。 */
  loadMore(): Promise<void>
  /** 失败后重试首次加载或当前下一页加载。 */
  retry(): Promise<void>
  /** 将刚提交成功的反馈置顶插入列表并同步计数。 */
  prependCreated(created: Rsp.Feedbacks.FeedbackDetail): void
  /** 退出登录或切换会话代次时立即清空历史并阻断在途迟到响应。 */
  reset(): void
}

/** 构造历史反馈默认初始状态（默认收起、未加载）。 */
export function createInitialFeedbackHistoryState(): FeedbackHistoryState {
  return {
    expanded: false,
    items: [],
    total: null,
    hasLoaded: false,
    loading: false,
    loadingMore: false,
    error: false,
  }
}

/** 创建支持折叠按需加载、分页去重、提交置顶和认证切换阻断的历史反馈控制器。 */
export function createFeedbackHistoryController(
  loader: FeedbackHistoryLoader,
  pageSize = FEEDBACK_HISTORY_PAGE_SIZE,
): FeedbackHistoryController {
  let state = createInitialFeedbackHistoryState()
  let nextOffset = 0
  let requestSequence = 0
  let inFlight = false
  const listeners = new Set<() => void>()

  const emit = (next: FeedbackHistoryState) => {
    state = next
    for (const listener of listeners) listener()
  }

  /** 按当前分页偏移拉取第 1 页或下一页，并防止过期请求写回。 */
  const fetchPageInternal = async (isInitial: boolean): Promise<void> => {
    if (!loader.isAuthenticated() || inFlight) return
    const offset = isInitial ? 0 : nextOffset
    if (!isInitial && state.total != null && state.items.length >= state.total) {
      return
    }
    inFlight = true
    const seq = ++requestSequence
    emit({
      ...state,
      loading: isInitial,
      loadingMore: !isInitial,
      error: false,
    })
    try {
      const page = await loader.fetchPage({ offset, limit: pageSize })
      if (seq !== requestSequence || !loader.isAuthenticated()) return
      const nextItems = isInitial
        ? mergeFeedbackPages([], page.items)
        : mergeFeedbackPages(state.items, page.items)
      nextOffset = page.offset + page.items.length
      emit({
        ...state,
        items: nextItems,
        total: page.total,
        hasLoaded: true,
        loading: false,
        loadingMore: false,
        error: false,
      })
    } catch {
      if (seq !== requestSequence || !loader.isAuthenticated()) return
      emit({
        ...state,
        loading: false,
        loadingMore: false,
        error: true,
      })
    } finally {
      if (seq === requestSequence) {
        inFlight = false
      }
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async toggleExpanded() {
      const nextExpanded = !state.expanded
      emit({ ...state, expanded: nextExpanded })
      if (nextExpanded && !state.hasLoaded && !inFlight && loader.isAuthenticated()) {
        await fetchPageInternal(true)
      }
    },
    async loadMore() {
      if (!state.expanded || !state.hasLoaded || inFlight || !loader.isAuthenticated()) return
      if (state.total == null || state.items.length >= state.total) return
      await fetchPageInternal(false)
    },
    async retry() {
      if (!state.expanded || inFlight || !loader.isAuthenticated()) return
      await fetchPageInternal(!state.hasLoaded)
    },
    prependCreated(created) {
      if (!loader.isAuthenticated()) return
      const existed = state.items.some((item) => item.feedbackId === created.feedbackId)
      const nextItems = prependCreatedFeedback(state.items, created)
      if (state.hasLoaded) {
        const nextTotal = state.total == null
          ? nextItems.length
          : Math.max(existed ? state.total : state.total + 1, nextItems.length)
        if (!existed) {
          nextOffset += 1
        }
        emit({
          ...state,
          items: nextItems,
          total: nextTotal,
        })
      } else {
        // 首次展开前先置顶新提交记录；首次展开时仍会向服务端拉取完整第 1 页。
        emit({
          ...state,
          items: nextItems,
        })
      }
    },
    reset() {
      requestSequence += 1
      inFlight = false
      nextOffset = 0
      emit(createInitialFeedbackHistoryState())
    },
  }
}
