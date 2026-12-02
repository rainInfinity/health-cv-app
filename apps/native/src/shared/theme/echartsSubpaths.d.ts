/** 为按需子路径导入的 ECharts 与 Lucide 图标补充类型声明，兼容单测 Node10 解析。 */

declare module 'echarts/lib/chart/line/install' {
  export const install: typeof import('echarts/charts').LineChart
}

declare module 'echarts/lib/component/grid/install' {
  export const install: typeof import('echarts/components').GridComponent
}

declare module 'echarts/lib/component/legend/installLegendPlain' {
  export const install: typeof import('echarts/components').LegendPlainComponent
}

declare module 'echarts/lib/component/tooltip/install' {
  export const install: typeof import('echarts/components').TooltipComponent
}

declare module 'echarts/lib/component/marker/installMarkPoint' {
  export const install: typeof import('echarts/components').MarkPointComponent
}

declare module 'echarts/lib/component/marker/installMarkLine' {
  export const install: typeof import('echarts/components').MarkLineComponent
}

declare module 'echarts/lib/component/visualMap/installVisualMapPiecewise' {
  export const install: typeof import('echarts/components').VisualMapPiecewiseComponent
}

declare module 'lucide-react-native/icons/*' {
  import type { LucideIcon } from 'lucide-react-native'
  const icon: LucideIcon
  export default icon
}
