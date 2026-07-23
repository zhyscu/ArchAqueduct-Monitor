import { describe, expect, it } from 'vitest'
import {
  DEFAULT_HISTORY_STAGE,
  HISTORY_STAGE_OPTIONS,
  getSensorStageSeries,
} from './stageHistory'

describe('monitoring history stages', () => {
  it('defines recent seven days followed by construction stages one through nine', () => {
    expect(DEFAULT_HISTORY_STAGE).toBe('recent-7-days')
    expect(HISTORY_STAGE_OPTIONS.map(option => option.label)).toEqual([
      '最近七天',
      '施工一期',
      '施工二期',
      '施工三期',
      '施工四期',
      '施工五期',
      '施工六期',
      '施工七期',
      '施工八期',
      '施工九期',
    ])
  })

  it('returns an isolated seven-sample local series for every stage', () => {
    for (const stage of HISTORY_STAGE_OPTIONS) {
      const series = getSensorStageSeries('D03', stage.id)
      expect(series).not.toBeNull()
      expect(series?.values).toHaveLength(7)
      expect(series?.labels).toHaveLength(7)
      expect(series?.values.every(Number.isFinite)).toBe(true)
    }

    const first = getSensorStageSeries('D03', 'construction-1')!
    first.values[0] = 999
    expect(getSensorStageSeries('D03', 'construction-1')?.values[0]).not.toBe(999)
  })

  it('changes the displayed dataset by stage and rejects unknown sensors', () => {
    expect(getSensorStageSeries('D03', 'recent-7-days')?.values)
      .not.toEqual(getSensorStageSeries('D03', 'construction-9')?.values)
    expect(getSensorStageSeries('unknown', 'recent-7-days')).toBeNull()
  })
})
