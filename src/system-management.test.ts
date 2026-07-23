import { describe, expect, test, vi } from 'vitest'
import {
  CONSTRUCTION_PERIOD_STORAGE_KEY,
  DEFAULT_CONSTRUCTION_PERIODS,
  LEGACY_TIME_MARKER_STORAGE_KEY,
  filterConstructionPeriods,
  loadConstructionPeriods,
  removeConstructionPeriod,
  saveConstructionPeriods,
  upsertConstructionPeriod,
  type ConstructionPeriod,
} from './system-management-enhancements'

class MemoryStorage {
  private readonly values = new Map<string, string>()

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }
}

const period: ConstructionPeriod = {
  id: 'CP010',
  name: '拱圈浇筑阶段',
  startTime: '2026-07-22T09:00',
  endTime: '2026-07-22T10:30',
}

describe('construction period persistence and migration', () => {
  test('prefers construction-period data when the new key exists', () => {
    const storage = new MemoryStorage()
    const legacy = { ...period, id: 'CP001', name: '旧时间标记' }
    storage.setItem(CONSTRUCTION_PERIOD_STORAGE_KEY, JSON.stringify([period]))
    storage.setItem(LEGACY_TIME_MARKER_STORAGE_KEY, JSON.stringify([legacy]))

    expect(loadConstructionPeriods(storage)).toEqual([period])
  })

  test('migrates legacy time-marker data when the new key is absent', () => {
    const storage = new MemoryStorage()
    storage.setItem(LEGACY_TIME_MARKER_STORAGE_KEY, JSON.stringify([period]))

    expect(loadConstructionPeriods(storage)).toEqual([period])
    expect(storage.getItem(CONSTRUCTION_PERIOD_STORAGE_KEY)).toBe(JSON.stringify([period]))
    expect(storage.getItem(LEGACY_TIME_MARKER_STORAGE_KEY)).toBe(JSON.stringify([period]))
  })

  test('uses defaults when both storage keys are absent', () => {
    const loaded = loadConstructionPeriods(new MemoryStorage())

    expect(loaded).toEqual(DEFAULT_CONSTRUCTION_PERIODS)
    expect(loaded).not.toBe(DEFAULT_CONSTRUCTION_PERIODS)
  })

  test('uses defaults for invalid JSON in the active storage key', () => {
    const storage = new MemoryStorage()
    storage.setItem(CONSTRUCTION_PERIOD_STORAGE_KEY, '{invalid json')
    storage.setItem(LEGACY_TIME_MARKER_STORAGE_KEY, JSON.stringify([period]))

    expect(loadConstructionPeriods(storage)).toEqual(DEFAULT_CONSTRUCTION_PERIODS)
  })

  test('filters invalid records but preserves valid records', () => {
    const storage = new MemoryStorage()
    storage.setItem(CONSTRUCTION_PERIOD_STORAGE_KEY, JSON.stringify([
      period,
      { id: 3, name: null, startTime: false, endTime: {} },
    ]))

    expect(loadConstructionPeriods(storage)).toEqual([period])
  })

  test('uses defaults when a non-empty array contains no valid records', () => {
    const storage = new MemoryStorage()
    storage.setItem(CONSTRUCTION_PERIOD_STORAGE_KEY, JSON.stringify([
      { id: 3, name: null, startTime: false, endTime: {} },
    ]))

    expect(loadConstructionPeriods(storage)).toEqual(DEFAULT_CONSTRUCTION_PERIODS)
  })

  test('preserves an explicitly empty construction-period list', () => {
    const storage = new MemoryStorage()
    storage.setItem(CONSTRUCTION_PERIOD_STORAGE_KEY, '[]')

    expect(loadConstructionPeriods(storage)).toEqual([])
  })

  test('keeps in-memory data usable when storage writes fail', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const storage = {
      getItem: () => null,
      setItem: () => { throw new Error('quota exceeded') },
    }

    expect(() => saveConstructionPeriods(storage, [period])).not.toThrow()
    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
  })
})

describe('construction period list operations', () => {
  test('performs case-insensitive fuzzy search across name and time', () => {
    const periods = [
      period,
      { ...period, id: 'CP011', name: '养护阶段', startTime: '2026-07-22T11:00' },
    ]

    expect(filterConstructionPeriods(periods, '浇筑')).toEqual([period])
    expect(filterConstructionPeriods(periods, '11:00')).toEqual([periods[1]])
  })

  test('adds a period without mutating the source list', () => {
    const source = [period]
    const added = { ...period, id: 'CP011', name: '拆架阶段' }

    expect(upsertConstructionPeriod(source, added)).toEqual([period, added])
    expect(source).toEqual([period])
  })

  test('updates an existing period by id', () => {
    const changed = { ...period, name: '拱圈浇筑阶段修订' }

    expect(upsertConstructionPeriod([period], changed)).toEqual([changed])
  })

  test('removes a period without mutating the source list', () => {
    const other = { ...period, id: 'CP011' }
    const source = [period, other]

    expect(removeConstructionPeriod(source, period.id)).toEqual([other])
    expect(source).toEqual([period, other])
  })
})
