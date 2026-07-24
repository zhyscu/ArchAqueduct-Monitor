export type AlertLevel = 'attention' | 'warning' | 'critical'
export type AlertStatus = 'unhandled' | 'processing' | 'resolved'

export interface AlertRecord {
  id: string
  alarmTime: string
  level: AlertLevel
  point: string
  category: string
  value: string
  threshold: string
  status: AlertStatus
  assignee: string
}

export interface AlertStatistics {
  critical: number
  warning: number
  attention: number
  resolved: number
}

export interface DashboardStatistics {
  critical: number
  warning: number
  attention: number
  normal: number
  total: number
}

export interface NotificationRecipient {
  id: string
  name: string
  email: string
}

export interface NotificationSettings {
  emailEnabled: boolean
  popupEnabled: boolean
  recipients: NotificationRecipient[]
  lastSavedAt: string
}

interface StorageReaderWriter {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const ALERTS_STORAGE_KEY = 'arch-monitor:warning-alerts'
export const NOTIFICATION_SETTINGS_STORAGE_KEY = 'arch-monitor:warning-notification-settings'

export const ALERT_LEVEL_CLASS: Record<AlertLevel, string> = {
  attention: 'alarm-level-attention',
  warning: 'alarm-level-warning',
  critical: 'alarm-level-critical',
}

const WARNING_DASHBOARD_BASELINE = {
  critical: 5,
  warning: 11,
  attention: 16,
  normal: 156,
} as const

export const DEFAULT_ALERTS: AlertRecord[] = [
  {
    id: 'ALT001',
    alarmTime: '2026-07-22 14:38:16',
    level: 'critical',
    point: 'D08 左拱脚水平位移',
    category: '位移',
    value: '5.62 mm',
    threshold: '5.00 mm',
    status: 'unhandled',
    assignee: '',
  },
  {
    id: 'ALT002',
    alarmTime: '2026-07-22 12:16:42',
    level: 'warning',
    point: 'S12 拱脚应变',
    category: '应变',
    value: '184.60 με',
    threshold: '180.00 με',
    status: 'processing',
    assignee: '工程项目负责人',
  },
  {
    id: 'ALT003',
    alarmTime: '2026-07-22 09:04:28',
    level: 'attention',
    point: 'C06 腹拱裂缝',
    category: '裂缝',
    value: '0.16 mm',
    threshold: '0.15 mm',
    status: 'unhandled',
    assignee: '',
  },
  {
    id: 'ALT004',
    alarmTime: '2026-07-21 16:20:11',
    level: 'attention',
    point: 'D03 拱顶竖向位移',
    category: '位移',
    value: '3.18 mm',
    threshold: '3.00 mm',
    status: 'resolved',
    assignee: '现场勘测巡查员',
  },
]

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  emailEnabled: true,
  popupEnabled: true,
  recipients: [
    { id: 'REC001', name: '系统管理员', email: 'admin@company.com' },
    { id: 'REC002', name: '项目负责人', email: 'pm@company.com' },
  ],
  lastSavedAt: '',
}

function cloneAlerts(alerts: AlertRecord[]): AlertRecord[] {
  return alerts.map(alert => ({ ...alert }))
}

function cloneRecipients(recipients: NotificationRecipient[]): NotificationRecipient[] {
  return recipients.map(recipient => ({ ...recipient }))
}

function cloneNotificationSettings(settings: NotificationSettings): NotificationSettings {
  return {
    ...settings,
    recipients: cloneRecipients(settings.recipients),
  }
}

function isAlertRecord(value: unknown): value is AlertRecord {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return typeof record.id === 'string'
    && typeof record.alarmTime === 'string'
    && ['attention', 'warning', 'critical'].includes(String(record.level))
    && typeof record.point === 'string'
    && typeof record.category === 'string'
    && typeof record.value === 'string'
    && typeof record.threshold === 'string'
    && ['unhandled', 'processing', 'resolved'].includes(String(record.status))
    && typeof record.assignee === 'string'
}

function isNotificationRecipient(value: unknown): value is NotificationRecipient {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return typeof record.id === 'string'
    && typeof record.name === 'string'
    && typeof record.email === 'string'
}

function isNotificationSettings(value: unknown): value is NotificationSettings {
  if (!value || typeof value !== 'object') return false
  const settings = value as Record<string, unknown>
  return typeof settings.emailEnabled === 'boolean'
    && typeof settings.popupEnabled === 'boolean'
    && Array.isArray(settings.recipients)
    && settings.recipients.length > 0
    && settings.recipients.every(isNotificationRecipient)
    && typeof settings.lastSavedAt === 'string'
}

export function getAlertStatistics(alerts: AlertRecord[]): AlertStatistics {
  return alerts.reduce<AlertStatistics>((statistics, alert) => {
    if (alert.status === 'resolved') {
      statistics.resolved += 1
      return statistics
    }
    statistics[alert.level] += 1
    return statistics
  }, { critical: 0, warning: 0, attention: 0, resolved: 0 })
}

export function getDashboardStatistics(alerts: AlertRecord[]): DashboardStatistics {
  const active = getAlertStatistics(alerts)
  const dashboard = {
    critical: WARNING_DASHBOARD_BASELINE.critical + active.critical,
    warning: WARNING_DASHBOARD_BASELINE.warning + active.warning,
    attention: WARNING_DASHBOARD_BASELINE.attention + active.attention,
    normal: WARNING_DASHBOARD_BASELINE.normal + active.resolved,
  }
  return {
    ...dashboard,
    total: dashboard.critical + dashboard.warning + dashboard.attention + dashboard.normal,
  }
}

export function getUnresolvedCount(alerts: AlertRecord[]): number {
  return alerts.filter(alert => alert.status !== 'resolved').length
}

export function updateAlertStatus(
  alerts: AlertRecord[],
  id: string,
  status: AlertStatus,
  assignee: string,
): AlertRecord[] {
  return alerts.map(alert => {
    if (alert.id !== id) return { ...alert }
    return {
      ...alert,
      status,
      assignee: status === 'unhandled' ? '' : assignee.trim(),
    }
  })
}

export function loadAlerts(storage: Pick<StorageReaderWriter, 'getItem'>): AlertRecord[] {
  const raw = storage.getItem(ALERTS_STORAGE_KEY)
  if (raw === null) return cloneAlerts(DEFAULT_ALERTS)

  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return cloneAlerts(DEFAULT_ALERTS)
    if (parsed.length === 0) return []
    const alerts = parsed.filter(isAlertRecord).map(alert => ({
      ...alert,
      assignee: alert.status === 'unhandled' ? '' : alert.assignee,
    }))
    return alerts.length > 0 ? cloneAlerts(alerts) : cloneAlerts(DEFAULT_ALERTS)
  } catch {
    return cloneAlerts(DEFAULT_ALERTS)
  }
}

export function saveAlerts(
  storage: Pick<StorageReaderWriter, 'setItem'>,
  alerts: AlertRecord[],
): boolean {
  try {
    storage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(alerts))
    return true
  } catch (error) {
    console.error('预警记录保存失败：', error)
    return false
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

export function addNotificationRecipient(
  recipients: NotificationRecipient[],
  recipient: NotificationRecipient,
): { ok: true; recipients: NotificationRecipient[] } | { ok: false; recipients: NotificationRecipient[]; error: string } {
  const normalized = {
    ...recipient,
    name: recipient.name.trim(),
    email: recipient.email.trim(),
  }
  const source = cloneRecipients(recipients)

  if (!normalized.name) return { ok: false, recipients: source, error: '请填写接收人姓名。' }
  if (!isValidEmail(normalized.email)) return { ok: false, recipients: source, error: '请输入有效的邮箱地址。' }
  if (recipients.some(item => item.email.toLocaleLowerCase() === normalized.email.toLocaleLowerCase())) {
    return { ok: false, recipients: source, error: '该邮箱已在接收人员列表中。' }
  }

  return { ok: true, recipients: [...source, normalized] }
}

export function removeNotificationRecipient(
  recipients: NotificationRecipient[],
  id: string,
): { ok: true; recipients: NotificationRecipient[] } | { ok: false; recipients: NotificationRecipient[]; error: string } {
  const source = cloneRecipients(recipients)
  if (source.length <= 1) return { ok: false, recipients: source, error: '至少需要保留一名接收人。' }
  if (!source.some(recipient => recipient.id === id)) {
    return { ok: false, recipients: source, error: '未找到需要删除的接收人。' }
  }
  return { ok: true, recipients: source.filter(recipient => recipient.id !== id) }
}

function formatOperationTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export function loadNotificationSettings(
  storage: Pick<StorageReaderWriter, 'getItem'>,
): NotificationSettings {
  const raw = storage.getItem(NOTIFICATION_SETTINGS_STORAGE_KEY)
  if (raw === null) return cloneNotificationSettings(DEFAULT_NOTIFICATION_SETTINGS)

  try {
    const parsed: unknown = JSON.parse(raw)
    return isNotificationSettings(parsed)
      ? cloneNotificationSettings(parsed)
      : cloneNotificationSettings(DEFAULT_NOTIFICATION_SETTINGS)
  } catch {
    return cloneNotificationSettings(DEFAULT_NOTIFICATION_SETTINGS)
  }
}

export function saveNotificationSettings(
  storage: Pick<StorageReaderWriter, 'setItem'>,
  settings: NotificationSettings,
  now: Date = new Date(),
): { ok: true; settings: NotificationSettings } | { ok: false; settings: NotificationSettings; error: string } {
  const previous = cloneNotificationSettings(settings)
  const next = {
    ...previous,
    lastSavedAt: formatOperationTime(now),
  }

  try {
    storage.setItem(NOTIFICATION_SETTINGS_STORAGE_KEY, JSON.stringify(next))
    return { ok: true, settings: next }
  } catch (error) {
    console.error('预警通知设置保存失败：', error)
    return { ok: false, settings: previous, error: '预警通知设置保存失败，请重试。' }
  }
}
