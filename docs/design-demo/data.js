/** 只读演示数据；与真实账户、设备采集及医疗判断无关。 */
export const tokens = {
  brand: { primary: '#0AB6C0', gradientEnd: '#2BC7A0', action: '#087D83', subtle: '#E5F7F6' },
  text: { primary: '#262626', secondary: '#595959', muted: '#666666' },
  surface: { canvas: '#F8F8F8', default: '#FFFFFF', subtle: '#F0F0F0' },
  border: '#E6E6E6',
  status: { low: '#B33A43', attention: '#8A5D0B', inRange: '#2E6B55' },
};

/** 页面标识及中文导航名。 */
export const routes = {
  home: '健康', functions: '功能', trends: '趋势', account: '我的',
  'history-records': '历史记录',
  profile: '个人资料', 'profile-account': '编辑账号资料', 'profile-health': '编辑健康资料',
  'permission-settings': '权限设置', feedback: '意见反馈', about: '关于',
  'about-terms': '用户协议', 'about-privacy': '隐私政策',
  login: '登录', register: '注册', desktop: '桌面', welcome: '开屏', onboarding: '功能引导', privacy: '授权引导',
  'measure-face': '面部特征检测', 'measure-fingertip': '指尖脉搏检测', 'measure-chest': '血压检测',
  'face-measurement': '面部心率检测',
  'fingertip-measurement': '指尖检测',
  'fingertip-results': '指尖详细结果',
  'blood-pressure-measurement': '血压检测',
  'blood-pressure-results': '血压详细结果',
};

/** 只映射既有档位；默认两行，指标解读使用单行，不由概率推算或补造评估。 */
export function formatRiskLevel(level, stacked = true) {
  switch (level) {
    case 0: return stacked ? '较低\n风险' : '较低风险';
    case 1: return stacked ? '中\n风险' : '中风险';
    case 2: return stacked ? '较高\n风险' : '较高风险';
    default: return '--';
  }
}

/** 固定覆盖十月整月及 11 月 1 日的跨月记录；基准日 2026-10-31 含早间多条聚集样例，不随浏览器日期漂移。 */
const dailySampleSlots = [
  ...Array.from({ length: 30 }, (_, index) => ({
    date: new Date(Date.UTC(2026, 9, index + 1)).toISOString().slice(0, 10),
    time: '08:30',
  })),
  { date: '2026-10-31', time: '07:35' },
  { date: '2026-10-31', time: '07:48' },
  { date: '2026-10-31', time: '08:02' },
  { date: '2026-10-31', time: '08:16' },
  { date: '2026-10-31', time: '08:30' },
  { date: '2026-11-01', time: '08:30' },
];

export const dates = dailySampleSlots.map((slot) => slot.date);
export const recordTimes = dailySampleSlots.map((slot) => slot.time);

/** 心率样例按日期交替覆盖指尖主动、面部主动与面部无扰三种来源；最近一天最新一条为主动式以与首页保持一致。 */
const heartSources = Array.from({ length: dailySampleSlots.length }, (_, index) => {
  const recent = {
    24: { method: 'face', mode: 'active' },
    25: { method: 'fingertip', mode: 'active' },
    26: { method: 'face', mode: 'passive' },
    27: { method: 'fingertip', mode: 'active' },
    28: { method: 'face', mode: 'active' },
    29: { method: 'face', mode: 'passive' },
    30: { method: 'face', mode: 'passive' },
    31: { method: 'fingertip', mode: 'active' },
    32: { method: 'face', mode: 'active' },
    33: { method: 'face', mode: 'passive' },
    34: { method: 'fingertip', mode: 'active' },
    35: { method: 'fingertip', mode: 'active' },
  };
  if (Object.hasOwn(recent, index)) return recent[index];
  const cycle = [
    { method: 'fingertip', mode: 'active' },
    { method: 'face', mode: 'active' },
    { method: 'face', mode: 'passive' },
  ];
  return cycle[index % cycle.length];
});

/** 固定时间序列与参考正常区间，以实际日期过滤；含来源元数据及糖尿病风险演示档位（0/1/2）。 */
export const records = [
  { key: 'bp', name: '血压', title: '血压测量', unit: 'mmHg', labels: ['收缩压', '舒张压'], defaultSource: { method: 'fingertip_chest', mode: 'active' }, domain: [50, 75, 100, 125, 150], normalRanges: [{ lowBelow: 90, highAt: 140, label: '90–139' }, { lowBelow: 60, highAt: 90, label: '60–89' }], values: [[132,130,134,131,129,128,130,127,126,129,128,88,125,127,124,126,125,123,126,124,125,122,124,123,124,120,144,122,119,121,123,121,126,120,118,119],[86,84,87,85,83,84,82,81,83,82,84,58,80,82,81,79,80,78,81,79,80,78,79,80,81,78,93,79,76,79,79,78,81,77,76,77]], description: '相机检测方式的血压估计结果。仅供健康管理参考，非医学诊断依据。' },
  { key: 'heart', name: '心率', title: '心率', unit: '次/分', labels: ['心率'], sources: heartSources, domain: [50, 70, 90, 110], normalRanges: [{ lowBelow: 60, highAbove: 100, label: '60–100' }], values: [[83,81,85,82,80,79,82,78,80,79,81,77,78,80,76,79,77,75,78,76,79,75,77,76,78,74,104,76,56,75,78,75,81,74,72,74]], description: '每分钟心跳次数。区分面部与指尖、主动与无扰来源，仅指尖主动记录支持查看详细结果。' },
  { key: 'breath', name: '呼吸', title: '呼吸率', unit: '次/分', labels: ['呼吸率'], defaultSource: { method: 'fingertip', mode: 'active' }, domain: [8, 12, 16, 20], normalRanges: [{ lowBelow: 12, highAbove: 20, label: '12–20' }], values: [[18,17,19,18,17,18,16,17,18,17,19,18,17,16,18,17,16,17,18,16,17,15,16,17,17,16,18,15,11,17,17,16,18,16,16,16]], description: '每分钟呼吸次数。演示图形不是实时呼吸信号。' },
  { key: 'oxygen', name: '血氧', title: '血氧饱和度', unit: '%', labels: ['血氧'], defaultSource: { method: 'fingertip', mode: 'active' }, domain: [85, 90, 95, 100], normalRanges: [{ lowBelow: 95, label: '95–100%' }], values: [[96,97,96,98,97,98,96,97,98,97,99,98,97,98,99,97,98,96,98,99,97,98,99,98,97,98,97,99,93,97,97,98,97,99,98,99]], description: '血氧百分比。仪表量程 85–100%，共15格，红、黄、绿显示区间仅用于本轮视觉演示。' },
  { key: 'risk', name: '风险', title: '糖尿病风险', unit: '', labels: ['糖尿病风险'], defaultSource: { method: 'fingertip', mode: 'active' }, domain: [], normalRanges: [], values: [[0,0,1,0,0,1,0,0,0,1,0,2,0,0,1,0,0,0,1,0,0,0,1,0,0,1,2,0,1,0,0,0,1,0,0,0]], description: '基于指尖脉搏信号的风险筛查样例，仅按既定档位展示；不作为糖尿病确诊依据。' },
];

