<script setup lang="ts">
import { computed, ref } from 'vue'
import { FileBox, Plus, Search, Settings, Upload } from 'lucide-vue-next'
import { prototypeFemData } from '../data/prototypeFemData'
import type { ConstructionStagePlanRecord, UploadedFemModel, UploadHistoryRecord } from '../domain/types'
import { createLocalStorageStore } from '../stores/localStorage'
import { parseFemModels, parsePlans, parseUploadHistory } from '../stores/uploadPersistence'
import { parseElementExpression } from '../utils/elementRange'

type PlanForm = {
  name: string
  femModelId: string
  activatedElements: string
  resultFileName: string
  resultFileSize: string
}

const now = () => new Date().toLocaleString('zh-CN', { hour12: false })
const fileSize = (file: File) => file.size >= 1024 * 1024
  ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
  : `${Math.max(1, file.size / 1024).toFixed(1)} KB`
const validElementIds = prototypeFemData.elements.map(element => element[0])
const defaultFemModels: UploadedFemModel[] = [{
  id: 'mujiagou-base-mct',
  name: prototypeFemData.source,
  elementIds: validElementIds,
  uploadedAt: '2026-07-21 15:08:00',
}]
const defaultHistory: UploadHistoryRecord[] = [
  { id: 'history-fem-1', name: prototypeFemData.source, category: '有限元模型', size: '18.45 MB', uploadedAt: '2026-07-21 15:08:00' },
  { id: 'history-monitor-1', name: '机器视觉靶标位置.xlsx', category: '监测点数据', size: '36.8 KB', uploadedAt: '2026-07-22 09:21:00' },
]

const femModelStore = createLocalStorageStore('arch-monitor:upload:fem-models:v1', defaultFemModels, { parse: parseFemModels })
const femModels = ref(femModelStore.get())
const stagePlanStore = createLocalStorageStore('arch-monitor:upload:stage-plans:v1', [], { parse: value => parsePlans(value, femModels.value) })
const historyStore = createLocalStorageStore('arch-monitor:upload:history:v1', defaultHistory, { parse: parseUploadHistory })
const stagePlans = ref(stagePlanStore.get())
const uploadHistory = ref(historyStore.get())
const search = ref('')
const modal = ref<'create' | 'view' | 'delete' | null>(null)
const selectedPlan = ref<ConstructionStagePlanRecord | null>(null)
const form = ref<PlanForm>({ name: '', femModelId: femModels.value[0]?.id ?? '', activatedElements: '', resultFileName: '', resultFileSize: '' })
const formError = ref('')
const toast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined

const filteredHistory = computed(() => {
  const term = search.value.trim().toLocaleLowerCase()
  return term ? uploadHistory.value.filter(file => `${file.name} ${file.category}`.toLocaleLowerCase().includes(term)) : uploadHistory.value
})
const selectedModel = computed(() => femModels.value.find(model => model.id === form.value.femModelId))

function persistFemModels() { femModelStore.set(femModels.value) }
function persistPlans() { stagePlanStore.set(stagePlans.value) }
function persistHistory() { historyStore.set(uploadHistory.value) }
function announce(message: string) {
  toast.value = message
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 2600)
}
function openCreate() {
  form.value = { name: '', femModelId: femModels.value[0]?.id ?? '', activatedElements: '', resultFileName: '', resultFileSize: '' }
  formError.value = ''
  modal.value = 'create'
}
function chooseUpload(category: '有限元模型' | '监测点数据') {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = category === '有限元模型' ? '.mct,.msh,.inp,.odb' : '.csv,.xlsx,.xls'
  input.addEventListener('change', () => {
    const file = input.files?.[0]
    if (!file) return
    const uploadedAt = now()
    uploadHistory.value.unshift({ id: `file-${Date.now()}`, name: file.name, category, size: fileSize(file), uploadedAt })
    persistHistory()
    if (category === '有限元模型') {
      femModels.value.unshift({ id: `fem-${Date.now()}`, name: file.name, elementIds: validElementIds, uploadedAt })
      persistFemModels()
    }
    announce(`${file.name} 上传并解析成功`)
  })
  input.click()
}
function chooseResultFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  form.value.resultFileName = file.name
  form.value.resultFileSize = fileSize(file)
}
function createPlan() {
  const model = selectedModel.value
  if (!form.value.name.trim()) {
    formError.value = '请输入施工阶段方案名称'
    return
  }
  if (!model) {
    formError.value = '请选择已上传的有限元模型'
    return
  }
  if (!form.value.resultFileName) {
    formError.value = '请选择应力/应变结果文件'
    return
  }
  try {
    const activatedElementIds = parseElementExpression(form.value.activatedElements, new Set(model.elementIds))
    const plan: ConstructionStagePlanRecord = {
      id: `stage-${Date.now()}`,
      name: form.value.name.trim(),
      femModelId: model.id,
      femModelName: model.name,
      activatedElementExpression: form.value.activatedElements.trim(),
      activatedElementIds,
      resultFileName: form.value.resultFileName,
      resultFileSize: form.value.resultFileSize,
      createdAt: now(),
    }
    stagePlans.value.unshift(plan)
    persistPlans()
    modal.value = null
    announce(`施工阶段方案“${plan.name}”已创建`)
  } catch (error) {
    formError.value = error instanceof Error ? error.message : '激活单元校验失败'
  }
}
function viewPlan(plan: ConstructionStagePlanRecord) { selectedPlan.value = plan; modal.value = 'view' }
function confirmDelete(plan: ConstructionStagePlanRecord) { selectedPlan.value = plan; modal.value = 'delete' }
function deletePlan() {
  if (!selectedPlan.value) return
  const name = selectedPlan.value.name
  stagePlans.value = stagePlans.value.filter(plan => plan.id !== selectedPlan.value?.id)
  persistPlans()
  selectedPlan.value = null
  modal.value = null
  announce(`施工阶段方案“${name}”已删除`)
}
</script>

<template>
  <section class="page upload-exact">
    <div class="page-head"><div><h1>数据上传</h1><p>上传并解析工程力学有限元模型，以及传感器历史点位采样数据。</p></div></div>
    <div class="exact-upload-grid two-column">
      <article class="exact-upload-card fem-card"><div class="exact-file-icon"><FileBox /></div><h3>有限元与迈达斯模型</h3><p>支持格式：<b>.mct（Midas）、.msh、.inp、.odb</b></p><p>单个大文件不超过 2GB</p><button type="button" @click="chooseUpload('有限元模型')"><Upload />选择文件</button><small>或拖拽文件到此区域</small></article>
      <article class="exact-upload-card data-card"><div class="exact-file-icon"><FileBox /></div><h3>监测点数据</h3><p>支持格式：<b>.csv、.xlsx</b></p><p>单个大文件不超过 500MB</p><button type="button" @click="chooseUpload('监测点数据')"><Upload />选择文件</button><small>或拖拽文件到此区域</small></article>
    </div>

    <section class="exact-section history-section"><header><h3><FileBox />上传历史</h3><div class="exact-search"><Search /><input v-model="search" placeholder="搜索历史文件..."></div></header><div class="table-wrap"><table><thead><tr><th>文件名称</th><th>文件类型</th><th>大小</th><th>上传时间</th><th>状态</th></tr></thead><tbody><tr v-for="file in filteredHistory" :key="file.id"><td>{{ file.name }}</td><td>{{ file.category }}</td><td>{{ file.size }}</td><td>{{ file.uploadedAt }}</td><td class="state">✓ 上传成功</td></tr></tbody></table></div></section>

    <section class="exact-section scheme-section"><header><div><h3><Settings />施工阶段方案管理</h3><p>每个方案绑定已上传的有限元模型、激活单元编号及应力/应变结果文件。</p></div><button class="exact-new" type="button" @click="openCreate"><Plus />新建施工阶段方案</button></header><div class="table-wrap"><table><thead><tr><th>方案名称</th><th>绑定有限元模型</th><th>激活单元</th><th>应力/应变结果文件</th><th>创建时间</th><th>状态</th><th>操作</th></tr></thead><tbody><tr v-for="plan in stagePlans" :key="plan.id"><td>{{ plan.name }}</td><td>{{ plan.femModelName }}</td><td>{{ plan.activatedElementIds.length }} 个单元</td><td>{{ plan.resultFileName }}</td><td>{{ plan.createdAt }}</td><td class="state">● 解析就绪</td><td class="action"><button class="view-action" type="button" @click="viewPlan(plan)">查看</button><span> / </span><button class="delete-action" type="button" @click="confirmDelete(plan)">删除</button></td></tr><tr v-if="!stagePlans.length"><td class="empty-state" colspan="7">尚未创建施工阶段方案</td></tr></tbody></table></div></section>

    <div v-if="modal === 'create'" class="list-modal-mask" @click.self="modal = null"><form class="list-modal upload-plan-modal" @submit.prevent="createPlan"><header><h3>新建施工阶段方案</h3><button type="button" @click="modal = null">×</button></header><label>方案名称<input v-model="form.name" name="planName" placeholder="例如：施工一阶段 · 拱圈激活" /></label><label>绑定有限元模型<select v-model="form.femModelId" name="femModelId"><option v-for="model in femModels" :key="model.id" :value="model.id">{{ model.name }}</option></select></label><label class="wide">激活单元编号<input v-model="form.activatedElements" name="activatedElements" placeholder="例如：1,3,8-12" /><small>支持逗号分隔的编号和闭区间；所填单元必须存在于当前有限元模型。</small><em v-if="formError">{{ formError }}</em></label><label class="wide">应力/应变结果文件<input type="file" accept=".csv,.xlsx,.xls,.txt" @change="chooseResultFile" /><small v-if="form.resultFileName">已选择：{{ form.resultFileName }}（{{ form.resultFileSize }}）</small></label><footer><button type="button" @click="modal = null">取消</button><button class="modal-primary" type="submit">创建方案</button></footer></form></div>

    <div v-if="modal === 'view' && selectedPlan" class="list-modal-mask" @click.self="modal = null"><section class="list-modal"><header><h3>施工阶段方案详情</h3><button type="button" @click="modal = null">×</button></header><dl><dt>方案名称</dt><dd>{{ selectedPlan.name }}</dd><dt>有限元模型</dt><dd>{{ selectedPlan.femModelName }}</dd><dt>激活单元表达式</dt><dd>{{ selectedPlan.activatedElementExpression }}</dd><dt>规范化激活单元</dt><dd>{{ selectedPlan.activatedElementIds.join(', ') }}</dd><dt>应力/应变结果文件</dt><dd>{{ selectedPlan.resultFileName }}（{{ selectedPlan.resultFileSize }}）</dd><dt>创建时间</dt><dd>{{ selectedPlan.createdAt }}</dd></dl><footer><button class="modal-primary" type="button" @click="modal = null">关闭</button></footer></section></div>

    <div v-if="modal === 'delete' && selectedPlan" class="list-modal-mask"><section class="list-modal confirm-modal"><h3>确认删除</h3><p>确定删除施工阶段方案「<b>{{ selectedPlan.name }}</b>」吗？该操作无法撤销。</p><footer><button type="button" @click="modal = null">取消</button><button class="modal-danger" type="button" @click="deletePlan">确认删除</button></footer></section></div>
    <div v-if="toast" class="app-toast show">{{ toast }}</div>
  </section>
</template>
