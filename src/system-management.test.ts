import { describe, expect, test } from 'vitest'
import {
  DEFAULT_TIME_MARKERS,
  TIME_MARKER_STORAGE_KEY,
  filterTimeMarkers,
  loadTimeMarkers,
  removeTimeMarker,
  saveTimeMarkers,
  upsertTimeMarker,
  type TimeMarker,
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

const marker: TimeMarker = {
  id: 'TM010',
  name: '加载试验',
  startTime: '2026-07-22T09:00',
  endTime: '2026-07-22T10:30',
}

describe('time marker persistence', () => {
  test('uses default markers when local storage is empty', () => {
    const loaded = loadTimeMarkers(new MemoryStorage())

    expect(loaded).toEqual(DEFAULT_TIME_MARKERS)
    expect(loaded).not.toBe(DEFAULT_TIME_MARKERS)
  })

  test('round-trips markers through local storage', () => {
    const storage = new MemoryStorage()

    saveTimeMarkers(storage, [marker])

    expect(storage.getItem(TIME_MARKER_STORAGE_KEY)).toContain('加载试验')
    expect(loadTimeMarkers(storage)).toEqual([marker])
  })

  test('falls back to defaults when stored JSON is invalid', () => {
    const storage = new MemoryStorage()
    storage.setItem(TIME_MARKER_STORAGE_KEY, '{invalid json')

    expect(loadTimeMarkers(storage)).toEqual(DEFAULT_TIME_MARKERS)
  })
})

describe('time marker list operations', () => {
  test('performs case-insensitive fuzzy search across marker text and time', () => {
    const markers = [marker, { ...marker, id: 'TM011', name: '卸载恢复', startTime: '2026-07-22T11:00' }]

    expect(filterTimeMarkers(markers, '试验')).toEqual([marker])
    expect(filterTimeMarkers(markers, '11:00')).toEqual([markers[1]])
  })

  test('adds a new marker without mutating the source list', () => {
    const source = [marker]
    const added = { ...marker, id: 'TM011', name: '卸载阶段' }

    const result = upsertTimeMarker(source, added)

    expect(result).toEqual([marker, added])
    expect(source).toEqual([marker])
  })

  test('updates an existing marker by id', () => {
    const changed = { ...marker, name: '加载试验修订' }

    expect(upsertTimeMarker([marker], changed)).toEqual([changed])
  })

  test('removes a marker by id', () => {
    const other = { ...marker, id: 'TM011' }

    expect(removeTimeMarker([marker, other], marker.id)).toEqual([other])
  })
})
