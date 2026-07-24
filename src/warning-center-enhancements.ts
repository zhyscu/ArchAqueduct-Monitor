import { createApp, type App as VueApplication } from 'vue'
import WarningCenterPage from './pages/WarningCenterPage.vue'
import { getUnresolvedCount, loadAlerts, type AlertRecord } from './warning-center'

interface StorageReaderWriter {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function findWarningMenuButton(rootDocument: Document): HTMLButtonElement | null {
  return Array.from(rootDocument.querySelectorAll<HTMLButtonElement>('.sidebar nav button'))
    .find(button => button.querySelector('span')?.textContent?.trim() === '预警中心') ?? null
}

function updateGlobalWarningCounts(rootDocument: Document, alerts: AlertRecord[]): void {
  const unresolved = alerts.filter(alert => alert.status !== 'resolved')
  const count = getUnresolvedCount(alerts)

  const warningMenuButton = findWarningMenuButton(rootDocument)
  const menuBadge = warningMenuButton?.querySelector('em')
  if (menuBadge) menuBadge.textContent = String(count)

  const noticeWrap = rootDocument.querySelector<HTMLElement>('.top .tools .pop-wrap')
  const bellBadge = noticeWrap?.querySelector('.icon em')
  if (bellBadge) bellBadge.textContent = String(count)

  const noticePopup = noticeWrap?.querySelector<HTMLElement>('.pop')
  const unresolvedLabel = noticePopup?.querySelector('span')
  if (unresolvedLabel) unresolvedLabel.textContent = `${count} 条未解决`

  if (noticePopup) {
    const existingRows = Array.from(noticePopup.querySelectorAll('p'))
    unresolved.slice(0, 2).forEach((alert, index) => {
      const row = existingRows[index] ?? rootDocument.createElement('p')
      row.textContent = `${alert.point}　${alert.value}`
      if (!row.isConnected) noticePopup.append(row)
    })
    existingRows.slice(Math.min(2, unresolved.length)).forEach(row => row.remove())
    if (unresolved.length === 0) {
      const empty = rootDocument.createElement('p')
      empty.textContent = '当前无未解决预警'
      noticePopup.append(empty)
    }
  }
}

export function installWarningCenterEnhancements(
  rootDocument: Document = document,
  storage: StorageReaderWriter = window.localStorage,
): () => void {
  let alerts = loadAlerts(storage)
  let mountedPage: HTMLElement | null = null
  let warningApp: VueApplication<Element> | null = null
  let scheduled = false

  const clearDetachedApp = () => {
    if (!mountedPage || mountedPage.isConnected) return
    warningApp?.unmount()
    warningApp = null
    mountedPage = null
  }

  const enhance = () => {
    clearDetachedApp()
    updateGlobalWarningCounts(rootDocument, alerts)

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
        updateGlobalWarningCounts(rootDocument, alerts)
      },
    })
    warningApp.mount(mountPoint)
    mountedPage = page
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
