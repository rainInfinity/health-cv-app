/** 圆形头像容器样式，支持 76 dp 账户头、104 dp 资料主头像与抽屉预览尺寸。 */

import styled from 'styled-components/native'

export const AvatarFrame = styled.View<{ $size: number; $hero: boolean; $hasImage: boolean }>`
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  border-radius: ${({ $size }) => $size / 2}px;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background-color: ${({ theme, $hasImage }) =>
    $hasImage ? theme.colors.surface.subtle : theme.colors.brand.subtle};
  border-width: ${({ $hero }) => ($hero ? 4 : 0)}px;
  border-color: ${({ theme }) => theme.colors.surface.default};
`
