import { initialInternalSensors } from './monitor-data'

type ModalField = { label: string; name: string; value?: string; type?: string; options?: string[] }

const text = (el: Element | null) => (el?.textContent || '').replace(/\s+/g, ' ').trim()
const qs = <T extends Element>(selector: string, root: ParentNode = document) => root.querySelector(selector) as T | null
const qsa = <T extends Element>(selector: string, root: ParentNode = document) => [...root.querySelectorAll(selector)] as T[]

function toast(message: string, tone: 'ok' | 'warn' = 'ok') {
  const node = document.createElement('div')
  node.className = `app-toast ${tone}`
  node.textContent = message
  document.body.appendChild(node)
  requestAnimationFrame(() => node.classList.add('show'))
  setTimeout(() => { node.classList.remove('show'); setTimeout(() => node.remove(), 220) }, 2200)
}

function download(name: string, rows: string[][]) {
  const csv = '\uFEFF' + rows.map(row => row.map(v => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a'); link.href = url; link.download = name; link.click(); URL.revokeObjectURL(url)
  toast('数据已导出')
}

function modal(title: string, fields: ModalField[], onSubmit: (values: Record<string, string>) => void, submitText = '确定') {
  const cover = document.createElement('div'); cover.className = 'app-modal-cover'
  const fieldHtml = fields.map(field => `<label>${field.label}${field.options
    ? `<select name="${field.name}">${field.options.map(v => `<option${v === field.value ? ' selected' : ''}>${v}</option>`).join('')}</select>`
    : `<input name="${field.name}" type="${field.type || 'text'}" value="${field.value || ''}">`}</label>`).join('')
  cover.innerHTML = `<form class="app-modal"><header><h3>${title}</h3><button type="button" data-close>×</button></header><section>${fieldHtml}</section><footer><button type="button" data-close>取消</button><button class="modal-primary" type="submit">${submitText}</button></footer></form>`
  document.body.appendChild(cover)
  const close = () => cover.remove()
  qsa('[data-close]', cover).forEach(button => button.addEventListener('click', close))
  cover.addEventListener('click', event => { if (event.target === cover) close() })
  qs<HTMLFormElement>('form', cover)!.addEventListener('submit', event => {
    event.preventDefault(); const values: Record<string, string> = {}
    new FormData(event.currentTarget as HTMLFormElement).forEach((value, key) => values[key] = String(value))
    onSubmit(values); close()
  })
}

function wireSearch(input: HTMLInputElement) {
  const search = input.value.trim().toLowerCase()
  const target = input.closest('.sensor-exact') ? '.sensor-main tbody tr' : input.closest('.threshold-list') ? '.threshold-list button' : '.history-section tbody tr'
  qsa<HTMLElement>(target).forEach(row => row.style.display = text(row).toLowerCase().includes(search) ? '' : 'none')
}

function openAlertModal(row: HTMLElement) {
  modal('异常警报排查处置卡', [
    { label: '异常测点', name: 'point', value: row.children[2]?.textContent || 'D08' },
    { label: '指派消警排查人', name: 'assignee', value: '系统超级管理员', options: ['系统超级管理员', '工程项目负责人', '现场勘测巡查员'] },
    { label: '处置方式分流', name: 'action', value: '设为处置中', options: ['确认已闭环解决（消警）', '设为处置中', '跟踪观察'] }
  ], values => { if (values.action.includes('闭环')) row.children[6]!.textContent = '已解决'; else row.children[6]!.textContent = '处理中'; toast('报警处置状态已更新') }, '递交处理')
}

function filterRows(select: HTMLSelectElement) {
  const root = select.closest('.sensor-exact'); if (!root) return
  const values = qsa<HTMLSelectElement>('.sensor-filter select', root).map(s => s.value.replace(/^.*：\s*/, ''))
  qsa<HTMLTableRowElement>('tbody tr', root).forEach(row => { const content = text(row); row.style.display = values.every(v => v.startsWith('全部') || content.includes(v)) ? '' : 'none' })
}

export function installInteractions() {
  window.addEventListener('arch-sensor-selected', event => { const id=(event as CustomEvent<{id:string}>).detail?.id;if(!id)return;const panel=qs<HTMLElement>('.threshold-scroll');const card=qs<HTMLElement>(`.threshold-card[data-sensor-id="${id}"]`,panel||undefined);if(!card)return;qsa<HTMLElement>('.threshold-card',panel||undefined).forEach(item=>item.classList.toggle('selected',item===card));card.style.display='';card.scrollIntoView({behavior:'smooth',block:'center'}); })
  document.addEventListener('input', event => { const target = event.target as HTMLInputElement; if (target.matches('.exact-search input,.sensor-filter input,.threshold-search input')) wireSearch(target) })
  document.addEventListener('change', event => { const target = event.target as HTMLInputElement | HTMLSelectElement; if (target.closest('.sensor-filter')) filterRows(target as HTMLSelectElement); if (target.matches('[data-layer]')) window.dispatchEvent(new CustomEvent('arch-layer-change', { detail: { key: target.getAttribute('data-layer'), value: (target as HTMLInputElement).checked } })) })
  document.addEventListener('input', event => { const target = event.target as HTMLInputElement; if (target.matches('[data-layer-opacity]')) { const output = target.nextElementSibling; if (output) output.textContent = target.value + '%'; window.dispatchEvent(new CustomEvent('arch-layer-change', { detail: { key: target.getAttribute('data-layer-opacity'), value: Number(target.value) } })) } })
  document.addEventListener('click', event => {
    const target = event.target as HTMLElement; const clickedRow = target.closest('tbody tr') as HTMLElement | null; if (clickedRow?.closest('.alarm-table')) { openAlertModal(clickedRow); return } if (clickedRow?.closest('.sensor-main')) { const cells = qsa<HTMLTableCellElement>('td', clickedRow); const detail = qs<HTMLElement>('.sensor-detail'); const sensor = initialInternalSensors.find(item => item.id === text(cells[0])); if (detail && sensor) { qs('header b', detail)!.textContent = sensor.id; qs('header strong', detail)!.textContent = sensor.name; const values = qsa<HTMLElement>('dd', detail); if (values[0]) values[0].textContent = '▧ ' + sensor.group; if (values[1]) values[1].textContent = sensor.type + ' (' + sensor.unit + ')'; if (values[2]) values[2].textContent = sensor.current + ' ' + sensor.unit; if (values[3]) values[3].textContent = ({normal:'正常',attention:'注意',warning:'警告',critical:'严重'} as Record<string,string>)[sensor.status]; const chart = qs<HTMLElement>('.detail-chart', detail); if (chart) chart.textContent = sensor.history.map(point => point.date + '  ' + point.value).join('　　'); toast('已切换测点详情') } return } const thresholdCard = target.closest('.threshold-card') as HTMLElement | null; if (thresholdCard) { qsa('.threshold-card').forEach(c => c.classList.toggle('selected', c === thresholdCard)); const id = text(qs('.threshold-card-head>b', thresholdCard)); window.dispatchEvent(new CustomEvent('arch-focus-point', { detail: id })); return } const button = target.closest('button') as HTMLButtonElement | null; if (!button) return; const label = text(button)
    if (button.matches('[data-view-mode]')) { const mode = button.dataset.viewMode as 'solid'|'vector'; qsa('[data-view-mode]').forEach(b => b.classList.toggle('active', b === button)); const view = button.closest('.exact-visual'); view?.classList.toggle('vector-mode', mode === 'vector'); window.dispatchEvent(new CustomEvent('arch-view-mode', { detail: mode })); return }
    if (button.matches('[data-threshold-filter]')) { qsa('.threshold-tabs button').forEach(b => b.classList.toggle('on', b === button)); const mode = button.dataset.thresholdFilter; qsa<HTMLElement>('.threshold-card').forEach(card => card.style.display = mode === 'all' || (mode === 'configured' ? card.dataset.configured === 'true' : card.dataset.configured === 'false') ? '' : 'none'); return }
    if (label.includes('导出数据')) return download(`拱圈监测数据_D03_${new Date().toISOString().slice(0, 10)}.csv`, [['时间','测点名称','监测物理指标','数值','单位','状态'],['2024-05-16 10:30','D03','竖向位移','0.62','mm','正常']])
    if (label.includes('导出 CSV 报表')) return download(`母家沟_监测点数据汇总_${new Date().toISOString().slice(0,10)}.csv`, [['测点编号','测点名称','指标','测值','状态'],...qsa<HTMLTableRowElement>('.sensor-main tbody tr').map(row => qsa<HTMLTableCellElement>('td', row).slice(0,7).map(cell => text(cell)))])
    if (label.includes('导出该点')) return download('测点_RB-01_历史序列导出.csv', [['日期','测值'],['05-12','7.67'],['05-13','7.73'],['05-14','7.11'],['05-15','6.39'],['05-16','6.23']])
    if (label.includes('重新计算')) { button.disabled = true; button.textContent = '计算中 0%'; let n = 0; const timer = setInterval(() => { n += 20; button.textContent = `计算中 ${n}%`; if (n >= 100) { clearInterval(timer); button.disabled = false; button.textContent = '⟳ 重新计算'; toast('结构安全性更新完毕') } }, 260); return }
    if (label.includes('应用预警红线')) return toast('测点多级预警红线已同步至报警推送引擎')
    if (label.includes('保存通知设置')) return toast('预警通知设置已保存')
    if (label.includes('保存变量配置')) { localStorage.setItem('system_general_config', JSON.stringify(qsa<HTMLInputElement>('.system-card input').map(i => i.value))); return toast('系统配置修改成功，已热更新入库') }
    if (button.closest('.alarm-table tbody')) return openAlertModal(button.closest('tr') as HTMLElement)
  })
  document.addEventListener('dblclick', event => { const row = (event.target as HTMLElement).closest('.alarm-table tbody tr') as HTMLElement | null; if (row) openAlertModal(row) })
}








