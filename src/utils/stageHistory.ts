export type HistoryStageId =
  | 'recent-7-days'
  | 'construction-1'
  | 'construction-2'
  | 'construction-3'
  | 'construction-4'
  | 'construction-5'
  | 'construction-6'
  | 'construction-7'
  | 'construction-8'
  | 'construction-9'

export interface HistoryStageOption {
  id: HistoryStageId
  label: string
}

export interface SensorStageSeries {
  name: string
  metric: string
  unit: string
  labels: string[]
  values: number[]
}

interface SensorDefinition {
  name: string
  metric: string
  unit: string
  recentValues: readonly number[]
}

export const DEFAULT_HISTORY_STAGE: HistoryStageId = 'recent-7-days'

export const HISTORY_STAGE_OPTIONS: readonly HistoryStageOption[] = [
  { id: 'recent-7-days', label: '最近七天' },
  { id: 'construction-1', label: '施工一期' },
  { id: 'construction-2', label: '施工二期' },
  { id: 'construction-3', label: '施工三期' },
  { id: 'construction-4', label: '施工四期' },
  { id: 'construction-5', label: '施工五期' },
  { id: 'construction-6', label: '施工六期' },
  { id: 'construction-7', label: '施工七期' },
  { id: 'construction-8', label: '施工八期' },
  { id: 'construction-9', label: '施工九期' },
]

const SENSOR_DEFINITIONS: Readonly<Record<string, SensorDefinition>> = {
  D01: { name: '拱脚水平位移', metric: '水平位移', unit: 'mm', recentValues: [.15, .73, -.12, .91, -.38, .26, .51] },
  D03: { name: '拱顶位移', metric: '竖向位移', unit: 'mm', recentValues: [-.21, 1.18, -.92, 1.98, -1.35, .19, .62] },
  D05: { name: 'L/4竖向位移', metric: '竖向位移', unit: 'mm', recentValues: [.11, .75, .22, .93, .16, .52, .67] },
  D07: { name: '3L/4竖向位移', metric: '竖向位移', unit: 'mm', recentValues: [.09, .62, .17, .81, .13, .44, .59] },
  D09: { name: '右拱脚水平位移', metric: '水平位移', unit: 'mm', recentValues: [.18, .66, .04, .79, -.08, .33, .48] },
  S02: { name: '拱脚截面应变', metric: '微应变', unit: 'με', recentValues: [245, 510, 382, 682, 421, 865, 506] },
  S04: { name: 'L/4截面应变', metric: '微应变', unit: 'με', recentValues: [271, 466, 398, 615, 454, 720, 532] },
  S06: { name: '3L/4截面应变', metric: '微应变', unit: 'με', recentValues: [253, 451, 367, 598, 430, 704, 518] },
  S08: { name: '右拱脚截面应变', metric: '微应变', unit: 'με', recentValues: [224, 419, 341, 562, 401, 668, 489] },
  C02: { name: '拱圈横裂', metric: '裂缝宽度', unit: 'mm', recentValues: [.04, .05, .05, .06, .06, .07, .08] },
}

const STAGE_SHAPES: Readonly<Record<Exclude<HistoryStageId, 'recent-7-days'>, readonly number[]>> = {
  'construction-1': [.10, .12, .11, .15, .14, .18, .17],
  'construction-2': [.17, .20, .19, .24, .22, .27, .26],
  'construction-3': [.25, .29, .27, .33, .31, .36, .35],
  'construction-4': [.34, .38, .36, .43, .40, .46, .44],
  'construction-5': [.43, .48, .45, .52, .49, .56, .54],
  'construction-6': [.53, .58, .55, .63, .60, .67, .65],
  'construction-7': [.64, .69, .66, .74, .71, .78, .76],
  'construction-8': [.75, .81, .78, .86, .82, .90, .87],
  'construction-9': [.86, .92, .89, .97, .93, 1.00, .96],
}

const RECENT_LABELS = ['07-17', '07-18', '07-19', '07-20', '07-21', '07-22', '07-23']
const STAGE_LABELS = ['测次1', '测次2', '测次3', '测次4', '测次5', '测次6', '测次7']

export function getSensorStageSeries(sensorId: string, stage: HistoryStageId): SensorStageSeries | null {
  const sensor = SENSOR_DEFINITIONS[sensorId]
  if (!sensor) return null

  if (stage === 'recent-7-days') {
    return {
      name: sensor.name,
      metric: sensor.metric,
      unit: sensor.unit,
      labels: [...RECENT_LABELS],
      values: [...sensor.recentValues],
    }
  }

  const shape = STAGE_SHAPES[stage]
  const magnitude = Math.max(...sensor.recentValues.map(value => Math.abs(value)), .01)
  const precision = sensor.unit === 'με' ? 0 : 2
  const values = shape.map((factor, index) => {
    const signedDirection = sensor.recentValues[index] < 0 ? -1 : 1
    const value = magnitude * factor * signedDirection
    return Number(value.toFixed(precision))
  })

  return {
    name: sensor.name,
    metric: sensor.metric,
    unit: sensor.unit,
    labels: [...STAGE_LABELS],
    values,
  }
}
