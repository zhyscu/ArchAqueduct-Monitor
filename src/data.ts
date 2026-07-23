import type { MonitorPoint } from './types'

export const monitorPoints: MonitorPoint[] = [
  { id: 'D-03', type: '位移', value: 2.18, unit: 'mm', status: '正常' },
  { id: 'S-12', type: '应变', value: 184.6, unit: 'με', status: '关注' },
  { id: 'D-08', type: '位移', value: 5.62, unit: 'mm', status: '预警' },
  { id: 'C-02', type: '裂缝', value: 0.08, unit: 'mm', status: '正常' },
]

export const trend = [2.12, 2.18, 2.14, 2.24, 2.31, 2.27, 2.39, 2.44, 2.38, 2.51, 2.48, 2.56]
