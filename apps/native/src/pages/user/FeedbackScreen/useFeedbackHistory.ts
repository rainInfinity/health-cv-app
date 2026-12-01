/** 在 React 组件中消费历史反馈折叠分页状态，并在退出登录或会话切换时自动清空。 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Rsp } from '@health-cv-app/cloud-client'

import { useAuthState } from '@/app/auth/useAuthState'
import { useAppServices } from '@/app/providers/AppProviders'

import {
  createFeedbackHistoryController,
  type FeedbackHistoryController,
  type FeedbackHistoryState,
} from './feedbackHistoryController'

export {
  createFeedbackHistoryController,
  createInitialFeedbackHistoryState,
  FEEDBACK_HISTORY_PAGE_SIZE,
} from './feedbackHistoryController'
export type {
  FeedbackHistoryController,
  FeedbackHistoryLoader,
  FeedbackHistoryState,
} from './feedbackHistoryController'

/** 管理意见反馈页的历史记录折叠展开、分页去重加载、提交置顶与认证隔离清理。 */
export function useFeedbackHistory() {
  const services = useAppServices()
  const auth = useAuthState()
  const isAuthenticated = auth.status === 'authenticated' && services != null
  const sessionKey = isAuthenticated && services != null
    ? `${auth.userId}:${services.auth.getSessionGeneration()}`
    : 'anonymous'

  const servicesRef = useRef(services)
  const isAuthenticatedRef = useRef(isAuthenticated)
  servicesRef.current = services
  isAuthenticatedRef.current = isAuthenticated

  const controllerRef = useRef<FeedbackHistoryController | null>(null)
  if (controllerRef.current == null) {
    controllerRef.current = createFeedbackHistoryController({
      isAuthenticated: () => isAuthenticatedRef.current,
      fetchPage: async (params) => {
        const currentServices = servicesRef.current
        if (currentServices == null) {
          throw new Error('feedback-service-unavailable')
        }
        const query = currentServices.queries.feedbacks(params)
        return currentServices.queryClient.fetchQuery({
          ...query,
          staleTime: 0,
        })
      },
    })
  }

  const [state, setState] = useState<FeedbackHistoryState>(() => controllerRef.current!.getState())

  useEffect(() => {
    const controller = controllerRef.current!
    setState(controller.getState())
    return controller.subscribe(() => {
      setState(controller.getState())
    })
  }, [])

  const previousSessionKeyRef = useRef(sessionKey)
  useEffect(() => {
    if (previousSessionKeyRef.current !== sessionKey) {
      previousSessionKeyRef.current = sessionKey
      controllerRef.current?.reset()
    } else if (!isAuthenticated) {
      controllerRef.current?.reset()
    }
  }, [isAuthenticated, sessionKey])

  useEffect(() => () => {
    controllerRef.current?.reset()
  }, [])

  const toggleExpanded = useCallback(() => {
    void controllerRef.current?.toggleExpanded()
  }, [])

  const loadMore = useCallback(() => {
    void controllerRef.current?.loadMore()
  }, [])

  const retry = useCallback(() => {
    void controllerRef.current?.retry()
  }, [])

  const prependCreated = useCallback((created: Rsp.Feedbacks.FeedbackDetail) => {
    controllerRef.current?.prependCreated(created)
  }, [])

  return {
    ...state,
    toggleExpanded,
    loadMore,
    retry,
    prependCreated,
  }
}
