import { describe, expect, it } from 'vitest'
import type { ConstructionStagePlanRecord, UploadedFemModel } from '../domain/types'
import { parseFemModels, parsePlans } from './uploadPersistence'
import { createLocalStorageStore, type StorageLike } from './localStorage'

const femModel: UploadedFemModel = {
  id: 'fem-1',
  name: 'arch.mct',
  elementIds: [1, 2, 3, 4],
  uploadedAt: '2026-07-23 10:00:00',
}

const plan: ConstructionStagePlanRecord = {
  id: 'stage-1',
  name: '施工一阶段',
  femModelId: 'fem-1',
  femModelName: 'arch.mct',
  activatedElementExpression: '1, 3-4',
  activatedElementIds: [1, 3, 4],
  resultFileName: 'stage-1-stress.csv',
  resultFileSize: '1.2 MB',
  createdAt: '2026-07-23 10:00:00',
}

class MemoryStorage implements StorageLike {
  private readonly values = new Map<string, string>()
  getItem(key: string): string | null { return this.values.get(key) ?? null }
  setItem(key: string, value: string): void { this.values.set(key, value) }
  removeItem(key: string): void { this.values.delete(key) }
}

describe('upload persistence parsers', () => {
  const pollutedFemModelRecords: unknown[] = [
    [{ ...femModel, elementIds: [] }],
    [{ ...femModel, elementIds: [1, 1] }],
    [{ ...femModel, elementIds: [0, 1] }],
    [femModel, { ...femModel, name: 'duplicate-id.mct' }],
  ]
  it.each(pollutedFemModelRecords)('rejects polluted FEM model records', (value) => {
    expect(parseFemModels(value)).toBeNull()
  })

  const pollutedPlans: unknown[] = [
    [{ ...plan, femModelId: 'missing' }],
    [{ ...plan, femModelName: 'forged-name.mct' }],
    [{ ...plan, activatedElementExpression: '1,1-3' }],
    [{ ...plan, activatedElementIds: [1, 3] }],
    [{ ...plan, activatedElementIds: [1, 3, 3] }],
    [{ ...plan, activatedElementIds: [1, 3, 99] }],
  ]
  it.each(pollutedPlans)('rejects polluted construction-stage plans', (value) => {
    expect(parsePlans(value, [femModel])).toBeNull()
  })

  it('accepts plans only when their normalized expression matches the selected FEM model', () => {
    expect(parsePlans([plan], [femModel])).toEqual([plan])
  })

  it('resets a corrupted persisted plan list to an isolated default', () => {
    const storage = new MemoryStorage()
    storage.setItem('plans', JSON.stringify([{ ...plan, activatedElementIds: [1, 99] }]))
    const store = createLocalStorageStore('plans', [], {
      storage,
      parse: value => parsePlans(value, [femModel]),
    })

    expect(store.get()).toEqual([])
    expect(storage.getItem('plans')).toBe('[]')
  })
})
