/** 定义产品根栈与底部产品 Tab 的稳定路由契约。 */

import type { NavigatorScreenParams } from '@react-navigation/native'

/** 产品健康指标及检测目标。 */
export type HealthMetric =
  | 'bloodPressure'
  | 'heartRate'
  | 'respirationRate'
  | 'oxygenSaturation'
  | 'faceHeartRate'
  | 'diabetesRisk'

/** 产品准备动作对应的检测部位，不表示指标已接入。 */
export type MeasurementMethod = 'face' | 'fingertip' | 'chest'

/** 引导携带的有限目标；指尖部位入口可以不指定目标。 */
export type MeasurementTarget = HealthMetric | 'fingertipVitals'

/** 准备与展示页面共享的入口上下文。 */
export interface MeasurementRouteParams {
  /** 准备动作对应的部位。 */
  method: MeasurementMethod
  /** 可选的指标说明目标，不控制真实算法。 */
  target?: MeasurementTarget
}

/** 健康资料编辑页待续接的检测或无扰开启目标。 */
export type ProfileHealthGateTarget =
  | {
      /** 主动检测续接目标。 */
      kind: 'measurement'
      /** 原入口对应的检测方式与指标说明上下文。 */
      entry: MeasurementRouteParams
    }
  | {
      /** 无扰心率开启续接目标。 */
      kind: 'passive'
    }

/** 健康资料编辑页的进入流程与保存后续接意图。 */
export type ProfileHealthFlow =
  | {
      /** 从个人资料常规进入，允许自由局部差量保存。 */
      mode: 'profile'
    }
  | {
      /** 从登录后首次引导弹窗或首页／功能页引导条进入，需补全 5 项后返回。 */
      mode: 'guide'
    }
  | {
      /** 从检测前或无扰开启前拦截弹窗进入，需补全 5 项后自动续接。 */
      mode: 'gate'
      /** 补全保存成功后待续接的目标。 */
      target: ProfileHealthGateTarget
    }

/** 依次展示产品页并保留各自导航状态的底部 Tab。 */
export type ProductTabParamList = {
  /** 健康摘要。 */
  Home: undefined
  /** 三种部位检测和真实被动服务入口。 */
  Features: undefined
  /** 页面保留筛选，外部指标选择消费后清除。 */
  History: { metric?: Exclude<HealthMetric, 'faceHeartRate'>; day?: string; requestId?: string } | undefined
  /** 用户中心。 */
  User: undefined
}

/** 开屏、引导和产品页面共用的单一根导航栈。 */
export type RootStackParamList = {
  /** 每次进程启动先呈现一次静态品牌页。 */
  Startup: undefined
  /** 设备首次启动两步功能与授权说明。 */
  Onboarding: undefined
  /** 底部产品 Tab 容器。 */
  ProductTabs: NavigatorScreenParams<ProductTabParamList> | undefined
  /** 产品检测准备；按方式复用动作及设备级偏好。 */
  MeasurementGuide: MeasurementRouteParams
  /** 显式开始后才打开真实前摄的面部心率页。 */
  FaceMeasurement: { target?: MeasurementTarget } | undefined
  /** 明确入口后准备真实后摄的指尖检测页。 */
  FingertipMeasurement: { target?: MeasurementTarget } | undefined
  /** 鉴权读取任务报告；本轮往返可额外携带采集身份。 */
  FingertipResults: { taskId: number; captureId?: string }
  /** 覆盖及 IMU 联合准入驱动的血压本地采集页。 */
  BloodPressureMeasurement: { target?: MeasurementTarget } | undefined
  /** 历史报告不依赖原生轮次仍存活。 */
  BloodPressureResults: { taskId: number; captureId?: string }
  /** 无底栏独立历史记录分页浏览页，支持带入指标与日期区间。 */
  HistoryRecords: {
    metric?: Exclude<HealthMetric, 'faceHeartRate'>
    from?: string
    to?: string
    source?: 'trends' | 'account'
  } | undefined
  /** 真实登录表单；可仅回填用户名。 */
  Login: { username?: string } | undefined
  /** 真实注册表单；可仅回填用户名。 */
  Register: { username?: string } | undefined
  /** 相机、传感器、通知与后台运行权限设置页，无底部导航栏。 */
  PermissionSettings: undefined
  /** 意见反馈提交与历史反馈浏览页，无底部导航栏。 */
  Feedback: undefined
  /** 关于应用、检查更新与官方联系入口页，无底部导航栏。 */
  About: undefined
  /** 心沐用户协议阅读页，无底部导航栏。 */
  AboutTerms: undefined
  /** 心沐隐私政策阅读页，无底部导航栏。 */
  AboutPrivacy: undefined
  /** 个人资料只读展示页，无底部导航栏。 */
  Profile: undefined
  /** 账号资料与安全（头像、修改账号、修改密码）编辑页，无底部导航栏。 */
  ProfileAccount: undefined
  /** 健康资料差量编辑页，无底部导航栏；支持常规、引导与检测拦截续接流程。 */
  ProfileHealth: { flow?: ProfileHealthFlow } | undefined
}
