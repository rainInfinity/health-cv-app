/** 提供个人资料三页对齐 design-demo 的矢量图标、预设头像配置与本地上传文件解析。 */

import { Image, type ImageSourcePropType } from 'react-native'
import { Dirs, FileSystem } from 'react-native-file-access'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import type { Req } from '@health-cv-app/cloud-client'

/** 预设头像配色标识。 */
export type AvatarPresetTone = 'teal' | 'mint' | 'blue' | 'rose'

/** 头像抽屉中单个预设项配置。 */
export interface AvatarPresetItem {
  /** 预设唯一标识；default 表示调用 DELETE 恢复默认头像。 */
  id: 'default' | 'mint' | 'sky' | 'rose' | 'leaf' | 'sun' | 'moon'
  /** 显示名称。 */
  label: string
  /** 预览圆形底色与线条色标识。 */
  tone: AvatarPresetTone
  /** 非默认预设对应的 512×512 PNG 静态资源模块。 */
  asset?: ImageSourcePropType
}

/** 与 design-demo 保持一致的 7 项头像预设（与末项自定义组成两行四列）。 */
export const AVATAR_PRESETS: readonly AvatarPresetItem[] = [
  { id: 'default', label: '默认头像', tone: 'teal' },
  { id: 'mint', label: '清风', tone: 'mint', asset: require('../../../../assets/avatars/mint.png') },
  { id: 'sky', label: '微澜', tone: 'blue', asset: require('../../../../assets/avatars/sky.png') },
  { id: 'rose', label: '暖心', tone: 'rose', asset: require('../../../../assets/avatars/rose.png') },
  { id: 'leaf', label: '翠叶', tone: 'mint', asset: require('../../../../assets/avatars/leaf.png') },
  { id: 'sun', label: '晴光', tone: 'teal', asset: require('../../../../assets/avatars/sun.png') },
  { id: 'moon', label: '星月', tone: 'blue', asset: require('../../../../assets/avatars/moon.png') },
] as const

/** 按预设配色返回底色与前景色，与 design-demo CSS color-mix 精确对应。 */
export function resolveAvatarToneColors(tone: AvatarPresetTone): { background: string; foreground: string } {
  switch (tone) {
    case 'mint':
      return { background: '#D9F5EE', foreground: '#087D83' }
    case 'blue':
      return { background: '#E2EBF0', foreground: '#2E6F91' }
    case 'rose':
      return { background: '#FAE8ED', foreground: '#DD5D7D' }
    case 'teal':
    default:
      return { background: '#E5F7F6', foreground: '#087D83' }
  }
}

/** 将静态打包的预设 PNG 解析为可供 multipart 上传的本地文件引用，兼容 Debug、Release 与热更新包。 */
export async function resolvePresetAvatarFile(
  preset: AvatarPresetItem,
): Promise<Req.Users.AvatarFileReference> {
  if (!preset.asset) {
    throw new Error('默认头像无需上传文件')
  }
  const resolved = Image.resolveAssetSource(preset.asset)
  const uri = resolved?.uri
  if (!uri) {
    throw new Error('无法解析预设头像资源')
  }

  const fileName = `${preset.id}.png`
  if (uri.startsWith('file://') || uri.startsWith('/')) {
    return { uri, name: fileName, type: 'image/png' }
  }

  const targetPath = `${Dirs.CacheDir}/avatar-preset-${preset.id}.png`
  if (uri.startsWith('http://') || uri.startsWith('https://')) {
    await FileSystem.fetch(uri, { path: targetPath })
    return { uri: `file://${targetPath}`, name: fileName, type: 'image/png' }
  }

  await FileSystem.cpAsset(`drawable/${uri}`, targetPath, 'resource')
  return { uri: `file://${targetPath}`, name: fileName, type: 'image/png' }
}

/** 渲染预设头像抽屉中的线性图形（与 512×512 PNG 导出源完全同源）。 */
export function AvatarPresetGraphic({
  id,
  size = 26,
  color,
}: {
  id: AvatarPresetItem['id'] | 'custom'
  size?: number
  color: string
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
    >
      {id === 'default' && (
        <>
          <Circle cx={12} cy={8} r={4} />
          <Path d="M4 21v-2a8 8 0 0 1 16 0v2" />
        </>
      )}
      {id === 'mint' && (
        <>
          <Circle cx={12} cy={12} r={9} />
          <Path d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2" />
          <Circle cx={9} cy={10} r={1} fill={color} stroke="none" />
          <Circle cx={15} cy={10} r={1} fill={color} stroke="none" />
        </>
      )}
      {id === 'sky' && (
        <>
          <Path d="M12 3.5C8.5 8 6 11.2 6 14.2a6 6 0 0 0 12 0C18 11.2 15.5 8 12 3.5Z" />
          <Path d="M9.5 15a2.5 2.5 0 0 0 2.5 2" />
        </>
      )}
      {id === 'rose' && (
        <Path d="M20.4 6.2a4.8 4.8 0 0 0-6.8 0L12 7.8l-1.6-1.6a4.8 4.8 0 0 0-6.8 6.8l1.6 1.6L12 21l6.8-6.4 1.6-1.6a4.8 4.8 0 0 0 0-6.8Z" />
      )}
      {id === 'leaf' && (
        <>
          <Path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
          <Path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
        </>
      )}
      {id === 'sun' && (
        <>
          <Circle cx={12} cy={12} r={4} />
          <Path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </>
      )}
      {id === 'moon' && <Path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />}
      {id === 'custom' && (
        <>
          <Path d="M12 16V4m0 0-4 4m4-4 4 4" />
          <Path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </>
      )}
    </Svg>
  )
}

/** 复用 design-demo 原始性别圆徽路径，供个人资料展示与单选卡片共用。 */
export function GenderSymbolIcon({
  kind,
  size = 20,
  color,
  surfaceColor = '#FFFFFF',
}: {
  kind: 'male' | 'female'
  size?: number
  color: string
  surfaceColor?: string
}) {
  if (kind === 'male') {
    return (
      <Svg width={size} height={size} viewBox="0 0 1024 1024" accessible={false}>
        <Circle cx={512} cy={512} r={456} fill={surfaceColor} />
        <Path
          d="M346.8 455.6a169.96 169.96 0 1 0 240.4 240.4c66.4-66.4 66.4-174 0-240.4s-174-66-240.4 0z"
          fill={color}
        />
        <Path
          d="M512 32C246.8 32 32 246.8 32 512s214.8 480 480 480 480-214.8 480-480S777.2 32 512 32z m267.6 421.2c0 16.4-13.6 30-30 30s-30-13.6-30-30V365.6l-71.2 71.2c30.8 40 48.4 88 48.4 139.2 0 61.6-24 119.2-67.2 162.8-44.8 44.8-103.6 67.2-162.8 67.2s-117.6-22.4-162.8-67.2c-43.6-43.6-67.2-101.2-67.2-162.8s24-119.2 67.2-162.8 101.2-67.2 162.8-67.2c51.2 0 99.6 17.6 139.2 48.4l71.2-71.2h-87.6c-16.4 0-30-13.6-30-30s13.6-30 30-30h156c18.8 0 34 15.2 34 34v156z"
          fill={color}
        />
      </Svg>
    )
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024" accessible={false}>
      <Circle cx={512} cy={512} r={456} fill={surfaceColor} />
      <Path
        d="M512 40c260.672 0 472 211.328 472 472S772.672 984 512 984 40 772.672 40 512 251.328 40 512 40z m-104 535.456l-34.08 34.048-81.792-81.824-1.216-1.216a28.864 28.864 0 0 0-39.584 42.016l81.76 81.76-81.6 81.728a28.896 28.896 0 0 0 40.832 40.832l81.6-81.664 81.504 81.504 1.216 1.216a28.864 28.864 0 0 0 39.584-42.016l-81.472-81.504 34.08-34.08a207.744 207.744 0 0 0 250.272-0.16c91.616-69.184 109.792-199.552 40.64-291.168s-199.488-109.824-291.072-40.64a207.936 207.936 0 0 0-40.64 291.168z m59.744-19.136c-58.624-58.624-58.624-153.696-0.032-212.352s153.664-58.656 212.288-0.032c58.624 58.624 58.624 153.696 0.032 212.352s-153.664 58.656-212.288 0.032z"
        fill={color}
      />
    </Svg>
  )
}

/** 个人资料条目使用的统一 24×24 线性图标。 */
export type ProfileFieldIconName =
  | 'account'
  | 'lock'
  | 'badge'
  | 'gender'
  | 'calendar'
  | 'ruler'
  | 'scale'
  | 'heart'
  | 'droplet'
  | 'note'
  | 'edit'
  | 'camera'
  | 'info'
  | 'check'
  | 'clipboard'
  | 'alert'

/** 渲染个人资料分组行、编辑入口与提示条的线性图标。 */
export function ProfileFieldIcon({
  name,
  size = 17,
  color,
}: {
  name: ProfileFieldIconName
  size?: number
  color: string
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
    >
      {name === 'account' && (
        <>
          <Circle cx={12} cy={8} r={4} />
          <Path d="M5 20v-1a7 7 0 0 1 14 0v1" />
        </>
      )}
      {name === 'lock' && (
        <>
          <Rect x={5} y={11} width={14} height={9} rx={2} />
          <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </>
      )}
      {name === 'badge' && (
        <>
          <Rect x={3} y={5} width={18} height={14} rx={2.5} />
          <Circle cx={9} cy={11} r={2} />
          <Path d="M6.5 15.5c.8-1 1.6-1.5 2.5-1.5s1.7.5 2.5 1.5M14 10h4M14 14h3" />
        </>
      )}
      {name === 'gender' && (
        <>
          <Circle cx={10} cy={14} r={4.5} />
          <Path d="m13.5 10.5 5-5M14.5 5.5h4v4" />
        </>
      )}
      {name === 'calendar' && (
        <>
          <Rect x={3} y={5} width={18} height={16} rx={3} />
          <Path d="M16 3v4M8 3v4M3 10h18" />
        </>
      )}
      {name === 'ruler' && <Path d="M16 3v18M8 3h8v18H8zM8 8h3M8 12h4M8 16h3" />}
      {name === 'scale' && (
        <>
          <Rect x={4} y={4} width={16} height={16} rx={4} />
          <Path d="M8.5 11a4.5 4.5 0 0 1 7 0l-3.5 4-3.5-4Z" />
        </>
      )}
      {name === 'heart' && (
        <Path d="M19.5 6.8a4.6 4.6 0 0 0-6.5 0L12 7.8l-1-1a4.6 4.6 0 0 0-6.5 6.5L12 20.5l7.5-7.2a4.6 4.6 0 0 0 0-6.5Z" />
      )}
      {name === 'droplet' && (
        <Path d="M12 3.5C8.5 8 6 11.2 6 14.2a6 6 0 0 0 12 0C18 11.2 15.5 8 12 3.5Z" />
      )}
      {name === 'note' && (
        <>
          <Path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
          <Path d="M14 3v6h6M8 13h8M8 17h5" />
        </>
      )}
      {name === 'edit' && (
        <>
          <Path d="M12 20h9" />
          <Path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
        </>
      )}
      {name === 'camera' && (
        <>
          <Path d="M4 8h3l1.5-2h7L17 8h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z" />
          <Circle cx={12} cy={14} r={3} />
        </>
      )}
      {name === 'info' && (
        <>
          <Circle cx={12} cy={12} r={9} />
          <Path d="M12 11v5" />
          <Circle cx={12} cy={8} r={0.8} fill={color} stroke="none" />
        </>
      )}
      {name === 'check' && <Path d="m5 12 4.5 4.5L19 7" />}
      {name === 'clipboard' && (
        <>
          <Rect x={5} y={4} width={14} height={17} rx={2.5} />
          <Path d="M9 4V3h6v1M9 11h6M9 15h4" />
        </>
      )}
      {name === 'alert' && (
        <>
          <Circle cx={12} cy={12} r={9} />
          <Path d="M12 8v4.5" />
          <Circle cx={12} cy={16} r={0.8} fill={color} stroke="none" />
        </>
      )}
    </Svg>
  )
}
