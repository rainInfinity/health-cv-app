/** 统一渲染用户真实私有头像或默认线性头像，避免跨页重复图片裁切与回退逻辑。 */

import { ActivityIndicator, Image } from 'react-native'
import { useTheme } from 'styled-components/native'
import { UserRound } from '@/shared/graphics'
import { AvatarFrame } from './styles'

/** 圆形头像组件属性。 */
export interface UserAvatarProps {
  /** 仅存于内存的头像 data URI；为空时展示默认线性头像。 */
  uri: string | null
  /** 头像直径（dp），如「我的」页 76 dp、个人资料主头像 104 dp。 */
  size: number
  /** 是否呈现白环与柔和投影的主头像样式。 */
  hero?: boolean
  /** 恢复会话等场景下展示加载圈。 */
  loading?: boolean
}

/** 渲染圆形头像；有鉴权图片时等比裁切填满，否则回退为品牌浅底默认人像。 */
export function UserAvatar({ uri, size, hero = false, loading = false }: UserAvatarProps) {
  const theme = useTheme()
  const innerSize = hero ? Math.max(0, size - 8) : size
  const iconSize = Math.round(innerSize * 0.45)

  return (
    <AvatarFrame
      $size={size}
      $hero={hero}
      $hasImage={Boolean(uri)}
      style={hero ? theme.surfaceElevation.raised : undefined}
    >
      {loading ? (
        <ActivityIndicator color={theme.colors.feedback.loading} />
      ) : uri ? (
        <Image
          source={{ uri }}
          style={{ width: innerSize, height: innerSize, borderRadius: innerSize / 2 }}
          resizeMode="cover"
        />
      ) : (
        <UserRound size={iconSize} color={theme.colors.brand.action} strokeWidth={1.9} />
      )}
    </AvatarFrame>
  )
}
