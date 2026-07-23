export interface ConstructionPeriod {
  id: string
  name: string
  startTime: string
  endTime: string
}

interface StorageReaderWriter {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const CONSTRUCTION_PERIOD_STORAGE_KEY = 'arch-monitor:construction-periods'
export const LEGACY_TIME_MARKER_STORAGE_KEY = 'arch-monitor:time-markers'
export const USER_EMAIL_STORAGE_KEY = 'arch-monitor:user-emails'

export const DEFAULT_CONSTRUCTION_PERIODS: ConstructionPeriod[] = [
  { id: 'CP001', name: '初始加载完成', startTime: '2026-07-21T08:00', endTime: '2026-07-21T08:30' },
  { id: 'CP002', name: '静载试验阶段', startTime: '2026-07-21T09:00', endTime: '2026-07-21T11:30' },
  { id: 'CP003', name: '卸载恢复观测', startTime: '2026-07-21T13:00', endTime: '2026-07-21T15:00' },
]

const DEFAULT_USER_EMAILS: Record<string, string> = {
  USR001: 'lijianhua@arch-monitor.cn',
  USR002: 'wangzhijun@arch-monitor.cn',
  USR003: 'zhaoyali@arch-monitor.cn',
  USR004: 'chenmoqun@arch-monitor.cn',
}

function cloneConstructionPeriods(periods: ConstructionPeriod[]): ConstructionPeriod[] {
  return periods.map(period => ({ ...period }))
}

function parseConstructionPeriods(raw: string): ConstructionPeriod[] | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    if (parsed.length === 0) return []

    const periods = parsed.filter((item): item is ConstructionPeriod =>
      item != null
      && typeof item.id === 'string'
      && typeof item.name === 'string'
      && typeof item.startTime === 'string'
      && typeof item.endTime === 'string',
    )
    return periods.length > 0 ? cloneConstructionPeriods(periods) : null
  } catch {
    return null
  }
}

function writeConstructionPeriods(
  storage: Pick<StorageReaderWriter, 'setItem'>,
  periods: ConstructionPeriod[],
): void {
  try {
    storage.setItem(CONSTRUCTION_PERIOD_STORAGE_KEY, JSON.stringify(periods))
  } catch (error) {
    console.error('施工时段数据保存失败：', error)
  }
}

export function loadConstructionPeriods(storage: StorageReaderWriter): ConstructionPeriod[] {
  const currentRaw = storage.getItem(CONSTRUCTION_PERIOD_STORAGE_KEY)
  if (currentRaw !== null) {
    return parseConstructionPeriods(currentRaw) ?? cloneConstructionPeriods(DEFAULT_CONSTRUCTION_PERIODS)
  }

  const legacyRaw = storage.getItem(LEGACY_TIME_MARKER_STORAGE_KEY)
  if (legacyRaw !== null) {
    const migrated = parseConstructionPeriods(legacyRaw)
    if (migrated !== null) {
      writeConstructionPeriods(storage, migrated)
      return migrated
    }
    return cloneConstructionPeriods(DEFAULT_CONSTRUCTION_PERIODS)
  }

  return cloneConstructionPeriods(DEFAULT_CONSTRUCTION_PERIODS)
}

export function saveConstructionPeriods(
  storage: Pick<StorageReaderWriter, 'setItem'>,
  periods: ConstructionPeriod[],
): void {
  writeConstructionPeriods(storage, periods)
}

export function filterConstructionPeriods(
  periods: ConstructionPeriod[],
  query: string,
): ConstructionPeriod[] {
  const normalized = query.trim().toLocaleLowerCase()
  if (!normalized) return cloneConstructionPeriods(periods)

  return periods.filter(period =>
    `${period.name} ${period.startTime} ${period.endTime}`
      .toLocaleLowerCase()
      .includes(normalized),
  )
}

export function upsertConstructionPeriod(
  periods: ConstructionPeriod[],
  period: ConstructionPeriod,
): ConstructionPeriod[] {
  const exists = periods.some(item => item.id === period.id)
  if (!exists) return [...cloneConstructionPeriods(periods), { ...period }]

  return periods.map(item => item.id === period.id ? { ...period } : { ...item })
}

export function removeConstructionPeriod(
  periods: ConstructionPeriod[],
  id: string,
): ConstructionPeriod[] {
  return periods.filter(period => period.id !== id).map(period => ({ ...period }))
}

// Task 2 compatibility aliases keep the existing UI compiling until Task 3
// switches every visible label and interaction to construction-period semantics.
type TimeMarker = ConstructionPeriod
const loadTimeMarkers = loadConstructionPeriods
const saveTimeMarkers = saveConstructionPeriods
const filterTimeMarkers = filterConstructionPeriods
const upsertTimeMarker = upsertConstructionPeriod
const removeTimeMarker = removeConstructionPeriod

function loadUserEmails(storage: Pick<StorageReaderWriter, 'getItem'>): Record<string, string> {
  const raw = storage.getItem(USER_EMAIL_STORAGE_KEY)
  if (!raw) return { ...DEFAULT_USER_EMAILS }
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? { ...DEFAULT_USER_EMAILS, ...parsed } : { ...DEFAULT_USER_EMAILS }
  } catch {
    return { ...DEFAULT_USER_EMAILS }
  }
}

function saveUserEmails(storage: Pick<StorageReaderWriter, 'setItem'>, emails: Record<string, string>): void {
  storage.setItem(USER_EMAIL_STORAGE_KEY, JSON.stringify(emails))
}

function formatDateTime(value: string): string {
  return value ? value.replace('T', ' ') : '-'
}

function createButton(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = className
  button.textContent = label
  button.addEventListener('click', onClick)
  return button
}

function getNextMarkerId(markers: TimeMarker[]): string {
  const next = markers.reduce((max, marker) => {
    const value = Number(marker.id.replace(/\D/g, ''))
    return Number.isFinite(value) ? Math.max(max, value) : max
  }, 0) + 1
  return `TM${String(next).padStart(3, '0')}`
}

export function installSystemManagementEnhancements(
  rootDocument: Document = document,
  storage: StorageReaderWriter = window.localStorage,
): () => void {
  let markers = loadTimeMarkers(storage)
  let userEmails = loadUserEmails(storage)
  let pendingUserEmail = ''
  let scheduled = false

  const scheduleEnhancement = () => {
    if (scheduled) return
    scheduled = true
    queueMicrotask(() => {
      scheduled = false
      enhanceSystemPage()
    })
  }

  const openMarkerDialog = (marker?: TimeMarker) => {
    rootDocument.querySelector('.time-marker-modal-mask')?.remove()
    const mask = rootDocument.createElement('div')
    mask.className = 'time-marker-modal-mask'
    mask.innerHTML = `
      <form class="time-marker-modal">
        <header><h3>${marker ? '编辑时间标记' : '新增时间标记'}</h3><button type="button" aria-label="关闭">×</button></header>
        <label>标记名 *<input name="name" maxlength="50" required></label>
        <label>起始时间 *<input name="startTime" type="datetime-local" required></label>
        <label>结束时间 *<input name="endTime" type="datetime-local" required></label>
        <p class="time-marker-error" role="alert"></p>
        <footer><button type="button" class="marker-cancel">取消</button><button class="blue-action">保存</button></footer>
      </form>`
    rootDocument.body.append(mask)

    const form = mask.querySelector('form') as HTMLFormElement
    const nameInput = form.elements.namedItem('name') as HTMLInputElement
    const startInput = form.elements.namedItem('startTime') as HTMLInputElement
    const endInput = form.elements.namedItem('endTime') as HTMLInputElement
    const error = mask.querySelector('.time-marker-error') as HTMLParagraphElement
    nameInput.value = marker?.name ?? ''
    startInput.value = marker?.startTime ?? ''
    endInput.value = marker?.endTime ?? ''

    const close = () => mask.remove()
    mask.addEventListener('click', event => {
      if (event.target === mask) close()
    })
    mask.querySelector('header button')?.addEventListener('click', close)
    mask.querySelector('.marker-cancel')?.addEventListener('click', close)
    form.addEventListener('submit', event => {
      event.preventDefault()
      const name = nameInput.value.trim()
      if (!name || !startInput.value || !endInput.value) {
        error.textContent = '请完整填写标记名、起始时间和结束时间。'
        return
      }
      if (startInput.value > endInput.value) {
        error.textContent = '结束时间不能早于起始时间。'
        return
      }

      markers = upsertTimeMarker(markers, {
        id: marker?.id ?? getNextMarkerId(markers),
        name,
        startTime: startInput.value,
        endTime: endInput.value,
      })
      saveTimeMarkers(storage, markers)
      close()
      rootDocument.querySelector('[data-time-marker-enhanced="true"]')?.remove()
      renderTimeMarkerPanel()
    })
    nameInput.focus()
  }

  const renderTimeMarkerPanel = () => {
    const page = rootDocument.querySelector<HTMLElement>('.system-page')
    const originalCard = page?.querySelector<HTMLElement>('.system-card')
    if (!page || !originalCard) return

    const panel = rootDocument.createElement('article')
    panel.className = 'system-workspace time-marker-workspace'
    panel.dataset.timeMarkerEnhanced = 'true'
    panel.innerHTML = `
      <header>
        <div><h3>♢ 时间标记配置</h3><p>维护监测过程中的关键时间区段，配置结果保存在当前浏览器。</p></div>
        <button type="button" class="blue-action marker-add">＋ 新增时间标记</button>
      </header>
      <div class="system-tools time-marker-tools">
        <input class="marker-search" placeholder="⌕ 模糊检索标记名、起始时间或结束时间...">
        <span class="marker-count"></span>
      </div>
      <div class="system-table-scroll"><table>
        <thead><tr><th>序号</th><th>标记名</th><th>起始时间</th><th>结束时间</th><th>操作</th></tr></thead>
        <tbody></tbody>
      </table></div>`
    originalCard.style.display = 'none'
    page.querySelector('[data-time-marker-enhanced="true"]')?.remove()
    originalCard.after(panel)

    const search = panel.querySelector('.marker-search') as HTMLInputElement
    const body = panel.querySelector('tbody') as HTMLTableSectionElement
    const count = panel.querySelector('.marker-count') as HTMLSpanElement

    const renderRows = () => {
      const filtered = filterTimeMarkers(markers, search.value)
      count.textContent = `共 ${filtered.length} 条记录`
      body.replaceChildren()

      if (filtered.length === 0) {
        const row = body.insertRow()
        const cell = row.insertCell()
        cell.colSpan = 5
        cell.className = 'marker-empty'
        cell.textContent = '暂无匹配的时间标记'
        return
      }

      filtered.forEach((marker, index) => {
        const row = body.insertRow()
        row.dataset.markerId = marker.id
        ;[String(index + 1), marker.name, formatDateTime(marker.startTime), formatDateTime(marker.endTime)].forEach(value => {
          const cell = row.insertCell()
          cell.textContent = value
        })
        const actions = row.insertCell()
        actions.className = 'marker-actions'
        actions.append(
          createButton('编辑', 'marker-edit', () => openMarkerDialog(marker)),
          createButton('删除', 'marker-delete', () => {
            if (!window.confirm(`确定删除时间标记“${marker.name}”吗？`)) return
            markers = removeTimeMarker(markers, marker.id)
            saveTimeMarkers(storage, markers)
            renderRows()
          }),
        )
      })
    }

    search.addEventListener('input', renderRows)
    panel.querySelector('.marker-add')?.addEventListener('click', () => openMarkerDialog())
    renderRows()
  }

  const enhanceUserPanel = () => {
    const workspace = rootDocument.querySelector<HTMLElement>('.users-workspace')
    if (!workspace) return

    const form = workspace.querySelector<HTMLFormElement>('.add-user')
    if (form && !form.querySelector('[name="systemUserEmail"]')) {
      const contactInput = Array.from(form.querySelectorAll('input')).find(input => input.placeholder.includes('13800000000'))
      const contactLabel = contactInput?.closest('label')
      const emailLabel = rootDocument.createElement('label')
      emailLabel.innerHTML = '邮箱地址<input name="systemUserEmail" type="email" placeholder="如：user@company.com">'
      contactLabel?.after(emailLabel)
      form.addEventListener('submit', () => {
        pendingUserEmail = (form.elements.namedItem('systemUserEmail') as HTMLInputElement | null)?.value.trim() ?? ''
        window.setTimeout(scheduleEnhancement, 0)
      }, { capture: true })
    }

    const table = workspace.querySelector('table')
    if (!table) return
    const headerRow = table.tHead?.rows[0]
    if (!headerRow) return

    const roleIndex = Array.from(headerRow.cells).findIndex(cell => cell.textContent?.trim() === '角色权限')
    if (roleIndex >= 0) headerRow.deleteCell(roleIndex)

    const contactIndex = Array.from(headerRow.cells).findIndex(cell => cell.textContent?.trim() === '联系方式')
    if (contactIndex < 0) return

    if (!headerRow.querySelector('.system-user-email-header')) {
      const emailHeader = rootDocument.createElement('th')
      emailHeader.className = 'system-user-email-header'
      emailHeader.textContent = '邮箱'
      headerRow.cells[contactIndex].after(emailHeader)
    }

    Array.from(table.tBodies[0]?.rows ?? []).forEach(row => {
      row.querySelector('.role')?.closest('td')?.remove()
      const id = row.cells[0]?.textContent?.trim() ?? ''
      if (pendingUserEmail && id && !userEmails[id]) {
        userEmails[id] = pendingUserEmail
        pendingUserEmail = ''
        saveUserEmails(storage, userEmails)
      }
      if (row.querySelector('.system-user-email-cell')) return
      const emailCell = row.insertCell(contactIndex + 1)
      emailCell.className = 'system-user-email-cell'
      emailCell.textContent = userEmails[id] || '未填写'
    })
  }

  const enhanceSystemPage = () => {
    const page = rootDocument.querySelector<HTMLElement>('.system-page')
    if (!page) return

    const title = page.querySelector('h1')
    if (title && title.textContent !== '系统管理') title.textContent = '系统管理'
    const subtitle = page.querySelector('.page-head p')
    const expectedSubtitle = '配置监测时间标记、多级预警阈值及运维账号信息。'
    if (subtitle && subtitle.textContent !== expectedSubtitle) subtitle.textContent = expectedSubtitle

    const tabs = page.querySelectorAll<HTMLButtonElement>('.system-tabs button')
    if (tabs[0] && tabs[0].textContent !== '♢ 时间标记配置') tabs[0].textContent = '♢ 时间标记配置'

    const originalGeneralCard = page.querySelector<HTMLElement>('.system-card')
    if (originalGeneralCard && !page.querySelector('[data-time-marker-enhanced="true"]')) {
      renderTimeMarkerPanel()
    } else if (!originalGeneralCard) {
      page.querySelector('[data-time-marker-enhanced="true"]')?.remove()
    }
    enhanceUserPanel()
  }

  const observer = new MutationObserver(scheduleEnhancement)
  observer.observe(rootDocument.body, { childList: true, subtree: true })
  rootDocument.addEventListener('click', scheduleEnhancement)
  enhanceSystemPage()

  return () => {
    observer.disconnect()
    rootDocument.removeEventListener('click', scheduleEnhancement)
  }
}
