import type { ConstructionStagePlanRecord, UploadedFemModel, UploadHistoryRecord } from '../domain/types'
import { parseElementExpression } from '../utils/elementRange'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isNonBlankString = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0

function parseUniquePositiveIds(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0 || !value.every(id => Number.isSafeInteger(id) && id > 0)) {
    return null
  }

  const ids = value as number[]
  return new Set(ids).size === ids.length ? ids : null
}

/** Validates the persisted FEM-model index before it is used to validate plans. */
export function parseFemModels(value: unknown): UploadedFemModel[] | null {
  if (!Array.isArray(value)) return null

  const models: UploadedFemModel[] = []
  const modelIds = new Set<string>()
  for (const valueItem of value) {
    if (!isRecord(valueItem) || !isNonBlankString(valueItem.id) || !isNonBlankString(valueItem.name) || !isNonBlankString(valueItem.uploadedAt)) {
      return null
    }
    const id = valueItem.id as string
    const name = valueItem.name as string
    const uploadedAt = valueItem.uploadedAt as string
    const elementIds = parseUniquePositiveIds(valueItem.elementIds)
    if (!elementIds || modelIds.has(id)) return null
    modelIds.add(id)
    models.push({ id, name, elementIds, uploadedAt })
  }
  return models
}

/**
 * Validates persisted plans against the current, already-validated FEM model index.
 * Storing both expression and normalized IDs lets the parser detect tampering.
 */
export function parsePlans(value: unknown, femModels: unknown): ConstructionStagePlanRecord[] | null {
  if (!Array.isArray(value)) return null
  const verifiedFemModels = parseFemModels(femModels)
  if (verifiedFemModels === null) return null
  const femModelsById = new Map(verifiedFemModels.map(model => [model.id, model]))
  const planIds = new Set<string>()
  const plans: ConstructionStagePlanRecord[] = []

  for (const valueItem of value) {
    if (!isRecord(valueItem) || !['id', 'name', 'femModelId', 'femModelName', 'activatedElementExpression', 'resultFileName', 'resultFileSize', 'createdAt'].every(key => isNonBlankString(valueItem[key]))) {
      return null
    }
    const id = valueItem.id as string
    const name = valueItem.name as string
    const femModelId = valueItem.femModelId as string
    const femModelName = valueItem.femModelName as string
    const activatedElementExpression = valueItem.activatedElementExpression as string
    const resultFileName = valueItem.resultFileName as string
    const resultFileSize = valueItem.resultFileSize as string
    const createdAt = valueItem.createdAt as string
    const activatedElementIds = parseUniquePositiveIds(valueItem.activatedElementIds)
    const model = femModelsById.get(femModelId)
    if (!activatedElementIds || !model || model.name !== femModelName || planIds.has(id)) {
      return null
    }

    try {
      const normalizedIds = parseElementExpression(activatedElementExpression, new Set(model.elementIds))
      if (normalizedIds.length !== activatedElementIds.length || normalizedIds.some((id, index) => id !== activatedElementIds[index])) {
        return null
      }
    } catch {
      return null
    }

    planIds.add(id)
    plans.push({
      id,
      name,
      femModelId,
      femModelName,
      activatedElementExpression,
      activatedElementIds,
      resultFileName,
      resultFileSize,
      createdAt,
    })
  }
  return plans
}

export function parseUploadHistory(value: unknown): UploadHistoryRecord[] | null {
  if (!Array.isArray(value)) return null
  const records: UploadHistoryRecord[] = []
  const recordIds = new Set<string>()
  for (const valueItem of value) {
    if (!isRecord(valueItem) || !isNonBlankString(valueItem.id) || !isNonBlankString(valueItem.name) || !isNonBlankString(valueItem.size) || !isNonBlankString(valueItem.uploadedAt) || (valueItem.category !== '有限元模型' && valueItem.category !== '监测点数据')) {
      return null
    }
    const id = valueItem.id as string
    if (recordIds.has(id)) return null
    recordIds.add(id)
    records.push({ id, name: valueItem.name as string, category: valueItem.category, size: valueItem.size as string, uploadedAt: valueItem.uploadedAt as string })
  }
  return records
}
