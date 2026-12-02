/** 渲染去卡片化平铺布局的协议与条款阅读视图，供用户协议与隐私政策页面共用。 */

import { ScrollView } from 'react-native'
import { useStore } from '@nanostores/react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Path } from 'react-native-svg'
import { useTheme } from 'styled-components/native'

import { aboutMessages, OFFICIAL_EMAIL, type LegalDocumentContent } from '@/pages/user/aboutMessages'
import { ProfilePageShell } from '@/pages/user/profile/ProfilePageShell'
import { AppText } from '@/shared/components/AppText'

import {
  DocBadge,
  DocBody,
  DocFooter,
  DocHero,
  DocItemBlock,
  FlatGroup,
  FlatSection,
  GroupTitleWrap,
  NoticeBanner,
  NoticeIconWrap,
} from './styles'

/** 协议文档阅读视图属性。 */
export interface LegalDocumentViewProps {
  /** 顶栏标题。 */
  headerTitle: string
  /** 返回按钮无障碍标签。 */
  backLabel: string
  /** 点击返回回调。 */
  onBack: () => void
  /** 待渲染的协议内容结构。 */
  document: LegalDocumentContent
}

/** 渲染与 design-demo 对齐的协议正文平铺页面。 */
export function LegalDocumentView({
  headerTitle,
  backLabel,
  onBack,
  document,
}: LegalDocumentViewProps) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const messages = useStore(aboutMessages)

  return (
    <ProfilePageShell title={headerTitle} backLabel={backLabel} onBack={onBack}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 16) }}
        showsVerticalScrollIndicator={false}
      >
        <DocBody>
          <DocHero>
            <DocBadge>
              <AppText
                variant="caption"
                style={{ color: theme.colors.brand.action, fontWeight: '500' }}
              >
                {document.badge}
              </AppText>
            </DocBadge>
            <AppText
              style={{
                marginTop: 8,
                marginBottom: 4,
                fontSize: 20,
                lineHeight: 28,
                fontWeight: '600',
                textAlign: 'center',
              }}
            >
              {document.title}
            </AppText>
            <AppText variant="caption" tone="muted">
              {messages.legalEffectiveDate({ date: document.updatedAt })}
            </AppText>
          </DocHero>

          <NoticeBanner>
            <NoticeIconWrap accessible={false}>
              <Svg
                width={16}
                height={16}
                viewBox="0 0 24 24"
                fill="none"
                stroke={theme.colors.brand.action}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <Circle cx={12} cy={12} r={9} />
                <Path d="M12 11v5" />
                <Circle cx={12} cy={8} r={0.8} fill={theme.colors.brand.action} stroke="none" />
              </Svg>
            </NoticeIconWrap>
            <AppText
              variant="caption"
              style={{ flex: 1, color: theme.colors.brand.action, lineHeight: 19 }}
            >
              {document.notice}
            </AppText>
          </NoticeBanner>

          {document.sections.map((section) => (
            <FlatGroup key={section.num}>
              <GroupTitleWrap>
                <AppText variant="label" tone="secondary" style={{ fontWeight: '600' }}>
                  {`${section.num}、${section.title}`}
                </AppText>
              </GroupTitleWrap>
              <FlatSection>
                {section.items.map((item, index) => (
                  <DocItemBlock key={item.label ?? `${section.num}-${index}`} $bordered={index > 0}>
                    {item.label ? (
                      <AppText
                        variant="label"
                        style={{
                          marginBottom: 4,
                          color: theme.colors.brand.action,
                          fontWeight: '600',
                        }}
                      >
                        {item.label}
                      </AppText>
                    ) : null}
                    <AppText variant="label" tone="secondary" style={{ fontWeight: '400', lineHeight: 22 }}>
                      {item.body}
                    </AppText>
                  </DocItemBlock>
                ))}
              </FlatSection>
            </FlatGroup>
          ))}

          <DocFooter>
            <AppText variant="caption" tone="muted" style={{ textAlign: 'center' }}>
              {messages.legalFooterContact({ email: OFFICIAL_EMAIL })}
            </AppText>
            <AppText
              variant="caption"
              style={{ marginTop: 4, color: 'rgba(102, 102, 102, 0.8)', textAlign: 'center' }}
            >
              {messages.legalFooterCopyright}
            </AppText>
          </DocFooter>
        </DocBody>
      </ScrollView>
    </ProfilePageShell>
  )
}
