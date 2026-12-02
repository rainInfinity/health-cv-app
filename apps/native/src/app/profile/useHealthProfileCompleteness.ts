/** 订阅当前已确认登录账号的本人健康资料查询，并派生五项基本体征完善度。 */

import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Rsp } from '@health-cv-app/cloud-client'

import { useAuthState } from '@/app/auth/useAuthState'
import { useAppServices } from '@/app/providers/AppProviders'
import {
  evaluateHealthProfileCompleteness,
  type HealthProfileCompleteness,
} from './healthProfileCompleteness'

/** 本人健康资料完善度订阅结果。 */
export interface HealthProfileCompletenessState {
  /** 当前是否处于已确认登录状态。 */
  isAuthenticated: boolean
  /** 当前认证代次；未登录或服务未就绪时为 null。 */
  sessionGeneration: number | null
  /** 服务端已返回的真实健康资料；未登录、加载中或拉取失败为 undefined。 */
  profile: Rsp.Users.MyProfile | undefined
  /** 仅在已登录且真实资料查询成功后返回五项完善度结果，加载中与失败为 null。 */
  completeness: HealthProfileCompleteness | null
}

const DISABLED_PROFILE_QUERY = {
  queryKey: ['server', 'disabled', 'profile'] as const,
  enabled: false,
  queryFn: async () => null as unknown as Rsp.Users.MyProfile,
}

/** 复用服务端资料查询缓存计算五项基本体征完善度；游客态不发起任何请求。 */
export function useHealthProfileCompleteness(): HealthProfileCompletenessState {
  const services = useAppServices()
  const authState = useAuthState()
  const isAuthenticated = authState.status === 'authenticated'

  // 仅在认证状态对象变化时读取代次与查询配置，避免退出清理缓存期间在渲染中触发同步写状态。
  const { sessionGeneration, profileOptions } = useMemo(() => {
    if (services == null || authState.status !== 'authenticated') {
      return {
        sessionGeneration: null,
        profileOptions: DISABLED_PROFILE_QUERY,
      }
    }
    return {
      sessionGeneration: services.auth.getSessionGeneration(),
      profileOptions: services.queries.profile(),
    }
  }, [authState, services])

  const profileQuery = useQuery(profileOptions)

  const profile = isAuthenticated && profileQuery.isSuccess ? profileQuery.data : undefined
  const completeness = useMemo(
    () => (profile !== undefined ? evaluateHealthProfileCompleteness(profile) : null),
    [profile],
  )

  return {
    isAuthenticated,
    sessionGeneration,
    profile,
    completeness,
  }
}
