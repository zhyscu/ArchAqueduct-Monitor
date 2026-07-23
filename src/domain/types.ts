export type ConstructionStageStatus = 'not-started' | 'in-progress' | 'completed' | 'delayed'

export interface ConstructionStagePlan {
  id: string
  name: string
  sequence: number
  plannedStartAt: string
  plannedEndAt: string
  status: ConstructionStageStatus
  description?: string
  loadRatio?: number
}

/** A parsed finite-element model that can be selected by a construction-stage plan. */
export interface UploadedFemModel {
  id: string
  name: string
  elementIds: number[]
  uploadedAt: string
}

/** The persisted upload-page representation of one construction-stage plan. */
export interface ConstructionStagePlanRecord {
  id: string
  name: string
  femModelId: string
  femModelName: string
  activatedElementExpression: string
  activatedElementIds: number[]
  resultFileName: string
  resultFileSize: string
  createdAt: string
}

export interface UploadHistoryRecord {
  id: string
  name: string
  category: '有限元模型' | '监测点数据'
  size: string
  uploadedAt: string
}

export interface SceneCameraConfiguration {
  position: readonly [number, number, number]
  target: readonly [number, number, number]
}

export interface SceneConfiguration {
  id: string
  name: string
  camera: SceneCameraConfiguration
  gridVisible: boolean
  sensorsVisible: boolean
  labelsVisible: boolean
  autoRotate: boolean
}

/** The transport through which a configured scene receives monitoring data. */
export type SceneDataAccessProtocol = 'mqtt' | 'http' | 'websocket'

/**
 * Persisted configuration for the data sources used by a monitoring scene.
 * The duplicated display names let persistence validation detect stale or tampered bindings.
 */
export interface SceneConfigurationRecord {
  id: string
  name: string
  femModelId: string
  femModelName: string
  stagePlanId: string
  stagePlanName: string
  monitoringPointIds: string[]
  dataAccessEndpoint: string
  dataAccessProtocol: SceneDataAccessProtocol
  createdAt: string
  updatedAt: string
}

export type WarningStatus = 'active' | 'acknowledged' | 'resolved'
export type WarningSeverity = 'info' | 'warning' | 'critical'

export interface WarningRecord {
  id: string
  title: string
  message: string
  severity: WarningSeverity
  status: WarningStatus
  sourceId?: string
  createdAt: string
  acknowledgedAt?: string
  resolvedAt?: string
}

export type NotificationChannel = 'in-app' | 'email' | 'sms'

export interface NotificationRecipient {
  id: string
  name: string
  channels: NotificationChannel[]
  email?: string
  phone?: string
  warningSeverities: WarningSeverity[]
  enabled: boolean
}

export interface TimeMarker {
  id: string
  label: string
  timestamp: string
  description?: string
  stagePlanId?: string
}

export type AccountRole = 'administrator' | 'engineer' | 'viewer'

export interface Account {
  id: string
  username: string
  displayName: string
  role: AccountRole
  email?: string
  active: boolean
  lastSignedInAt?: string
}
