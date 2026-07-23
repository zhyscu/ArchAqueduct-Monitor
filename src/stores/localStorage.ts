/** The portion of the Web Storage API used by the persistent stores. */
export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface LocalStorageStoreOptions<T> {
  /** Use an alternative storage implementation, for example during server rendering or tests. */
  storage?: StorageLike | null
  /** Converts validated persisted JSON into the expected domain type, or returns null to reset it. */
  parse: (value: unknown) => T | null
}

export interface LocalStorageStore<T> {
  get(): T
  set(value: T): T
  reset(): T
}

function getBrowserStorage(): StorageLike | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

/**
 * Creates a small framework-independent store backed by localStorage.
 * Missing, malformed, or rejected data is replaced with the supplied defaults.
 */
export function createLocalStorageStore<T>(
  key: string,
  defaults: T,
  options: LocalStorageStoreOptions<T>,
): LocalStorageStore<T> {
  const storage = options.storage === undefined ? getBrowserStorage() : options.storage
  const serializedDefaults = JSON.stringify(defaults)

  if (serializedDefaults === undefined) {
    throw new TypeError('LocalStorage store defaults must be JSON serializable')
  }

  const createDefaults = (): T => JSON.parse(serializedDefaults) as T

  const write = (value: T): T => {
    try {
      const serialized = JSON.stringify(value)
      if (storage && serialized !== undefined) {
        storage.setItem(key, serialized)
      }
    } catch {
      // Storage can be unavailable, full, or reject access. Keep the caller's state usable.
    }
    return value
  }

  const reset = (): T => write(createDefaults())

  return {
    get(): T {
      let serialized: string | null = null
      try {
        serialized = storage?.getItem(key) ?? null
      } catch {
        return reset()
      }

      if (serialized === null) {
        return reset()
      }

      try {
        const parsed: unknown = JSON.parse(serialized)
        const value = options.parse(parsed)
        if (value === null) {
          return reset()
        }
        return value
      } catch {
        return reset()
      }
    },
    set(value: T): T {
      return write(value)
    },
    reset,
  }
}
