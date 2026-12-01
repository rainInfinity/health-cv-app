/** 展示心沐隐私协议独立阅读页。 */

import { useStore } from '@nanostores/react'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'

import type { RootStackParamList } from '@/app/navigation/types'
import { aboutMessages, PRIVACY_DOCUMENT } from '@/pages/user/aboutMessages'
import { LegalDocumentView } from '@/pages/user/LegalDocumentView'

/** 渲染隐私协议页面，点击返回回到「关于」页。 */
export function AboutPrivacyScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
  const messages = useStore(aboutMessages)

  return (
    <LegalDocumentView
      headerTitle={messages.privacyTitle}
      backLabel={messages.backToAbout}
      onBack={() => navigation.goBack()}
      document={PRIVACY_DOCUMENT}
    />
  )
}
