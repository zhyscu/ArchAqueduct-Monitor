import { describe, expect, it } from 'vitest'
import { parseSceneConfigurations } from './scenePersistence'

const femModels = [{
  id: 'fem-1',
  name: 'arch.mct',
  elementIds: [1, 2, 3],
  uploadedAt: '2026-07-23 10:00:00',
}]

const stagePlans = [{
  id: 'stage-1',
  name: '施工一阶段',
  femModelId: 'fem-1',
  femModelName: 'arch.mct',
  activatedElementExpression: '1-3',
  activatedElementIds: [1, 2, 3],
  resultFileName: 'stage-1.csv',
  resultFileSize: '1.2 MB',
  createdAt: '2026-07-23 10:00:00',
}]

const sensors = [{ id: 'RB-01' }, { id: 'FT-02' }]

const scene = {
  id: 'scene-1',
  name: '母家沟拱圈监测场景',
  femModelId: 'fem-1',
  femModelName: 'arch.mct',
  stagePlanId: 'stage-1',
  stagePlanName: '施工一阶段',
  monitoringPointIds: ['RB-01', 'FT-02'],
  dataAccessEndpoint: 'mqtt://gateway.example.com/arch/monitor',
  dataAccessProtocol: 'mqtt',
  createdAt: '2026-07-23 10:00:00',
  updatedAt: '2026-07-23 10:00:00',
}

describe('scene configuration persistence parser', () => {
  it('accepts a scene with valid referenced FEM model, plan, monitoring points, and endpoint', () => {
    expect(parseSceneConfigurations([scene], femModels, stagePlans, sensors)).toEqual([scene])
  })

  const pollutedRecords: unknown[] = [
    [{ ...scene, femModelName: 'forged.mct' }],
    [{ ...scene, stagePlanId: 'stage-missing' }],
    [{ ...scene, monitoringPointIds: ['RB-01', 'missing'] }],
    [{ ...scene, monitoringPointIds: ['RB-01', 'RB-01'] }],
    [{ ...scene, dataAccessEndpoint: 'not-a-url' }],
    [{ ...scene, dataAccessProtocol: 'mqtt', dataAccessEndpoint: 'https://gateway.example.com/arch' }],
    [{ ...scene, dataAccessProtocol: 'mqtt', dataAccessEndpoint: 'mqtt:foo' }],
    [{ ...scene, dataAccessProtocol: 'mqtt', dataAccessEndpoint: 'mqtt://' }],
    [{ ...scene, dataAccessProtocol: 'mqtt', dataAccessEndpoint: 'mqtt:///' }],
    [{ ...scene, dataAccessProtocol: 'mqtt', dataAccessEndpoint: 'mqtt://:1883/arch/monitor' }],
    [scene, { ...scene }],
  ]
  for (const value of pollutedRecords) {
    it('rejects a polluted scene configuration list', () => {
      expect(parseSceneConfigurations(value, femModels, stagePlans, sensors)).toBeNull()
    })
  }
})
