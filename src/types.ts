export type Metric = 'stress' | 'displacement' | 'strain'
export type NavKey = 'overview' | 'scene' | 'upload' | 'analysis' | 'alarms' | 'sensors' | 'system'

export interface MonitorPoint {
  id: string
  type: '位移' | '应变' | '裂缝'
  value: number
  unit: string
  status: '正常' | '关注' | '预警'
}
