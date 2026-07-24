import { createApp, type App as VueApplication } from 'vue'
import WarningCenterPage from './pages/WarningCenterPage.vue'
import {
  getDashboardStatistics,
  getUnresolvedCount,
  loadAlerts,
  type AlertRecord,
} from './warning-center'

interface StorageReaderWriter {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

interface TextContentTarget {
  textContent: string | null
}

export function setTextContentIfChanged(
  target: TextContentTarget | null | undefined,
  value: string,
): boolean {
  if (!target || target.textContent === value) return false
  target.textContent = value
  return true
}

function findWarningMenuButton(rootDocument: Document): HTMLButtonElement | null {
  return Array.from(rootDocument.querySelectorAll<HTMLButtonElement>('.sidebar nav button'))
    .find(button => button.querySelector('span')?.textContent?.trim() === '预警中心') ?? null
}

function updateWarningPageStatistics(rootDocument: Document, alerts: AlertRecord[]): void {
  const statistics = getDashboardStatistics(alerts)
  const values = [statistics.critical, statistics.warning, statistics.attention, statistics.normal]
  const cards = Array.from(rootDocument.querySelectorAll<HTMLElement>('.warning-center-content .warning-stat strong'))
  values.forEach((value, index) => {
    setTextContentIfChanged(cards[index], String(value))
  })
  const total = rootDocument.querySelector<HTMLElement>('.warning-center-content .donut strong')
  setTextContentIfChanged(total, String(statistics.total))
}

function updateGlobalWarningCounts(rootDocument: Document, alerts: AlertRecord[]): void {
  const unresolved = alerts.filter(alert => alert.status !== 'resolved')
  const count = getUnresolvedCount(alerts)

  const warningMenuButton = findWarningMenuButton(rootDocument)
  const menuBadge = warningMenuButton?.querySelector('em')
  setTextContentIfChanged(menuBadge, String(count))

  const noticeWrap = rootDocument.querySelector<HTMLElement>('.top .tools .pop-wrap')
  const bellBadge = noticeWrap?.querySelector('.icon em')
  setTextContentIfChanged(bellBadge, String(count))

  const noticePopup = noticeWrap?.querySelector<HTMLElement>('.pop')
  const unresolvedLabel = noticePopup?.querySelector('span')
  setTextContentIfChanged(unresolvedLabel, `${count} 条未解决`)

  if (!noticePopup) return

  const existingRows = Array.from(noticePopup.querySelectorAll('p'))
  if (unresolved.length === 0) {
    const emptyRow = existingRows[0] ?? rootDocument.createElement('p')
    setTextContentIfChanged(emptyRow, '当前无未解决预警')
    if (!emptyRow.isConnected) noticePopup.append(emptyRow)
    existingRows.slice(1).forEach(row => row.remove())
    return
  }

  unresolved.slice(0, 2).forEach((alert, index) => {
    const row = existingRows[index] ?? rootDocument.createElement('p')
    setTextContentIfChanged(row, `${alert.point}　${alert.value}`)
    if (!row.isConnected) noticePopup.append(row)
  })
  existingRows.slice(Math.min(2, unresolved.length)).forEach(row => row.remove())
}

export function installWarningCenterEnhancements(
  rootDocument: Document = document,
  storage: StorageReaderWriter = window.localStorage,
): () => void {
  let alerts = loadAlerts(storage)
  let mountedPage: HTMLElement | null = null
  let warningApp: VueApplication<Element> | null = null
  let scheduled = false

  const synchronizeDisplay = () => {
    updateGlobalWarningCounts(rootDocument, alerts)
    updateWarningPageStatistics(rootDocument, alerts)
  }

  const clearDetachedApp = () => {
    if (!mountedPage || mountedPage.isConnected) return
    warningApp?.unmount()
    warningApp = null
    mountedPage = null
  }

  const enhance = () => {
    clearDetachedApp()
    synchronizeDisplay()

    const page = rootDocument.querySelector<HTMLElement>('.warning-page')
    if (!page || page.dataset.warningCenterEnhanced === 'true') return

    page.dataset.warningCenterEnhanced = 'true'
    const mountPoint = rootDocument.createElement('div')
    mountPoint.className = 'warning-center-mount'
    page.replaceChildren(mountPoint)

    warningApp = createApp(WarningCenterPage, {
      alerts: alerts.map(alert => ({ ...alert })),
      onAlertsChange: (nextAlerts: AlertRecord[]) => {
        alerts = nextAlerts.map(alert => ({ ...alert }))
        queueMicrotask(synchronizeDisplay)
      },
    })
    warningApp.mount(mountPoint)
    mountedPage = page
    synchronizeDisplay()
  }

  const scheduleEnhancement = () => {
    if (scheduled) return
    scheduled = true
    queueMicrotask(() => {
      scheduled = false
      enhance()
    })
  }

  const observer = new MutationObserver(scheduleEnhancement)
  observer.observe(rootDocument.body, { childList: true, subtree: true })
  rootDocument.addEventListener('click', scheduleEnhancement)
  enhance()

  return () => {
    observer.disconnect()
    rootDocument.removeEventListener('click', scheduleEnhancement)
    warningApp?.unmount()
  }
}
