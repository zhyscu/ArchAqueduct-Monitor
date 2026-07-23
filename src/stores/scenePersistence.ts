import type { ConstructionStagePlanRecord, SceneConfigurationRecord, SceneDataAccessProtocol, UploadedFemModel } from '../domain/types'
import { parseFemModels, parsePlans } from './uploadPersistence'

type MonitoringPointReference = { id: string }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isNonBlankString = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0

function isEndpointForProtocol(endpoint: string, protocol: SceneDataAccessProtocol): boolean {
  try {
    const url = new URL(endpoint)
    if (!url.hostname) return false
    if (url.port) {
      const port = Number(url.port)
      if (!Number.isSafeInteger(port) || port < 1 || port > 65535) return false
    }
    return protocol === 'mqtt'
      ? url.protocol === 'mqtt:' || url.protocol === 'mqtts:'
      : protocol === 'http'
        ? url.protocol === 'http:' || url.protocol === 'https:'
        : url.protocol === 'ws:' || url.protocol === 'wss:'
  } catch {
    return false
  }
}

/**
 * Validates persisted scene records against the current FEM models, stage plans, and monitor-point dataset.
 * Every reference is intentionally checked at read time so stale scene state is reset instead of silently reused.
 */
export function parseSceneConfigurations(
  value: unknown,
  femModels: unknown,
  stagePlans: unknown,
  monitoringPoints: readonly MonitoringPointReference[],
): SceneConfigurationRecord[] | null {
  if (!Array.isArray(value)) return null
  const verifiedFemModels = parseFemModels(femModels)
  const verifiedStagePlans = parsePlans(stagePlans, verifiedFemModels)
  if (verifiedFemModels === null || verifiedStagePlans === null) return null

  const femModelsById = new Map<string, UploadedFemModel>(verifiedFemModels.map(model => [model.id, model]))
  const plansById = new Map<string, ConstructionStagePlanRecord>(verifiedStagePlans.map(plan => [plan.id, plan]))
  const availablePointIds = new Set(monitoringPoints.map(point => point.id).filter(id => isNonBlankString(id)))
  if (availablePointIds.size !== monitoringPoints.length) return null

  const sceneIds = new Set<string>()
  const sceneNames = new Set<string>()
  const scenes: SceneConfigurationRecord[] = []
  for (const item of value) {
    if (!isRecord(item) || ![
      'id', 'name', 'femModelId', 'femModelName', 'stagePlanId', 'stagePlanName',
      'dataAccessEndpoint', 'createdAt', 'updatedAt',
    ].every(key => isNonBlankString(item[key])) || !Array.isArray(item.monitoringPointIds)) {
      return null
    }

    const protocol = item.dataAccessProtocol
    if (protocol !== 'mqtt' && protocol !== 'http' && protocol !== 'websocket') return null
    const id = item.id as string
    const name = (item.name as string).trim()
    const femModelId = item.femModelId as string
    const femModelName = item.femModelName as string
    const stagePlanId = item.stagePlanId as string
    const stagePlanName = item.stagePlanName as string
    const monitoringPointIds = item.monitoringPointIds
    const dataAccessEndpoint = (item.dataAccessEndpoint as string).trim()
    const femModel = femModelsById.get(femModelId)
    const stagePlan = plansById.get(stagePlanId)

    if (!name || sceneIds.has(id) || sceneNames.has(name) || !femModel || femModel.name !== femModelName ||
      !stagePlan || stagePlan.name !== stagePlanName || stagePlan.femModelId !== femModelId ||
      monitoringPointIds.length === 0 || !monitoringPointIds.every(isNonBlankString) ||
      new Set(monitoringPointIds).size !== monitoringPointIds.length ||
      !monitoringPointIds.every(pointId => availablePointIds.has(pointId)) ||
      !isEndpointForProtocol(dataAccessEndpoint, protocol)) {
      return null
    }

    sceneIds.add(id)
    sceneNames.add(name)
    scenes.push({
      id,
      name,
      femModelId,
      femModelName,
      stagePlanId,
      stagePlanName,
      monitoringPointIds: [...monitoringPointIds],
      dataAccessEndpoint,
      dataAccessProtocol: protocol,
      createdAt: item.createdAt as string,
      updatedAt: item.updatedAt as string,
    })
  }
  return scenes
}
