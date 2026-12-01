/** 注册「关于」及协议阅读页文案，并集中维护与 design-demo 一致的用户守则和隐私协议正文。 */

import { defineFeatureMessages } from '@/app/i18n'

/** 官方联系邮箱。 */
export const OFFICIAL_EMAIL = 'chenlabspace@outlook.com'

/** 单条协议条款结构。 */
export interface LegalDocumentItem {
  /** 可选条款小标题。 */
  label?: string
  /** 条款正文内容。 */
  body: string
}

/** 协议章节结构。 */
export interface LegalDocumentSection {
  /** 中文序号，如「一」「二」。 */
  num: string
  /** 章节标题。 */
  title: string
  /** 章节内条款列表。 */
  items: readonly LegalDocumentItem[]
}

/** 完整协议文档定义。 */
export interface LegalDocumentContent {
  /** 顶部文档类型胶囊文案。 */
  badge: string
  /** 文档主标题。 */
  title: string
  /** 生效日期展示值。 */
  updatedAt: string
  /** 顶部浅青提示条文案。 */
  notice: string
  /** 按序号排列的条款章节。 */
  sections: readonly LegalDocumentSection[]
}

/** 关于及协议阅读页的本地化文案。 */
export const aboutMessages = defineFeatureMessages('pages/about')

/** 与 design-demo 一致的心沐用户守则正文。 */
export const TERMS_DOCUMENT: LegalDocumentContent = {
  badge: '服务条款',
  title: '心沐用户守则',
  updatedAt: '2026年04月16日',
  notice: '使用心沐服务即代表您已阅读并同意以下条款。本应用健康分析结果仅供参考，不构成医学诊断或治疗建议。',
  sections: [
    {
      num: '一',
      title: '服务内容',
      items: [
        {
          label: '工具定位',
          body: '心沐是为用户提供日常健康数据检测与趋势管理的工具，通过访问设备摄像头及惯性传感器等信息，提供血压估计、心率、呼吸率、血氧及健康趋势管理服务。',
        },
        {
          label: '非医疗声明',
          body: '本应用提供的健康数据分析结果和建议仅供日常健康管理参考，不构成医疗诊断或治疗依据。如有身体不适，请及时咨询专业医疗人员。',
        },
        {
          label: '自愿原则',
          body: '本服务基于用户的自愿使用行为提供。您应根据自身实际情况，在遵循医嘱的前提下合理使用相关功能。',
        },
      ],
    },
    {
      num: '二',
      title: '用户信息与权限说明',
      items: [
        {
          label: '合规承诺',
          body: '我们将严格遵守《隐私协议》规定，在必要范围内合法收集、存储和保护您的个人信息。',
        },
        {
          label: '权限授权',
          body: '为实现核心检测与无扰提醒功能，您可在需要时按需授权访问摄像头、传感器、通知及后台运行权限，未开启不影响浏览基础界面。',
        },
        {
          label: '撤回授权',
          body: '您可随时在系统设置中撤回相关权限授权；撤回后对应依赖该权限的采集或上传功能将停止使用。',
        },
      ],
    },
    {
      num: '三',
      title: '账号管理',
      items: [
        {
          label: '保管义务',
          body: '您应妥善保管账号与登录密码，并对该账号下的操作行为负责；如发现异常请及时修改密码或联系我们。',
        },
        {
          label: '账号注销',
          body: '如需注销账号或删除健康记录，可发送申请至官方联系邮箱，我们将在核验后依法完成处理。',
        },
      ],
    },
    {
      num: '四',
      title: '责任与免责声明',
      items: [
        {
          label: '免责条款',
          body: '本服务不应作为临床医疗决策依据，因自行依据估算结果进行诊断或治疗产生的后果由用户自行承担；因不可抗力、网络或设备故障导致的服务中断，我们将尽力配合恢复。',
        },
        {
          label: '法律适用',
          body: '本守则的订立、执行与争议解决适用中华人民共和国法律。',
        },
      ],
    },
  ],
}

/** 与 design-demo 一致的心沐隐私协议正文。 */
export const PRIVACY_DOCUMENT: LegalDocumentContent = {
  badge: '隐私保护',
  title: '心沐隐私协议',
  updatedAt: '2026年04月16日',
  notice: '心沐深知个人信息对您的重要性。本协议说明我们在提供健康检测与管理服务过程中，如何收集、使用、存储及保护您的个人信息。',
  sections: [
    {
      num: '一',
      title: '我们如何收集和使用信息',
      items: [
        {
          label: '摄像头',
          body: '用于面部与指尖脉搏波等生理光学信号采集，仅在您主动开启检测或明确授权相关功能时使用。',
        },
        {
          label: '传感器数据',
          body: '调用加速度计、陀螺仪等设备传感器，用于血压贴胸检测中的心震信号采集与动作稳定性分析。',
        },
        {
          label: '头像图片选择',
          body: '仅在您主动选择自定义头像时通过系统图片选择器访问所选图片，不主动扫描或读取相册内其他文件。',
        },
      ],
    },
    {
      num: '二',
      title: '信息的存储与安全',
      items: [
        {
          label: '存储期限',
          body: '除法律法规另有规定外，我们仅在实现服务目的所必需的最短时间内保存您的个人资料与健康记录。',
        },
        {
          label: '安全措施',
          body: '我们采用加密传输与访问隔离等符合行业标准的技术手段保护您的数据，防止未经授权的访问、泄露或篡改。',
        },
      ],
    },
    {
      num: '三',
      title: '信息的共享、转让与披露',
      items: [
        {
          label: '不主动共享',
          body: '我们不会向任何第三方出售、共享或转让您的个人健康数据，也不会将其用于商业广告用途。',
        },
        {
          label: '不公开披露',
          body: '除非获得您的单独同意或根据法律法规及监管机关强制性要求，我们不会公开披露您的个人信息。',
        },
      ],
    },
    {
      num: '四',
      title: '您的权利与控制',
      items: [
        {
          label: '撤回授权与查阅更正',
          body: '您可随时在「我的 → 个人资料」查阅或更正基础健康资料，或在系统设置中撤回任意权限授权。',
        },
        {
          label: '账号注销与联系我们',
          body: `如需申请注销账号或咨询隐私相关问题，请发送邮件至 ${OFFICIAL_EMAIL}，我们将在 3–7 个工作日内核查并处理。`,
        },
      ],
    },
    {
      num: '五',
      title: '未成年人保护',
      items: [
        {
          body: '本应用主要面向成人日常健康管理使用。如您为未成年人，请在监护人陪同下阅读本协议并在征得同意后使用。',
        },
      ],
    },
  ],
}
