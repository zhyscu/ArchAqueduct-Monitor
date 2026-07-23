<script setup lang="ts">
import { computed, ref } from 'vue'
import { Edit3, Layers, Plus, Search, Trash2 } from 'lucide-vue-next'
import { initialInternalSensors } from '../monitor-data'
import type { SceneConfigurationRecord, SceneDataAccessProtocol } from '../domain/types'
import { createLocalStorageStore } from '../stores/localStorage'
import { parseSceneConfigurations } from '../stores/scenePersistence'
import { parseFemModels, parsePlans } from '../stores/uploadPersistence'

type SceneForm = {
  name: string
  femModelId: string
  stagePlanId: string
  monitoringPointIds: string[]
  dataAccessEndpoint: string
  dataAccessProtocol: SceneDataAccessProtocol
}

const monitoringPoints = initialInternalSensors
const now = () => new Date().toLocaleString('zh-CN', { hour12: false })
const femModelStore = createLocalStorageStore('arch-monitor:upload:fem-models:v1', [], { parse: parseFemModels })
const femModels = ref(femModelStore.get())
const stagePlanStore = createLocalStorageStore('arch-monitor:upload:stage-plans:v1', [], { parse: value => parsePlans(value, femModels.value) })
const stagePlans = ref(stagePlanStore.get())
const sceneStore = createLocalStorageStore('arch-monitor:scene-configurations:v1', [], {
  parse: value => parseSceneConfigurations(value, femModels.value, stagePlans.value, monitoringPoints),
})
const scenes = ref(sceneStore.get())

const search = ref('')
const modal = ref<'create' | 'edit' | 'delete' | null>(null)
const selectedScene = ref<SceneConfigurationRecord | null>(null)
const form = ref<SceneForm>(emptyForm())
const formError = ref('')
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined

function emptyForm(): SceneForm {
  const femModelId = femModels.value[0]?.id ?? ''
  return {
    name: '',
    femModelId,
    stagePlanId: stagePlans.value.find(plan => plan.femModelId === femModelId)?.id ?? '',
    monitoringPointIds: [],
    dataAccessEndpoint: 'mqtt://gateway.example.com/arch/monitor',
    dataAccessProtocol: 'mqtt',
  }
}

const filteredScenes = computed(() => {
  const term = search.value.trim().toLocaleLowerCase()
  return term
    ? scenes.value.filter(scene => `${scene.name} ${scene.femModelName} ${scene.stagePlanName} ${scene.dataAccessEndpoint}`.toLocaleLowerCase().includes(term))
    : scenes.value
})
const plansForSelectedModel = computed(() => stagePlans.value.filter(plan => plan.femModelId === form.value.femModelId))
const monitoringPointTotal = computed(() => scenes.value.reduce((total, scene) => total + scene.monitoringPointIds.length, 0))
const protocolTotal = computed(() => new Set(scenes.value.map(scene => scene.dataAccessProtocol)).size)

function announce(message: string) {
  toast.value = message
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 2600)
}
function persistScenes() { sceneStore.set(scenes.value) }
function openCreate() {
  form.value = emptyForm()
  selectedScene.value = null
  formError.value = ''
  modal.value = 'create'
}
function openEdit(scene: SceneConfigurationRecord) {
  selectedScene.value = scene
  form.value = {
    name: scene.name,
    femModelId: scene.femModelId,
    stagePlanId: scene.stagePlanId,
    monitoringPointIds: [...scene.monitoringPointIds],
    dataAccessEndpoint: scene.dataAccessEndpoint,
    dataAccessProtocol: scene.dataAccessProtocol,
  }
  formError.value = ''
  modal.value = 'edit'
}
function onFemModelChange() {
  form.value.stagePlanId = plansForSelectedModel.value[0]?.id ?? ''
}
function saveScene() {
  const model = femModels.value.find(item => item.id === form.value.femModelId)
  const plan = stagePlans.value.find(item => item.id === form.value.stagePlanId)
  const name = form.value.name.trim()
  if (!name) {
    formError.value = '请输入场景名称。'
    return
  }
  if (scenes.value.some(scene => scene.name === name && scene.id !== selectedScene.value?.id)) {
    formError.value = '场景名称已存在，请使用不同名称。'
    return
  }
  if (!model || !plan || plan.femModelId !== model.id) {
    formError.value = '请选择与有限元模型一致的施工阶段方案。'
    return
  }
  if (!form.value.monitoringPointIds.length) {
    formError.value = '请至少选择一个监测点。'
    return
  }

  const timestamp = now()
  const candidate: SceneConfigurationRecord = {
    id: selectedScene.value?.id ?? `scene-${Date.now()}`,
    name,
    femModelId: model.id,
    femModelName: model.name,
    stagePlanId: plan.id,
    stagePlanName: plan.name,
    monitoringPointIds: [...form.value.monitoringPointIds],
    dataAccessEndpoint: form.value.dataAccessEndpoint.trim(),
    dataAccessProtocol: form.value.dataAccessProtocol,
    createdAt: selectedScene.value?.createdAt ?? timestamp,
    updatedAt: timestamp,
  }
  if (parseSceneConfigurations([candidate], femModels.value, stagePlans.value, monitoringPoints) === null) {
    formError.value = '请检查数据接口地址、协议和监测点配置。'
    return
  }

  const isEdit = modal.value === 'edit'
  scenes.value = isEdit
    ? scenes.value.map(scene => scene.id === candidate.id ? candidate : scene)
    : [candidate, ...scenes.value]
  persistScenes()
  modal.value = null
  selectedScene.value = null
  announce(isEdit ? `场景“${candidate.name}”已更新` : `场景“${candidate.name}”已创建`)
}
function requestDelete(scene: SceneConfigurationRecord) {
  selectedScene.value = scene
  modal.value = 'delete'
}
function deleteScene() {
  const scene = selectedScene.value
  if (!scene) return
  scenes.value = scenes.value.filter(item => item.id !== scene.id)
  persistScenes()
  selectedScene.value = null
  modal.value = null
  announce(`场景“${scene.name}”已删除`)
}
</script>

<template>
  <section class="page exact-page scene-list-page">
    <div class="page-head">
      <div>
        <h1>场景配置</h1>
        <p>将有限元模型、施工阶段、监测点与数据接入接口组合为可追溯的监测场景。</p>
      </div>
      <button class="blue-action" type="button" :disabled="!femModels.length || !stagePlans.length" @click="openCreate">
        <Plus />新建配置场景
      </button>
    </div>
    <p v-if="!femModels.length || !stagePlans.length" class="scene-prerequisite">请先在“数据上传”中准备有限元模型和施工阶段方案，再创建场景。</p>

    <div class="scene-stat-grid">
      <article><span>场景总数</span><strong>{{ scenes.length }}</strong><small>已持久化配置</small></article>
      <article><span>已绑定监测点</span><strong>{{ monitoringPointTotal }}</strong><small>跨场景累计</small></article>
      <article><span>数据接入协议</span><strong>{{ protocolTotal }}</strong><small>当前使用种类</small></article>
    </div>

    <section class="scene-list-card">
      <header>
        <div><h3><Layers />场景配置列表</h3><p>所有变更会保存到本机，并在刷新后继续保留。</p></div>
        <label class="scene-search"><Search /><input v-model="search" aria-label="搜索场景" placeholder="搜索场景、模型、方案或接口..." /></label>
      </header>
      <div class="scene-table-wrap">
        <table>
          <thead><tr><th>场景名称</th><th>有限元模型</th><th>施工阶段方案</th><th>监测点</th><th>数据接入接口</th><th>协议</th><th>同步状态</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="scene in filteredScenes" :key="scene.id">
              <td><b>{{ scene.name }}</b><small>更新于 {{ scene.updatedAt }}</small></td>
              <td>{{ scene.femModelName }}</td>
              <td>{{ scene.stagePlanName }}</td>
              <td><span class="point-count">{{ scene.monitoringPointIds.length }} 个</span></td>
              <td><code :title="scene.dataAccessEndpoint">{{ scene.dataAccessEndpoint }}</code></td>
              <td><span class="protocol-tag">{{ scene.dataAccessProtocol.toUpperCase() }}</span></td>
              <td><span class="sync-state">● 已同步</span></td>
              <td class="scene-actions"><button type="button" @click="openEdit(scene)"><Edit3 />编辑</button><button class="delete" type="button" @click="requestDelete(scene)"><Trash2 />删除</button></td>
            </tr>
            <tr v-if="!filteredScenes.length"><td colspan="8" class="scene-empty">{{ scenes.length ? '未找到匹配的场景配置。' : '尚未创建场景配置。' }}</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <div v-if="modal === 'create' || modal === 'edit'" class="list-modal-mask" @click.self="modal = null">
      <form class="list-modal scene-form-modal" @submit.prevent="saveScene">
        <header><h3>{{ modal === 'edit' ? '编辑场景配置' : '新建配置场景' }}</h3><button type="button" aria-label="关闭" @click="modal = null">×</button></header>
        <label class="wide">场景名称<input v-model="form.name" name="sceneName" maxlength="60" required placeholder="例如：母家沟拱圈施工一阶段" /></label>
        <label>有限元模型<select v-model="form.femModelId" name="femModelId" required @change="onFemModelChange"><option v-for="model in femModels" :key="model.id" :value="model.id">{{ model.name }}</option></select></label>
        <label>施工阶段方案<select v-model="form.stagePlanId" name="stagePlanId" required :disabled="!plansForSelectedModel.length"><option v-if="!plansForSelectedModel.length" value="">该模型暂无方案</option><option v-for="plan in plansForSelectedModel" :key="plan.id" :value="plan.id">{{ plan.name }}</option></select></label>
        <label class="wide">监测点（可多选）<select v-model="form.monitoringPointIds" name="monitoringPointIds" multiple size="8" required><option v-for="point in monitoringPoints" :key="point.id" :value="point.id">{{ point.id }} · {{ point.name }}（{{ point.type }} / {{ point.unit }}）</option></select><small>按 Ctrl 或 ⌘ 键多选；当前可用 {{ monitoringPoints.length }} 个系统监测点。</small></label>
        <label class="wide">监测数据接入接口<input v-model="form.dataAccessEndpoint" name="dataAccessEndpoint" type="url" required placeholder="mqtt://gateway.example.com/arch/monitor" /><small>MQTT 使用 mqtt:// 或 mqtts://；HTTP 使用 http:// 或 https://；WebSocket 使用 ws:// 或 wss://。</small></label>
        <label>接入协议<select v-model="form.dataAccessProtocol" name="dataAccessProtocol"><option value="mqtt">MQTT</option><option value="http">HTTP / HTTPS</option><option value="websocket">WebSocket</option></select></label>
        <p v-if="formError" class="scene-form-error" role="alert">{{ formError }}</p>
        <footer><button type="button" @click="modal = null">取消</button><button class="modal-primary" type="submit">{{ modal === 'edit' ? '保存修改' : '创建场景' }}</button></footer>
      </form>
    </div>

    <div v-if="modal === 'delete' && selectedScene" class="list-modal-mask">
      <section class="list-modal confirm-modal"><h3>确认删除场景</h3><p>确定删除场景 <b>“{{ selectedScene.name }}”</b> 吗？此操作只会移除该场景配置，不会变更其他场景或原始监测数据。</p><footer><button type="button" @click="modal = null">取消</button><button class="modal-danger" type="button" @click="deleteScene">确认删除</button></footer></section>
    </div>
    <div v-if="toast" class="scene-toast" role="status" aria-live="polite">{{ toast }}</div>
  </section>
</template>

<style scoped>
.scene-list-page{padding:23px 22px 18px}.page-head{margin-bottom:16px}.page-head h1{margin:0 0 4px;font-size:20px;color:#e6edf7}.page-head h1:before{content:'◈';margin-right:9px;color:#38bdf8}.page-head p{margin:0;color:#718099;font-size:10px}.blue-action:disabled{cursor:not-allowed;opacity:.48}.scene-prerequisite{margin:0 0 14px;padding:9px 12px;border:1px solid #6b5421;border-radius:8px;background:#2b2315;color:#edbe5b;font-size:10px}.scene-stat-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:0 0 19px}.scene-stat-grid article{height:78px;padding:15px 17px;border:1px solid #1a2b44;border-radius:12px;background:#10192c}.scene-stat-grid span,.scene-stat-grid small{display:block;color:#718099;font-size:9px}.scene-stat-grid strong{display:block;margin:4px 0 2px;color:#e9f1fb;font-size:22px}.scene-list-card{border:1px solid #16243a;border-radius:14px;background:#10192c;overflow:hidden}.scene-list-card>header{height:66px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;border-bottom:1px solid #18263c}.scene-list-card h3{display:flex;align-items:center;gap:8px;margin:0;color:#e5edf7;font-size:13px}.scene-list-card h3 svg{width:15px;color:#45bdf9}.scene-list-card header p{margin:4px 0 0;color:#64738b;font-size:9px}.scene-search{width:230px;height:29px;display:flex;align-items:center;border:1px solid #1c2a42;border-radius:6px;background:#02091b;padding:0 9px}.scene-search svg{width:14px;color:#59677c}.scene-search input{width:100%;border:0;outline:0;background:transparent;color:#cbd6e4;font-size:10px;padding-left:7px}.scene-table-wrap{overflow:auto}.scene-table-wrap table{width:100%;min-width:1040px;border-collapse:collapse;table-layout:fixed}.scene-table-wrap th{padding:10px 9px;background:#0b1425;color:#66758d;text-align:left;font-size:9px;font-weight:600}.scene-table-wrap td{padding:13px 9px;border-top:1px solid #18263c;color:#9dabbe;font-size:10px;vertical-align:middle}.scene-table-wrap td:nth-child(1){width:15%}.scene-table-wrap td:nth-child(2),.scene-table-wrap td:nth-child(3){width:14%}.scene-table-wrap td:nth-child(4){width:7%}.scene-table-wrap td:nth-child(5){width:21%}.scene-table-wrap td:nth-child(6),.scene-table-wrap td:nth-child(7){width:8%}.scene-table-wrap td:nth-child(8){width:13%}.scene-table-wrap td b{display:block;color:#e1e9f4;font-size:11px}.scene-table-wrap td small{display:block;margin-top:4px;color:#53627a;font-size:8px}.scene-table-wrap code{display:block;overflow:hidden;color:#63c5f4;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:9px;text-overflow:ellipsis;white-space:nowrap}.point-count,.protocol-tag{display:inline-block;border-radius:10px;padding:4px 8px;background:#13263d;color:#8ab8d8;font-size:9px}.protocol-tag{background:#172237;color:#a7b6c9}.sync-state{color:#49d49d;font-size:9px}.scene-actions{white-space:nowrap}.scene-actions button{display:inline-flex;align-items:center;gap:4px;border:0;background:transparent;color:#53bff1;font-size:10px;cursor:pointer}.scene-actions button+button{margin-left:8px}.scene-actions button.delete{color:#f2828c}.scene-actions svg{width:12px}.scene-empty{padding:32px!important;text-align:center;color:#64738b!important}.scene-form-modal{width:610px;display:grid;grid-template-columns:1fr 1fr;gap:13px}.scene-form-modal>header,.scene-form-modal>footer,.scene-form-modal .wide,.scene-form-error{grid-column:1/-1}.scene-form-modal label{display:grid;gap:7px;color:#9aa8bc;font-size:11px}.scene-form-modal input,.scene-form-modal select{min-width:0;height:36px;border:1px solid #2b3a52;border-radius:7px;background:#07101e;color:#dce7f6;padding:0 10px}.scene-form-modal select[multiple]{height:auto;padding:5px}.scene-form-modal option{padding:5px}.scene-form-modal small{color:#637690;line-height:1.45}.scene-form-error{margin:0;color:#f18a92;font-size:11px}.scene-form-modal footer{border-top:1px solid #1c293d;margin:2px -18px -18px;padding:14px 18px 0}.scene-toast{position:fixed;right:22px;bottom:22px;z-index:1001;border:1px solid #257b62;border-radius:8px;background:#103229;color:#6be1aa;box-shadow:0 12px 30px #0008;padding:11px 15px;font-size:11px}@media(max-width:800px){.scene-stat-grid{grid-template-columns:1fr}.scene-list-card>header{height:auto;gap:12px;align-items:flex-start;flex-direction:column;padding:14px 18px}.scene-search{width:100%}.scene-form-modal{width:min(610px,calc(100vw - 32px));grid-template-columns:1fr}}
</style>
