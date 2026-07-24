<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  ALERT_LEVEL_CLASS,
  addNotificationRecipient,
  getAlertStatistics,
  getUnresolvedCount,
  loadNotificationSettings,
  removeNotificationRecipient,
  saveAlerts,
  saveNotificationSettings,
  updateAlertStatus,
  type AlertLevel,
  type AlertRecord,
  type AlertStatus,
  type NotificationRecipient,
} from '../warning-center'

const props = defineProps<{ alerts: AlertRecord[] }>()
const emit = defineEmits<{ alertsChange: [alerts: AlertRecord[]] }>()

const localAlerts = ref(props.alerts.map(alert => ({ ...alert })))
const notificationSettings = ref(loadNotificationSettings(window.localStorage))
const feedback = ref<{ message: string; tone: 'ok' | 'warn' } | null>(null)
const showRecipientDialog = ref(false)
const recipientName = ref('')
const recipientEmail = ref('')
const recipientError = ref('')
const selectedAlert = ref<AlertRecord | null>(null)
const selectedAssignee = ref('')
const selectedAction = ref<'processing' | 'resolved' | 'tracking'>('processing')
const alertError = ref('')

watch(() => props.alerts, alerts => {
  localAlerts.value = alerts.map(alert => ({ ...alert }))
}, { deep: true })

const statistics = computed(() => getAlertStatistics(localAlerts.value))
const unresolvedCount = computed(() => getUnresolvedCount(localAlerts.value))
const resolvedCount = computed(() => localAlerts.value.length - unresolvedCount.value)
const totalCount = computed(() => 157 + localAlerts.value.length)

const levelLabels: Record<AlertLevel, string> = {
  attention: '注意',
  warning: '警告',
  critical: '严重',
}

const statusLabels: Record<AlertStatus, string> = {
  unhandled: '未处理',
  processing: '处理中',
  resolved: '已解决',
}

const assignees = ['系统超级管理员', '工程项目负责人', '现场勘测巡查员']

function showFeedback(message: string, tone: 'ok' | 'warn' = 'ok') {
  feedback.value = { message, tone }
  window.setTimeout(() => {
    if (feedback.value?.message === message) feedback.value = null
  }, 2600)
}

function nextRecipientId(recipients: NotificationRecipient[]): string {
  const next = recipients.reduce((max, recipient) => {
    const value = Number(recipient.id.replace(/\D/g, ''))
    return Number.isFinite(value) ? Math.max(max, value) : max
  }, 0) + 1
  return `REC${String(next).padStart(3, '0')}`
}

function openRecipientDialog() {
  recipientName.value = ''
  recipientEmail.value = ''
  recipientError.value = ''
  showRecipientDialog.value = true
}

function addRecipient() {
  const result = addNotificationRecipient(notificationSettings.value.recipients, {
    id: nextRecipientId(notificationSettings.value.recipients),
    name: recipientName.value,
    email: recipientEmail.value,
  })
  if (!result.ok) {
    recipientError.value = result.error
    return
  }
  notificationSettings.value.recipients = result.recipients
  showRecipientDialog.value = false
  showFeedback('接收人已添加')
}

function deleteRecipient(recipient: NotificationRecipient) {
  if (!window.confirm(`确定删除接收人“${recipient.name}”吗？`)) return
  const result = removeNotificationRecipient(notificationSettings.value.recipients, recipient.id)
  if (!result.ok) {
    showFeedback(result.error, 'warn')
    return
  }
  notificationSettings.value.recipients = result.recipients
  showFeedback('接收人已删除')
}

function saveSettings() {
  const result = saveNotificationSettings(window.localStorage, notificationSettings.value)
  notificationSettings.value = result.settings
  if (result.ok) showFeedback('预警通知设置保存成功')
  else showFeedback(result.error, 'warn')
}

function openAlertDialog(alert: AlertRecord) {
  selectedAlert.value = { ...alert }
  selectedAssignee.value = alert.assignee || assignees[0]
  selectedAction.value = alert.status === 'resolved' ? 'resolved' : alert.status === 'processing' ? 'processing' : 'processing'
  alertError.value = ''
}

function submitAlertAction() {
  const current = selectedAlert.value
  if (!current) return

  let nextStatus: AlertStatus
  let nextAssignee: string
  if (selectedAction.value === 'tracking') {
    nextStatus = current.status === 'processing' ? 'processing' : 'unhandled'
    nextAssignee = current.status === 'processing' ? current.assignee : ''
  } else {
    nextStatus = selectedAction.value
    nextAssignee = selectedAssignee.value.trim()
    if (!nextAssignee) {
      alertError.value = '请选择处理人。'
      return
    }
  }

  const nextAlerts = updateAlertStatus(localAlerts.value, current.id, nextStatus, nextAssignee)
  if (!saveAlerts(window.localStorage, nextAlerts)) {
    alertError.value = '预警处置结果保存失败，请重试。'
    return
  }

  localAlerts.value = nextAlerts
  emit('alertsChange', nextAlerts.map(alert => ({ ...alert })))
  selectedAlert.value = null
  showFeedback(nextStatus === 'resolved' ? '该预警已消警，统计信息已同步更新' : '预警处置状态已更新')
}
</script>

<template>
  <div class="warning-center-content">
    <div class="page-head">
      <div>
        <h1>预警中心</h1>
        <p>实时汇总结构整体监测警报。可配置通知触达机制，并对报警点发起处置跟进。</p>
      </div>
    </div>

    <div v-if="feedback" :class="['warning-feedback', feedback.tone]" role="status">
      {{ feedback.message }}
    </div>

    <div class="warning-top">
      <article class="alarm-summary">
        <h3>报警统计（实时）</h3>
        <div>
          <article class="stat warning-stat alarm-level-critical">
            <span><i />严重报警</span><strong>{{ statistics.critical }}</strong><small>未解决实时数据</small>
          </article>
          <article class="stat warning-stat alarm-level-warning">
            <span><i />警告报警</span><strong>{{ statistics.warning }}</strong><small>未解决实时数据</small>
          </article>
          <article class="stat warning-stat alarm-level-attention">
            <span><i />注意报警</span><strong>{{ statistics.attention }}</strong><small>未解决实时数据</small>
          </article>
          <article class="stat warning-stat normal-stat">
            <span><i />正常运行</span><strong>157</strong><small>实时数据</small>
          </article>
          <div class="donut">
            <b>TOTAL<br><strong>{{ totalCount }}</strong></b>
          </div>
        </div>
      </article>

      <article class="notice-card">
        <header class="notice-card-title">
          <div><h3>预警接收与通知设置</h3><p>维护通知方式及消息接收人员。</p></div>
          <button type="button" class="blue-action" @click.stop="openRecipientDialog">＋ 新增接收人</button>
        </header>
        <div class="notification-methods">
          <label><input v-model="notificationSettings.emailEnabled" type="checkbox"> 邮件通知</label>
          <label><input v-model="notificationSettings.popupEnabled" type="checkbox"> 系统弹窗消息</label>
        </div>
        <div class="recipient-table-wrap">
          <table class="recipient-table">
            <thead><tr><th>序号</th><th>接收人</th><th>邮箱</th><th>操作</th></tr></thead>
            <tbody>
              <tr v-for="(recipient, index) in notificationSettings.recipients" :key="recipient.id">
                <td>{{ index + 1 }}</td><td>{{ recipient.name }}</td><td>{{ recipient.email }}</td>
                <td><button type="button" class="text-danger" @click.stop="deleteRecipient(recipient)">删除</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="notification-save-row">
          <small>最近保存时间：{{ notificationSettings.lastSavedAt || '尚未保存' }}</small>
          <button type="button" class="blue-action" @click.stop="saveSettings">⚙ 保存通知设置</button>
        </div>
      </article>
    </div>

    <article class="alarm-map">
      <h3>结构现场异常报警分布图</h3>
      <div class="alarm-bridge">
        <span class="point alarm-level-critical">D08（左拱脚）</span>
        <span class="point alarm-level-warning">S12（拱脚应变）</span>
        <span class="point alarm-level-attention">C06（腹拱裂缝）</span>
      </div>
    </article>

    <section class="exact-section warning-archive">
      <header>
        <h3>♨ 活动预警消息档案</h3>
        <div>全部报警 ({{ localAlerts.length }})　未解决 ({{ unresolvedCount }})　已消警 ({{ resolvedCount }})</div>
      </header>
      <div class="table-wrap warning-archive-table">
        <table>
          <thead><tr><th>报警时间</th><th>报警等级</th><th>监测点</th><th>监测类别</th><th>监测值</th><th>阈值要求</th><th>处理状态</th><th>处理人</th><th>操作</th></tr></thead>
          <tbody>
            <tr v-for="alert in localAlerts" :key="alert.id">
              <td>{{ alert.alarmTime }}</td>
              <td><span :class="['level-badge', ALERT_LEVEL_CLASS[alert.level]]">{{ levelLabels[alert.level] }}</span></td>
              <td>{{ alert.point }}</td><td>{{ alert.category }}</td><td>{{ alert.value }}</td><td>{{ alert.threshold }}</td>
              <td><span :class="['status-badge', `status-${alert.status}`]">{{ statusLabels[alert.status] }}</span></td>
              <td>{{ alert.status === 'unhandled' ? '' : alert.assignee }}</td>
              <td><button type="button" class="view-action" @click.stop="openAlertDialog(alert)">{{ alert.status === 'unhandled' ? '指派处理' : alert.status === 'processing' ? '继续处理' : '查看' }}</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div v-if="showRecipientDialog" class="warning-modal-mask" @click.self="showRecipientDialog=false">
      <form class="warning-modal" @submit.prevent="addRecipient">
        <header><h3>新增预警接收人</h3><button type="button" @click="showRecipientDialog=false">×</button></header>
        <label>接收人姓名 *<input v-model="recipientName" maxlength="30" required></label>
        <label>邮箱地址 *<input v-model="recipientEmail" type="email" maxlength="80" required></label>
        <p v-if="recipientError" class="warning-form-error">{{ recipientError }}</p>
        <footer><button type="button" @click="showRecipientDialog=false">取消</button><button class="blue-action" type="submit">确认新增</button></footer>
      </form>
    </div>

    <div v-if="selectedAlert" class="warning-modal-mask" @click.self="selectedAlert=null">
      <form class="warning-modal" @submit.prevent="submitAlertAction">
        <header><h3>异常警报排查处置卡</h3><button type="button" @click="selectedAlert=null">×</button></header>
        <dl><dt>异常测点</dt><dd>{{ selectedAlert.point }}</dd><dt>当前状态</dt><dd>{{ statusLabels[selectedAlert.status] }}</dd></dl>
        <label>指派消警排查人<select v-model="selectedAssignee"><option v-for="name in assignees" :key="name">{{ name }}</option></select></label>
        <label>处置方式<select v-model="selectedAction"><option value="processing">设为处理中</option><option value="resolved">确认已闭环解决（消警）</option><option value="tracking">跟踪观察</option></select></label>
        <p v-if="alertError" class="warning-form-error">{{ alertError }}</p>
        <footer><button type="button" @click="selectedAlert=null">取消</button><button class="blue-action" type="submit">递交处理</button></footer>
      </form>
    </div>
  </div>
</template>
