/** 托管独立协议同意原生 Modal，支持协议阅读页暂隐恢复、屏蔽系统返回与首次仅浏览跳主页。 */

import { useMemo } from 'react'
import { Modal } from 'react-native'
import { useStore } from '@nanostores/react'
import { StackActions, type NavigationContainerRefWithCurrent } from '@react-navigation/native'

import type { RootStackParamList } from '@/app/navigation/types'
import { useFeedback } from '@/shared/components/FeedbackHost'
import { LegalConsentDialog } from '@/shared/components/LegalConsentDialog'

import { legalConsentController, legalConsentDialogVisible, legalMessages } from '../index'

/** 协议同意弹窗宿主属性。 */
export interface LegalConsentHostProps {
  /** 根导航容器引用，用于跳转协议阅读页与在引导页选择仅浏览时替换进入主页。 */
  navigationRef: NavigationContainerRefWithCurrent<RootStackParamList>
}

/** 协议弹窗显式拦截 Android 系统返回键，只能通过同意或仅浏览按钮离开。 */
function blockHardwareBack(): void {}

/** 根据全局协议状态和当前路由条件渲染协议同意原生 Modal。 */
export function LegalConsentHost({ navigationRef }: LegalConsentHostProps) {
  const request = useStore(legalConsentController.activeRequest)
  const visible = useStore(legalConsentDialogVisible)
  const messages = useStore(legalMessages)
  const { showToast } = useFeedback()

  const points = useMemo(
    () => [
      { title: messages.pointPermissionTitle, body: messages.pointPermissionBody },
      { title: messages.pointSecurityTitle, body: messages.pointSecurityBody },
      { title: messages.pointDisclaimerTitle, body: messages.pointDisclaimerBody },
    ],
    [
      messages.pointDisclaimerBody,
      messages.pointDisclaimerTitle,
      messages.pointPermissionBody,
      messages.pointPermissionTitle,
      messages.pointSecurityBody,
      messages.pointSecurityTitle,
    ],
  )

  if (!visible || request == null) return null

  /** 跳转至对应独立协议阅读页；当前弹窗在阅读页自动暂隐，返回后原样恢复。 */
  function openLegalDocument(route: 'AboutTerms' | 'AboutPrivacy'): void {
    if (!navigationRef.isReady()) return
    navigationRef.navigate(route)
  }

  /** 记录设备级协议同意版本并自动续接原操作；写入失败时提示错误但不阻断本次使用。 */
  function handleAgree(): void {
    const { saved } = legalConsentController.agree()
    if (!saved) {
      showToast({ tone: 'error', message: messages.saveFailed })
    }
  }

  /** 拒绝进入仅浏览模式；若首次启动位于引导页则直接进入主页且不写引导完成标记。 */
  function handleBrowseOnly(): void {
    const { source, routeName } = legalConsentController.browseOnly()
    if (source === 'startup' && routeName === 'Onboarding' && navigationRef.isReady()) {
      navigationRef.dispatch(StackActions.replace('ProductTabs'))
    }
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={blockHardwareBack}
    >
      <LegalConsentDialog
        title={messages.title}
        leadPrefix={messages.leadPrefix}
        termsLink={messages.termsLink}
        leadConnector={messages.leadConnector}
        privacyLink={messages.privacyLink}
        leadSuffix={messages.leadSuffix}
        points={points}
        browseOnlyNote={messages.browseOnlyNote}
        agreeLabel={messages.agreeAndContinue}
        browseOnlyLabel={
          request.source === 'startup' ? messages.startupBrowseOnly : messages.gateBrowseOnly
        }
        onOpenTerms={() => openLegalDocument('AboutTerms')}
        onOpenPrivacy={() => openLegalDocument('AboutPrivacy')}
        onAgree={handleAgree}
        onBrowseOnly={handleBrowseOnly}
      />
    </Modal>
  )
}
