/** 托管独立协议同意原生 Modal，支持协议阅读页即时暂隐恢复、缩放渐隐退场与首次仅浏览跳主页。 */

import { useMemo } from 'react'
import { useStore } from '@nanostores/react'
import { StackActions, type NavigationContainerRefWithCurrent } from '@react-navigation/native'

import type { RootStackParamList } from '@/app/navigation/types'
import { CenteredModal } from '@/shared/components/CenteredModal'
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

  const showModal = visible && request != null
  // 跳往《用户协议》/《隐私政策》阅读页暂隐时 request 仍存在，须立即收起避免残留遮罩拦截阅读页触摸。
  const temporarilyHidden = !visible && request != null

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
    <CenteredModal
      visible={showModal}
      immediateHide={temporarilyHidden}
      onRequestClose={blockHardwareBack}
      contentContainerStyle={{ paddingHorizontal: 0 }}
    >
      {request != null ? (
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
      ) : null}
    </CenteredModal>
  )
}
