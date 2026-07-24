import { describe, expect, test, vi } from 'vitest'
import {
  ALERT_LEVEL_CLASS,
  ALERTS_STORAGE_KEY,
  DEFAULT_ALERTS,
  DEFAULT_NOTIFICATION_SETTINGS,
  NOTIFICATION_SETTINGS_STORAGE_KEY,
  addNotificationRecipient,
  getAlertStatistics,
  getDashboardStatistics,
  getUnresolvedCount,
  loadAlerts,
  loadNotificationSettings,
  removeNotificationRecipient,
  saveAlerts,
  saveNotificationSettings,
  updateAlertStatus,
  type AlertRecord,
  type NotificationRecipient,
} from './warning-center'

class MemoryStorage {
  private readonly values = new Map<string, string>()

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }
}

const recipient: NotificationRecipient = {
  id: 'REC010',
  name: '项目负责人',
  email: 'pm@company.com',
}

const alert: AlertRecord = {
  id: 'ALT010',
  alarmTime: '2026-07-24 09:30:00',
  level: 'warning',
  point: 'S12 拱脚应变',
  category: '应变',
  value: '184.60 με',
  threshold: '180.00 με',
  status: 'unhandled',
  assignee: '',
}

describe('warning statistics and status transitions', () => {
  test('derives unresolved count and statistics from alert records', () => {
    expect(getUnresolvedCount(DEFAULT_ALERTS)).toBe(3)
    expect(getAlertStatistics(DEFAULT_ALERTS)).toEqual({
      critical: 1,
      warning: 1,
      attention: 1,
      resolved: 1,
    })
  })

  test('preserves the existing dashboard totals while deriving live changes from alert records', () => {
    expect(getDashboardStatistics(DEFAULT_ALERTS)).toEqual({
      critical: 6,
      warning: 12,
      attention: 17,
      normal: 157,
      total: 192,
    })
  })

  test('moves a resolved warning from the warning total to the normal total', () => {
    const resolved = updateAlertStatus(DEFAULT_ALERTS, 'ALT002', 'resolved', '现场勘测巡查员')

    expect(getDashboardStatistics(resolved)).toEqual({
      critical: 6,
      warning: 11,
      attention: 17,
      normal: 158,
      total: 192,
    })
  })

  test('resolves an alert and stores the selected assignee without mutating the source', () => {
    const source = [{ ...alert }]
    const result = updateAlertStatus(source, alert.id, 'resolved', '现场勘测巡查员')

    expect(result).toEqual([{ ...alert, status: 'resolved', assignee: '现场勘测巡查员' }])
    expect(source).toEqual([alert])
    expect(getUnresolvedCount(result)).toBe(0)
  })

  test('stores the selected assignee for processing alerts', () => {
    expect(updateAlertStatus([alert], alert.id, 'processing', '工程项目负责人')).toEqual([
      { ...alert, status: 'processing', assignee: '工程项目负责人' },
    ])
  })

  test('forces unhandled alerts to keep an empty assignee', () => {
    const processing = { ...alert, status: 'processing' as const, assignee: '旧处理人' }

    expect(updateAlertStatus([processing], alert.id, 'unhandled', '不应保留')).toEqual([
      { ...alert, status: 'unhandled', assignee: '' },
    ])
  })

  test('keeps the list unchanged when the alert id does not exist', () => {
    expect(updateAlertStatus([alert], 'ALT404', 'resolved', '系统管理员')).toEqual([alert])
  })

  test('maps all three levels to distinct shared style classes', () => {
    expect(ALERT_LEVEL_CLASS).toEqual({
      attention: 'alarm-level-attention',
      warning: 'alarm-level-warning',
      critical: 'alarm-level-critical',
    })
    expect(new Set(Object.values(ALERT_LEVEL_CLASS)).size).toBe(3)
  })
})

describe('alert persistence', () => {
  test('loads default alerts when storage is empty', () => {
    const loaded = loadAlerts(new MemoryStorage())

    expect(loaded).toEqual(DEFAULT_ALERTS)
    expect(loaded).not.toBe(DEFAULT_ALERTS)
  })

  test('round-trips alert records', () => {
    const storage = new MemoryStorage()

    expect(saveAlerts(storage, [alert])).toBe(true)
    expect(storage.getItem(ALERTS_STORAGE_KEY)).toContain('S12 拱脚应变')
    expect(loadAlerts(storage)).toEqual([alert])
  })

  test('falls back to defaults for invalid stored alert data', () => {
    const storage = new MemoryStorage()
    storage.setItem(ALERTS_STORAGE_KEY, '{invalid json')

    expect(loadAlerts(storage)).toEqual(DEFAULT_ALERTS)
  })

  test('reports a failed alert write without throwing', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const storage = {
      getItem: () => null,
      setItem: () => { throw new Error('quota exceeded') },
    }

    expect(saveAlerts(storage, [alert])).toBe(false)
    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
  })
})

describe('notification recipient operations', () => {
  test('adds a valid recipient without mutating the source', () => {
    const source = [recipient]
    const added = { id: 'REC011', name: '现场负责人', email: 'site@company.com' }
    const result = addNotificationRecipient(source, added)

    expect(result).toEqual({ ok: true, recipients: [recipient, added] })
    expect(source).toEqual([recipient])
  })

  test('rejects blank names, invalid emails and duplicate emails', () => {
    expect(addNotificationRecipient([recipient], { ...recipient, id: 'REC011', name: '' }).ok).toBe(false)
    expect(addNotificationRecipient([recipient], { ...recipient, id: 'REC011', email: 'invalid' }).ok).toBe(false)
    expect(addNotificationRecipient([recipient], { ...recipient, id: 'REC011', email: 'PM@company.com' }).ok).toBe(false)
  })

  test('removes a recipient while preserving at least one recipient', () => {
    const other = { id: 'REC011', name: '现场负责人', email: 'site@company.com' }

    expect(removeNotificationRecipient([recipient, other], other.id)).toEqual({
      ok: true,
      recipients: [recipient],
    })
    expect(removeNotificationRecipient([recipient], recipient.id).ok).toBe(false)
  })
})

describe('notification settings persistence', () => {
  test('loads default notification settings when storage is empty', () => {
    const loaded = loadNotificationSettings(new MemoryStorage())

    expect(loaded).toEqual(DEFAULT_NOTIFICATION_SETTINGS)
    expect(loaded).not.toBe(DEFAULT_NOTIFICATION_SETTINGS)
    expect(loaded.recipients).not.toBe(DEFAULT_NOTIFICATION_SETTINGS.recipients)
  })

  test('saves recipients, notification methods and operation time', () => {
    const storage = new MemoryStorage()
    const now = new Date('2026-07-24T10:30:25')
    const result = saveNotificationSettings(storage, {
      emailEnabled: true,
      popupEnabled: false,
      recipients: [recipient],
      lastSavedAt: '',
    }, now)

    expect(result).toEqual({
      ok: true,
      settings: {
        emailEnabled: true,
        popupEnabled: false,
        recipients: [recipient],
        lastSavedAt: '2026-07-24 10:30:25',
      },
    })
    expect(storage.getItem(NOTIFICATION_SETTINGS_STORAGE_KEY)).toContain('2026-07-24 10:30:25')
  })

  test('does not update the operation time when saving fails', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const storage = {
      getItem: () => null,
      setItem: () => { throw new Error('quota exceeded') },
    }
    const result = saveNotificationSettings(storage, DEFAULT_NOTIFICATION_SETTINGS, new Date('2026-07-24T10:30:25'))

    expect(result.ok).toBe(false)
    expect(result.settings.lastSavedAt).toBe(DEFAULT_NOTIFICATION_SETTINGS.lastSavedAt)
    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
  })
})
