/** 展示心沐用户协议独立阅读页。 */

import { useStore } from '@nanostores/react'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'

import type { RootStackParamList } from '@/app/navigation/types'
import { aboutMessages, TERMS_DOCUMENT } from '@/pages/user/aboutMessages'
import { LegalDocumentView } from '@/pages/user/LegalDocumentView'

/** 渲染用户协议页面，按导航来源适配返回按钮无障碍标签并返回上一页。 */
export function AboutTermsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const messages = useStore(aboutMessages)
  const routes = navigation.getState().routes
  const previousRoute = routes[routes.length - 2]?.name
  const backLabel = previousRoute === 'About' ? messages.backToAbout : messages.back

  return (
    <LegalDocumentView
      headerTitle={messages.termsTitle}
      backLabel={backLabel}
      onBack={() => navigation.goBack()}
      document={TERMS_DOCUMENT}
    />
  )
}
