/** 定义用户协议与隐私政策阅读页共用的平铺文档布局样式。 */

import styled from 'styled-components/native'

export const DocBody = styled.View`
  gap: 14px;
  padding-top: 8px;
  padding-bottom: 32px;
`

export const DocHero = styled.View`
  align-items: center;
  padding: 12px 20px 2px;
`

export const DocBadge = styled.View`
  padding: 2px 10px;
  border-radius: ${({ theme }) => theme.radius.pill}px;
  background-color: ${({ theme }) => theme.colors.brand.subtle};
`

export const NoticeBanner = styled.View`
  margin-horizontal: 20px;
  padding: 10px 14px;
  border-radius: 12px;
  background-color: ${({ theme }) => theme.colors.brand.subtle};
  flex-direction: row;
  align-items: flex-start;
  gap: 8px;
`

export const NoticeIconWrap = styled.View`
  padding-top: 2px;
`

export const FlatGroup = styled.View`
  flex-direction: column;
`

export const GroupTitleWrap = styled.View`
  padding-horizontal: 20px;
  padding-bottom: 8px;
`

export const FlatSection = styled.View`
  background-color: ${({ theme }) => theme.colors.surface.default};
  border-top-width: 1px;
  border-bottom-width: 1px;
  border-color: rgba(230, 230, 230, 0.7);
  padding: 14px 20px;
  gap: 12px;
`

export const DocItemBlock = styled.View<{ $bordered?: boolean }>`
  padding-top: ${({ $bordered }) => ($bordered ? 12 : 0)}px;
  border-top-width: ${({ $bordered }) => ($bordered ? 1 : 0)}px;
  border-top-color: rgba(230, 230, 230, 0.6);
`

export const DocFooter = styled.View`
  align-items: center;
  gap: 4px;
  padding: 4px 20px 4px;
`
