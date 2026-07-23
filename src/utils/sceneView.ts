export type SceneViewId = 'perspective' | 'front' | 'side' | 'top' | 'free'
export type ZoomDirection = 'in' | 'out'
export type VectorTuple = [number, number, number]

export interface SceneViewOption {
  id: SceneViewId
  label: string
}

export interface CameraPreset {
  position: VectorTuple
  target: VectorTuple
  up: VectorTuple
}

export const SCENE_VIEW_OPTIONS: readonly SceneViewOption[] = [
  { id: 'perspective', label: '默认视角（45°轴测）' },
  { id: 'front', label: '正视图' },
  { id: 'side', label: '侧视图' },
  { id: 'top', label: '俯视图' },
  { id: 'free', label: '自定义／自由旋转' },
]

export const DEFAULT_SCENE_VIEW: SceneViewId = 'perspective'
export const DEFAULT_ZOOM_PERCENT = 100
export const MIN_ZOOM_PERCENT = 40
export const MAX_ZOOM_PERCENT = 250

export function getCameraPreset(view: SceneViewId, modelSpan: number): CameraPreset {
  const span = Number.isFinite(modelSpan) && modelSpan > 0 ? modelSpan : 1
  const target: VectorTuple = [0, 0, 0]
  const standardUp: VectorTuple = [0, 1, 0]

  if (view === 'front') return { position: [0, span * 0.08, span * 1.5], target, up: standardUp }
  if (view === 'side') return { position: [span * 1.5, span * 0.08, 0], target, up: standardUp }
  if (view === 'top') return { position: [0, span * 1.5, 0], target, up: [0, 0, -1] }

  return {
    position: [span * 0.68, span * 0.35, span * 0.76],
    target,
    up: standardUp,
  }
}

export function nextZoomPercent(current: number, direction: ZoomDirection): number {
  const safeCurrent = Number.isFinite(current) ? current : DEFAULT_ZOOM_PERCENT
  const stepped = safeCurrent + (direction === 'in' ? 10 : -10)
  return Math.min(MAX_ZOOM_PERCENT, Math.max(MIN_ZOOM_PERCENT, stepped))
}

export function cameraDistanceForZoom(baseDistance: number, zoomPercent: number): number {
  const safeDistance = Number.isFinite(baseDistance) && baseDistance > 0 ? baseDistance : 1
  const safeZoom = Math.min(
    MAX_ZOOM_PERCENT,
    Math.max(MIN_ZOOM_PERCENT, Number.isFinite(zoomPercent) ? zoomPercent : DEFAULT_ZOOM_PERCENT),
  )
  return safeDistance * DEFAULT_ZOOM_PERCENT / safeZoom
}
