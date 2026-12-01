/** 仅订阅当前筛选、页码与认证代次的单页历史记录查询，不整段拉取全区间。 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { QueryObserver, type QueryObserverResult } from '@tanstack/react-query'
import type { Rsp } from '@health-cv-app/cloud-client'
import { useAuthState } from '@/app/auth/useAuthState'
import { useAppServices } from '@/app/providers/AppProviders'
import {
  HISTORY_RECORDS_PAGE_SIZE,
  isValidHistoryRange,
} from '../historyModel'
import type { HistoryMetric, HistoryRange } from '../historyModel'

/** 按单页 offset/limit 读取当前区间健康记录，加载、离线暂停与失败均隐藏旧页数据。 */
export function useHistoryRecordsPage(
  metric: HistoryMetric,
  range: HistoryRange,
  page: number,
  focused: boolean,
) {
  const services = useAppServices()
  const auth = useAuthState()
  const offset = Math.max(0, (page - 1) * HISTORY_RECORDS_PAGE_SIZE)
  const validRange = isValidHistoryRange(range)
  const options = services?.queries.measurementHistoryPage({
    metric,
    from: range.from,
    to: range.to,
    offset,
    limit: HISTORY_RECORDS_PAGE_SIZE,
  })
  const key = JSON.stringify(options?.queryKey)
  const observerRef = useRef<QueryObserver<Rsp.Measurements.MeasurementPage> | null>(null)
  const [snapshot, setSnapshot] = useState<{
    key: string | undefined
    result: QueryObserverResult<Rsp.Measurements.MeasurementPage>
  } | null>(null)

  useEffect(() => {
    if (!services) return
    const queryOptions = services.queries.measurementHistoryPage({
      metric,
      from: range.from,
      to: range.to,
      offset,
      limit: HISTORY_RECORDS_PAGE_SIZE,
    })
    const observer = new QueryObserver<Rsp.Measurements.MeasurementPage>(services.queryClient, {
      ...queryOptions,
      enabled: queryOptions.enabled && focused && validRange,
    })
    observerRef.current = observer
    const publish = () => setSnapshot({ key, result: observer.getCurrentResult() })
    const unsubscribe = observer.subscribe(publish)
    publish()
    return () => {
      unsubscribe()
      observer.destroy()
      if (observerRef.current === observer) observerRef.current = null
    }
  }, [services, key, focused, validRange, metric, range.from, range.to, offset])

  const refresh = useCallback(() => {
    void observerRef.current?.refetch()
  }, [])

  const result = snapshot && snapshot.key === key && auth.status === 'authenticated'
    ? snapshot.result
    : undefined
  const fetching = result
    ? result.isFetching || result.isPaused
    : auth.status === 'authenticated' && services !== null && validRange
  const error = result?.error ?? (services ? null : new Error('云端服务未配置'))

  return {
    data: fetching || result?.isError ? undefined : result?.data,
    error,
    fetching,
    refresh,
  }
}
