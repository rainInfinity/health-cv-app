/** 管理首次启动协议提示、仅浏览模式受限入口拦截续接与协议阅读页暂隐恢复状态。 */

import { atom, computed } from 'nanostores'
import type { ReadableAtom } from 'nanostores'

/** 协议同意弹窗的触发来源：首次启动提示或仅浏览受限入口门控。 */
export type LegalConsentSource = 'startup' | 'gate'

/** 当前正在等待用户处理的协议同意请求。 */
export interface LegalConsentRequest {
  /** 触发来源，用于区分副按钮文案与首次启动跳过引导行为。 */
  source: LegalConsentSource
  /** 用户点击「同意并继续」后的续接回调。 */
  onAgree?: () => void
  /** 用户点击「暂不同意，仅浏览／继续仅浏览」后的取消回调。 */
  onBrowseOnly?: () => void
}

/** 协议状态控制器所需的设备级同意状态读写依赖。 */
export interface LegalConsentControllerDeps {
  /** 查询当前设备或本进程是否已同意最新生效协议版本。 */
  hasAgreed: () => boolean
  /** 写入当前协议同意版本，返回持久化是否成功。 */
  recordConsent: () => boolean
}

/** 协议弹窗自身需要暂隐的路由：开屏与两份协议独立阅读页。 */
const HIDDEN_CONSENT_ROUTES = new Set(['Startup', 'AboutTerms', 'AboutPrivacy'])

/** 判断当前路由下是否应可见呈现协议同意弹窗。 */
export function isLegalConsentVisibleOnRoute(
  request: LegalConsentRequest | null,
  routeName: string | undefined,
): boolean {
  return request != null && routeName != null && !HIDDEN_CONSENT_ROUTES.has(routeName)
}

/** 协议状态控制器对外契约。 */
export interface LegalConsentController {
  /** 当前等待用户决定的协议请求；为空表示未激活弹窗。 */
  readonly activeRequest: ReadableAtom<LegalConsentRequest | null>
  /** 当前根导航最新叶路由名称。 */
  readonly currentRoute: ReadableAtom<string | undefined>
  /** 是否存在激活中的协议请求（包含跳转协议阅读页暂隐期间），供更新弹窗让位。 */
  readonly legalConsentActive: ReadableAtom<boolean>
  /** 当前是否应真正渲染原生 Modal 弹窗。 */
  readonly dialogVisible: ReadableAtom<boolean>
  /** 响应根导航路由变化，并在首次离开开屏进入首屏时自动触发启动协议弹窗。 */
  handleRouteChange(routeName: string | undefined): void
  /** 同步入口门控：已同意直接执行回调并返回 true；未同意弹出门控弹窗并在同意后续接，已有弹窗时防重。 */
  requireLegalConsent(onAgree: () => void): boolean
  /** 异步入口门控：已同意解析 true；未同意弹窗并按用户选择解析 true 或 false，已有弹窗时防重返回 false。 */
  ensureLegalConsent(): Promise<boolean>
  /** 用户点击「同意并继续」：记录同意版本、关闭弹窗并续接原回调。 */
  agree(): { saved: boolean }
  /** 用户点击「暂不同意，仅浏览／继续仅浏览」：关闭弹窗并报告来源与当前路由。 */
  browseOnly(): { source: LegalConsentSource | null; routeName: string | undefined }
}

/** 创建可独立单测的协议同意状态控制器。 */
export function createLegalConsentController(
  deps: LegalConsentControllerDeps,
): LegalConsentController {
  const activeRequest = atom<LegalConsentRequest | null>(null)
  const currentRoute = atom<string | undefined>(undefined)
  const legalConsentActive = computed(activeRequest, (request) => request != null)
  const dialogVisible = computed(
    [activeRequest, currentRoute],
    (request, route) => isLegalConsentVisibleOnRoute(request, route),
  )
  let startupPromptHandled = false

  return {
    activeRequest,
    currentRoute,
    legalConsentActive,
    dialogVisible,

    handleRouteChange(routeName: string | undefined): void {
      currentRoute.set(routeName)
      if (startupPromptHandled) return
      if (routeName == null || HIDDEN_CONSENT_ROUTES.has(routeName)) return
      startupPromptHandled = true
      if (!deps.hasAgreed() && activeRequest.get() == null) {
        activeRequest.set({ source: 'startup' })
      }
    },

    requireLegalConsent(onAgree: () => void): boolean {
      if (deps.hasAgreed()) {
        onAgree()
        return true
      }
      if (activeRequest.get() != null) {
        return false
      }
      activeRequest.set({ source: 'gate', onAgree })
      return false
    },

    ensureLegalConsent(): Promise<boolean> {
      if (deps.hasAgreed()) {
        return Promise.resolve(true)
      }
      if (activeRequest.get() != null) {
        return Promise.resolve(false)
      }
      return new Promise<boolean>((resolve) => {
        activeRequest.set({
          source: 'gate',
          onAgree: () => resolve(true),
          onBrowseOnly: () => resolve(false),
        })
      })
    },

    agree(): { saved: boolean } {
      const request = activeRequest.get()
      const saved = deps.recordConsent()
      activeRequest.set(null)
      request?.onAgree?.()
      return { saved }
    },

    browseOnly(): { source: LegalConsentSource | null; routeName: string | undefined } {
      const request = activeRequest.get()
      const routeName = currentRoute.get()
      activeRequest.set(null)
      request?.onBrowseOnly?.()
      return { source: request?.source ?? null, routeName }
    },
  }
}
