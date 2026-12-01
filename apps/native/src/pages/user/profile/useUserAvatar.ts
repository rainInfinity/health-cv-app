/** 组合当前认证代次的本人账号、私有头像与健康资料查询。 */

import { useQuery } from '@tanstack/react-query'
import type { Rsp } from '@health-cv-app/cloud-client'

import { useAuthState } from '@/app/auth/useAuthState'
import { useAppServices } from '@/app/providers/AppProviders'

/** 聚合本人账号、鉴权私有头像与健康资料的只读状态。 */
export interface UserAvatarState {
  /** 当前认证账号摘要；未登录或尚未拉取时为 undefined。 */
  me: Rsp.Users.UserAccount | undefined
  /** 当前健康资料；未登录或尚未拉取时为 undefined。 */
  profile: Rsp.Users.MyProfile | undefined
  /** 仅存于内存的私有头像 data URI；无头像、404 或未登录时为 null。 */
  avatarUri: string | null
  /** 是否正在首次读取账号或私有头像。 */
  isAvatarLoading: boolean
}

const DISABLED_ME_QUERY = {
  queryKey: ['server', 'disabled', 'me'] as const,
  enabled: false,
  queryFn: async () => null as unknown as Rsp.Users.UserAccount,
}

const DISABLED_AVATAR_QUERY = {
  queryKey: ['server', 'disabled', 'avatar'] as const,
  enabled: false,
  queryFn: async () => null as string | null,
}

const DISABLED_PROFILE_QUERY = {
  queryKey: ['server', 'disabled', 'profile'] as const,
  enabled: false,
  queryFn: async () => null as unknown as Rsp.Users.MyProfile,
}

/** 读取当前已确认认证账号的头像与健康资料，未登录时保持空态且不发起请求。 */
export function useUserAvatar(): UserAvatarState {
  const services = useAppServices()
  const authState = useAuthState()
  const isAuthenticated = authState.status === 'authenticated'

  const meOptions = services != null && isAuthenticated ? services.queries.me() : DISABLED_ME_QUERY
  const meQuery = useQuery(meOptions)

  const hasAvatar = Boolean(meQuery.data?.avatarUrl)
  const avatarOptions =
    services != null && isAuthenticated
      ? services.queries.avatar(hasAvatar)
      : DISABLED_AVATAR_QUERY
  const avatarQuery = useQuery(avatarOptions)

  const profileOptions =
    services != null && isAuthenticated ? services.queries.profile() : DISABLED_PROFILE_QUERY
  const profileQuery = useQuery(profileOptions)

  if (!isAuthenticated) {
    return {
      me: undefined,
      profile: undefined,
      avatarUri: null,
      isAvatarLoading: false,
    }
  }

  return {
    me: meQuery.data,
    profile: profileQuery.data,
    avatarUri: hasAvatar ? (avatarQuery.data ?? null) : null,
    isAvatarLoading: meQuery.isPending || (hasAvatar && avatarQuery.isPending),
  }
}
