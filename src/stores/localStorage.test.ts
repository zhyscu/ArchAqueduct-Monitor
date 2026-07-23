import { describe, expect, it } from 'vitest'
import { createLocalStorageStore, type StorageLike } from './localStorage'

interface ScenePreferences {
  gridVisible: boolean
  selectedSensorIds: string[]
}

const defaultScenePreferences = (): ScenePreferences => ({
  gridVisible: true,
  selectedSensorIds: [],
})

function parseScenePreferences(value: unknown): ScenePreferences | null {
  if (
    typeof value !== 'object'
    || value === null
    || Array.isArray(value)
    || typeof (value as { gridVisible?: unknown }).gridVisible !== 'boolean'
    || !Array.isArray((value as { selectedSensorIds?: unknown }).selectedSensorIds)
    || !(value as { selectedSensorIds: unknown[] }).selectedSensorIds.every(
      (sensorId) => typeof sensorId === 'string',
    )
  ) {
    return null
  }

  return {
    gridVisible: (value as { gridVisible: boolean }).gridVisible,
    selectedSensorIds: [...(value as { selectedSensorIds: string[] }).selectedSensorIds],
  }
}

class MemoryStorage implements StorageLike {
  private readonly values = new Map<string, string>()

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }

  removeItem(key: string): void {
    this.values.delete(key)
  }
}

class ReadFailingStorage implements StorageLike {
  private value: string | null = null

  getItem(): string | null {
    throw new Error('Storage read is unavailable')
  }

  setItem(_key: string, value: string): void {
    this.value = value
  }

  removeItem(): void {}

  savedValue(): string | null {
    return this.value
  }
}

describe('createLocalStorageStore', () => {
  it('returns the stored value when it contains valid JSON that passes parsing', () => {
    const storage = new MemoryStorage()
    storage.setItem('scene', JSON.stringify({ gridVisible: false, selectedSensorIds: ['S-01'] }))

    const store = createLocalStorageStore('scene', defaultScenePreferences(), {
      storage,
      parse: parseScenePreferences,
    })

    expect(store.get()).toEqual({ gridVisible: false, selectedSensorIds: ['S-01'] })
  })

  it('persists the default value when no value has been stored', () => {
    const storage = new MemoryStorage()
    const defaults = defaultScenePreferences()
    const store = createLocalStorageStore('scene', defaults, { storage, parse: parseScenePreferences })

    expect(store.get()).toEqual(defaults)
    expect(storage.getItem('scene')).toBe(JSON.stringify(defaults))
  })

  it('resets malformed stored JSON to the default value', () => {
    const storage = new MemoryStorage()
    const defaults = defaultScenePreferences()
    storage.setItem('scene', '{not valid JSON')
    const store = createLocalStorageStore('scene', defaults, { storage, parse: parseScenePreferences })

    expect(store.get()).toEqual(defaults)
    expect(storage.getItem('scene')).toBe(JSON.stringify(defaults))
  })

  it('resets null data instead of treating it as a persisted object', () => {
    const storage = new MemoryStorage()
    const defaults = defaultScenePreferences()
    storage.setItem('scene', JSON.stringify(null))
    const store = createLocalStorageStore('scene', defaults, {
      storage,
      parse: parseScenePreferences,
    })

    expect(store.get()).toEqual(defaults)
    expect(storage.getItem('scene')).toBe(JSON.stringify(defaults))
  })

  it('resets an array instead of treating it as a persisted object', () => {
    const storage = new MemoryStorage()
    const defaults = defaultScenePreferences()
    storage.setItem('scene', JSON.stringify([]))
    const store = createLocalStorageStore('scene', defaults, {
      storage,
      parse: parseScenePreferences,
    })

    expect(store.get()).toEqual(defaults)
    expect(storage.getItem('scene')).toBe(JSON.stringify(defaults))
  })

  it('resets an object with an invalid field shape', () => {
    const storage = new MemoryStorage()
    const defaults = defaultScenePreferences()
    storage.setItem('scene', JSON.stringify({ gridVisible: 'yes', selectedSensorIds: [] }))
    const store = createLocalStorageStore('scene', defaults, {
      storage,
      parse: parseScenePreferences,
    })

    expect(store.get()).toEqual(defaults)
    expect(storage.getItem('scene')).toBe(JSON.stringify(defaults))
  })

  it('resets to defaults when a storage read throws and writing remains available', () => {
    const storage = new ReadFailingStorage()
    const defaults = defaultScenePreferences()
    const store = createLocalStorageStore('scene', defaults, {
      storage,
      parse: parseScenePreferences,
    })

    expect(store.get()).toEqual(defaults)
    expect(storage.savedValue()).toBe(JSON.stringify(defaults))
  })

  it('keeps default values isolated from values returned by the store', () => {
    const storage = new MemoryStorage()
    const defaults = defaultScenePreferences()
    const store = createLocalStorageStore('scene', defaults, {
      storage,
      parse: parseScenePreferences,
    })

    const value = store.get()
    value.gridVisible = false
    value.selectedSensorIds.push('S-02')

    expect(defaults).toEqual(defaultScenePreferences())
    expect(store.reset()).toEqual(defaultScenePreferences())
  })

  it('writes updates and can reset them back to the default value', () => {
    const storage = new MemoryStorage()
    const defaults = defaultScenePreferences()
    const store = createLocalStorageStore('scene', defaults, {
      storage,
      parse: parseScenePreferences,
    })

    store.set({ gridVisible: false, selectedSensorIds: ['S-03'] })
    expect(storage.getItem('scene')).toBe(JSON.stringify({ gridVisible: false, selectedSensorIds: ['S-03'] }))

    store.reset()
    expect(store.get()).toEqual(defaults)
    expect(storage.getItem('scene')).toBe(JSON.stringify(defaults))
  })
})
