/** 提供个人资料三页共用的浅灰画布、顶部浅青柔和底纹与居中返回顶栏。 */

import type { ReactNode } from 'react'
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import { SafeAreaView } from 'react-native-safe-area-context'
import styled, { useTheme } from 'styled-components/native'
import { AppText } from '@/shared/components/AppText'

const ShellRoot = styled(SafeAreaView)`
  flex: 1;
  background-color: ${({ theme }) => theme.colors.surface.canvas};
`

const TopGlow = styled.View`
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 148px;
`

const TopBar = styled.View`
  height: 52px;
  padding-horizontal: 12px;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
`

const BackButton = styled.Pressable`
  width: 48px;
  height: 48px;
  align-items: center;
  justify-content: center;
`

const TopBarSpacer = styled.View`
  width: 48px;
  height: 48px;
`

/** 个人资料子页共享壳组件属性。 */
export interface ProfilePageShellProps {
  /** 顶部居中标题。 */
  title: string
  /** 返回按钮无障碍标签。 */
  backLabel: string
  /** 点击返回回调。 */
  onBack: () => void
  /** 页面主体内容。 */
  children: ReactNode
}

/** 渲染个人资料三页统一的去卡片化开放平铺页面壳。 */
export function ProfilePageShell({ title, backLabel, onBack, children }: ProfilePageShellProps) {
  const theme = useTheme()

  return (
    <ShellRoot edges={['top', 'left', 'right']}>
      <TopGlow pointerEvents="none" accessible={false}>
        <Svg width="100%" height="100%" viewBox="0 0 100 148" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="profileTopGlow" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={theme.colors.brand.subtle} stopOpacity="0.55" />
              <Stop offset="1" stopColor={theme.colors.surface.canvas} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={100} height={148} fill="url(#profileTopGlow)" />
        </Svg>
      </TopGlow>

      <TopBar>
        <BackButton onPress={onBack} accessibilityRole="button" accessibilityLabel={backLabel}>
          <Svg
            width={22}
            height={22}
            viewBox="0 0 24 24"
            fill="none"
            stroke={theme.colors.text.primary}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            accessible={false}
          >
            <Path d="m15 18-6-6 6-6" />
          </Svg>
        </BackButton>
        <AppText variant="section" accessibilityRole="header" style={{ fontWeight: '600' }}>
          {title}
        </AppText>
        <TopBarSpacer accessible={false} />
      </TopBar>

      {children}
    </ShellRoot>
  )
}
