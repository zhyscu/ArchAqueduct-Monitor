import { describe, expect, it } from 'vitest'
import {
  SCENE_VIEW_OPTIONS,
  cameraDistanceForZoom,
  getCameraPreset,
  nextZoomPercent,
} from './sceneView'

describe('scene view helpers', () => {
  it('defines the five named model views with perspective as the default', () => {
    expect(SCENE_VIEW_OPTIONS.map(option => option.id)).toEqual([
      'perspective',
      'front',
      'side',
      'top',
      'free',
    ])
    expect(SCENE_VIEW_OPTIONS[0]).toMatchObject({
      id: 'perspective',
      label: '默认视角（45°轴测）',
    })
  })

  it('returns finite camera poses scaled to the model span', () => {
    for (const option of SCENE_VIEW_OPTIONS) {
      const preset = getCameraPreset(option.id, 100)
      expect(preset.position).toHaveLength(3)
      expect(preset.target).toEqual([0, 0, 0])
      expect(preset.position.every(Number.isFinite)).toBe(true)
      expect(preset.up.every(Number.isFinite)).toBe(true)
    }

    expect(getCameraPreset('front', 100).position).toEqual([0, 8, 150])
    expect(getCameraPreset('side', 100).position).toEqual([150, 8, 0])
    expect(getCameraPreset('top', 100)).toMatchObject({
      position: [0, 150, 0],
      up: [0, 0, -1],
    })
  })

  it('clamps zoom steps and converts zoom percentage to camera distance', () => {
    expect(nextZoomPercent(100, 'in')).toBe(110)
    expect(nextZoomPercent(100, 'out')).toBe(90)
    expect(nextZoomPercent(245, 'in')).toBe(250)
    expect(nextZoomPercent(45, 'out')).toBe(40)
    expect(cameraDistanceForZoom(120, 100)).toBe(120)
    expect(cameraDistanceForZoom(120, 200)).toBe(60)
  })
})
