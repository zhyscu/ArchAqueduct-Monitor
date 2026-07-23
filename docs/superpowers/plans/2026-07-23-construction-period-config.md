# 施工时段配置 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将系统管理中的“时间标记配置”调整为“施工时段配置”，保留列表增删改和模糊检索，并将旧浏览器本地数据无感迁移到施工时段专用存储键。

**Architecture:** 继续使用 `src/system-management-enhancements.ts` 作为系统管理增强入口，不拆分现有账号邮箱逻辑。先通过纯函数测试定义新存储键优先、旧键迁移和非法数据回退，再以模块内部临时别名保持旧界面代码可编译；最后将界面调用和可见文案全部切换为施工时段语义并删除临时别名。

**Tech Stack:** Vue 3、TypeScript 5.8、Vite 6、Vitest 2、浏览器 localStorage、GitHub Actions（Node.js 20）。

## Global Constraints

- 系统管理页面标题必须保持为“系统管理”，与菜单栏标题一致。
- 第一个页签及面板统一显示“施工时段配置”。
- 页面不得显示“力学与物联采样”或“时间标记配置”。
- 列表字段固定为序号、标记名、起始时间、结束时间和操作。
- 保留新增、编辑、删除和模糊检索能力。
- 新存储键固定为 `arch-monitor:construction-periods`。
- 旧存储键 `arch-monitor:time-markers` 仅用于首次兼容迁移，不删除旧数据。
- 后续新增、编辑和删除仅写入新存储键。
- 不修改多级预警阈值、运维与账号权限及其他业务页面。
- 不新增依赖，不新增后端接口，不进行无关重构。
- 所有测试、调试和构建仅通过 GitHub Actions 执行；不得在本地运行 `npm test`、`npm run typecheck` 或 `npm run build`。

---

## File Map

- Modify: `src/system-management-enhancements.ts` — 施工时段类型、存储迁移、列表操作和系统管理界面渲染。
- Modify: `src/system-management.test.ts` — 施工时段迁移、持久化、检索和不可变列表操作测试。
- Existing: `.github/workflows/ci.yml` — 继续执行 `npm ci`、类型检查、单元测试和构建，无需修改。
- Existing: `src/system-management-enhancements.css` — 复用现有列表和弹窗样式，无需修改。

---

### Task 1: 用失败测试定义施工时段数据接口与迁移规则

**Files:**
- Modify: `src/system-management.test.ts`

**Interfaces:**
- Consumes: 现有 Vitest 配置和内存存储替身。
- Produces: `ConstructionPeriod`、`CONSTRUCTION_PERIOD_STORAGE_KEY`、`LEGACY_TIME_MARKER_STORAGE_KEY`、`DEFAULT_CONSTRUCTION_PERIODS`、`loadConstructionPeriods()`、`saveConstructionPeriods()`、`filterConstructionPeriods()`、`upsertConstructionPeriod()`、`removeConstructionPeriod()` 的测试契约。

- [ ] **Step 1: 用施工时段测试完整替换现有测试文件**

将 `src/system-management.test.ts` 完整替换为：

```ts
import { describe, expect, test, vi } from 'vitest'
import {
  CONSTRUCTION_PERIOD_STORAGE_KEY,
  DEFAULT_CONSTRUCTION_PERIODS,
  LEGACY_TIME_MARKER_STORAGE_KEY,
  filterConstructionPeriods,
  loadConstructionPeriods,
  removeConstructionPeriod,
  saveConstructionPeriods,
  upsertConstructionPeriod,
  type ConstructionPeriod,
} from './system-management-enhancements'

class MemoryStorage {
  private readonly values = new Map<string, string>()

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }
}

const period: ConstructionPeriod = {
  id: 'CP010',
  name: '拱圈浇筑阶段',
  startTime: '2026-07-22T09:00',
  endTime: '2026-07-22T10:30',
}

describe('construction period persistence and migration', () => {
  test('prefers construction-period data when the new key exists', () => {
    const storage = new MemoryStorage()
    const legacy = { ...period, id: 'TM001', name: '旧时间标记' }
    storage.setItem(CONSTRUCTION_PERIOD_STORAGE_KEY, JSON.stringify([period]))
    storage.setItem(LEGACY_TIME_MARKER_STORAGE_KEY, JSON.stringify([legacy]))

    expect(loadConstructionPeriods(storage)).toEqual([period])
  })

  test('migrates legacy time-marker data when the new key is absent', () => {
    const storage = new MemoryStorage()
    storage.setItem(LEGACY_TIME_MARKER_STORAGE_KEY, JSON.stringify([period]))

    expect(loadConstructionPeriods(storage)).toEqual([period])
    expect(storage.getItem(CONSTRUCTION_PERIOD_STORAGE_KEY)).toBe(JSON.stringify([period]))
    expect(storage.getItem(LEGACY_TIME_MARKER_STORAGE_KEY)).toBe(JSON.stringify([period]))
  })

  test('uses defaults when both storage keys are absent', () => {
    const loaded = loadConstructionPeriods(new MemoryStorage())

    expect(loaded).toEqual(DEFAULT_CONSTRUCTION_PERIODS)
    expect(loaded).not.toBe(DEFAULT_CONSTRUCTION_PERIODS)
  })

  test('uses defaults for invalid JSON in the active storage key', () => {
    const storage = new MemoryStorage()
    storage.setItem(CONSTRUCTION_PERIOD_STORAGE_KEY, '{invalid json')
    storage.setItem(LEGACY_TIME_MARKER_STORAGE_KEY, JSON.stringify([period]))

    expect(loadConstructionPeriods(storage)).toEqual(DEFAULT_CONSTRUCTION_PERIODS)
  })

  test('filters invalid records but preserves valid records', () => {
    const storage = new MemoryStorage()
    storage.setItem(CONSTRUCTION_PERIOD_STORAGE_KEY, JSON.stringify([
      period,
      { id: 3, name: null, startTime: false, endTime: {} },
    ]))

    expect(loadConstructionPeriods(storage)).toEqual([period])
  })

  test('uses defaults when a non-empty array contains no valid records', () => {
    const storage = new MemoryStorage()
    storage.setItem(CONSTRUCTION_PERIOD_STORAGE_KEY, JSON.stringify([
      { id: 3, name: null, startTime: false, endTime: {} },
    ]))

    expect(loadConstructionPeriods(storage)).toEqual(DEFAULT_CONSTRUCTION_PERIODS)
  })

  test('preserves an explicitly empty construction-period list', () => {
    const storage = new MemoryStorage()
    storage.setItem(CONSTRUCTION_PERIOD_STORAGE_KEY, '[]')

    expect(loadConstructionPeriods(storage)).toEqual([])
  })

  test('keeps the caller usable when storage writes fail', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const storage = {
      getItem: () => null,
      setItem: () => { throw new Error('quota exceeded') },
    }

    try {
      expect(() => saveConstructionPeriods(storage, [period])).not.toThrow()
      expect(errorSpy).toHaveBeenCalled()
    } finally {
      errorSpy.mockRestore()
    }
  })
})

describe('construction period list operations', () => {
  test('performs case-insensitive fuzzy search across name and time', () => {
    const periods = [
      period,
      { ...period, id: 'CP011', name: '养护阶段', startTime: '2026-07-22T11:00' },
    ]

    expect(filterConstructionPeriods(periods, '浇筑')).toEqual([period])
    expect(filterConstructionPeriods(periods, '11:00')).toEqual([periods[1]])
  })

  test('adds a period without mutating the source list', () => {
    const source = [period]
    const added = { ...period, id: 'CP011', name: '拆架阶段' }

    expect(upsertConstructionPeriod(source, added)).toEqual([period, added])
    expect(source).toEqual([period])
  })

  test('updates an existing period by id', () => {
    const changed = { ...period, name: '拱圈浇筑阶段修订' }

    expect(upsertConstructionPeriod([period], changed)).toEqual([changed])
  })

  test('removes a period without mutating the source list', () => {
    const other = { ...period, id: 'CP011' }
    const source = [period, other]

    expect(removeConstructionPeriod(source, period.id)).toEqual([other])
    expect(source).toEqual([period, other])
  })
})
```

- [ ] **Step 2: 提交测试并通过 GitHub Actions 验证 RED**

提交：

```bash
git add src/system-management.test.ts
git commit -m "test: define construction period migration behavior"
git push -u origin agent/construction-period-config
```

查看该提交触发的 `Frontend CI`。

预期结果：`Type check` 失败，错误明确指向尚不存在的施工时段导出，例如 `ConstructionPeriod` 或 `loadConstructionPeriods`；后续测试和构建步骤因前置失败而跳过。不得在本地运行测试验证 RED。

---

### Task 2: 实现施工时段数据 API 和兼容迁移

**Files:**
- Modify: `src/system-management-enhancements.ts:1-114`
- Test: `src/system-management.test.ts`

**Interfaces:**
- Consumes: Task 1 定义的施工时段导出和测试行为。
- Produces: 可供当前旧界面代码和下一任务新界面代码共同使用的施工时段数据 API。

- [ ] **Step 1: 替换类型、存储常量和默认数据**

将文件开头改为：

```ts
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
```

- [ ] **Step 2: 实现解析、迁移和容错保存**

在用户邮箱默认值之前加入：

```ts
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
```

- [ ] **Step 3: 实现纯列表操作**

加入：

```ts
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
```

- [ ] **Step 4: 添加模块内部临时兼容别名，保持旧界面代码可编译**

在纯列表操作后加入以下非导出别名：

```ts
type TimeMarker = ConstructionPeriod
const loadTimeMarkers = loadConstructionPeriods
const saveTimeMarkers = saveConstructionPeriods
const filterTimeMarkers = filterConstructionPeriods
const upsertTimeMarker = upsertConstructionPeriod
const removeTimeMarker = removeConstructionPeriod
```

删除旧的导出类型、旧存储实现和旧纯函数，但保留上述模块内部别名直到 Task 3 完成。这样 Task 2 的数据实现可以单独通过类型检查、测试和构建。

- [ ] **Step 5: 提交实现并通过 GitHub Actions 验证 GREEN**

提交：

```bash
git add src/system-management-enhancements.ts
git commit -m "feat: migrate time markers to construction periods"
git push
```

查看最新提交触发的 `Frontend CI`。预期 `Type check`、`Run unit tests` 和 `Build production bundle` 全部成功。若失败，只读取 GitHub Actions 日志定位并修正，不得在本地执行测试或构建。

---

### Task 3: 将系统管理界面统一为施工时段配置

**Files:**
- Modify: `src/system-management-enhancements.ts:108-261`
- Test: `src/system-management.test.ts`

**Interfaces:**
- Consumes: Task 2 的 `ConstructionPeriod` 和施工时段纯函数。
- Produces: 系统管理页中的施工时段页签、列表、弹窗、检索和新存储键持久化交互。

- [ ] **Step 1: 将界面状态和编号生成改为施工时段语义**

将增强函数中的状态改为：

```ts
let periods = loadConstructionPeriods(storage)
```

将编号函数替换为：

```ts
function getNextConstructionPeriodId(periods: ConstructionPeriod[]): string {
  const next = periods.reduce((max, period) => {
    const value = Number(period.id.replace(/\D/g, ''))
    return Number.isFinite(value) ? Math.max(max, value) : max
  }, 0) + 1
  return `CP${String(next).padStart(3, '0')}`
}
```

迁移进来的 `TM001` 等旧编号仍能参与最大数字计算，新建记录统一使用 `CP` 前缀。

- [ ] **Step 2: 将新增编辑弹窗改为施工时段文案和 API**

将 `openMarkerDialog` 重命名为 `openConstructionPeriodDialog`，参数类型改为 `ConstructionPeriod`。弹窗标题使用：

```ts
<header><h3>${period ? '编辑施工时段' : '新增施工时段'}</h3><button type="button" aria-label="关闭">×</button></header>
```

保存逻辑改为：

```ts
periods = upsertConstructionPeriod(periods, {
  id: period?.id ?? getNextConstructionPeriodId(periods),
  name,
  startTime: startInput.value,
  endTime: endInput.value,
})
saveConstructionPeriods(storage, periods)
```

保存后移除当前增强面板并调用 `renderConstructionPeriodPanel()` 重新渲染。

- [ ] **Step 3: 将列表面板改为施工时段配置**

将 `renderTimeMarkerPanel` 重命名为 `renderConstructionPeriodPanel`，面板可见内容改为：

```html
<header>
  <div><h3>♢ 施工时段配置</h3><p>维护施工过程中的关键时间区段，配置结果保存在当前浏览器。</p></div>
  <button type="button" class="blue-action marker-add">＋ 新增施工时段</button>
</header>
<div class="system-tools time-marker-tools">
  <input class="marker-search" placeholder="⌕ 模糊检索标记名、起始时间或结束时间...">
  <span class="marker-count"></span>
</div>
<div class="system-table-scroll"><table>
  <thead><tr><th>序号</th><th>标记名</th><th>起始时间</th><th>结束时间</th><th>操作</th></tr></thead>
  <tbody></tbody>
</table></div>
```

列表筛选使用：

```ts
const filtered = filterConstructionPeriods(periods, search.value)
```

空状态使用：

```ts
cell.textContent = '暂无匹配的施工时段'
```

编辑和删除使用：

```ts
createButton('编辑', 'marker-edit', () => openConstructionPeriodDialog(period)),
createButton('删除', 'marker-delete', () => {
  if (!window.confirm(`确定删除施工时段“${period.name}”吗？`)) return
  periods = removeConstructionPeriod(periods, period.id)
  saveConstructionPeriods(storage, periods)
  renderRows()
}),
```

- [ ] **Step 4: 更新系统管理页标题、副标题和页签**

保持标题：

```ts
if (title && title.textContent !== '系统管理') title.textContent = '系统管理'
```

副标题改为：

```ts
const expectedSubtitle = '配置施工时段、多级预警阈值及运维账号信息。'
```

第一个页签改为：

```ts
if (tabs[0] && tabs[0].textContent !== '♢ 施工时段配置') {
  tabs[0].textContent = '♢ 施工时段配置'
}
```

调用 `renderConstructionPeriodPanel()`，并确认页面可见文本中不再出现“力学与物联采样”或“时间标记配置”。现有 `.time-marker-*` CSS 类名和 `data-time-marker-enhanced` 属性保留，因为它们不对用户显示且可避免无关样式重构。

- [ ] **Step 5: 删除 Task 2 的临时兼容别名**

删除：

```ts
type TimeMarker = ConstructionPeriod
const loadTimeMarkers = loadConstructionPeriods
const saveTimeMarkers = saveConstructionPeriods
const filterTimeMarkers = filterConstructionPeriods
const upsertTimeMarker = upsertConstructionPeriod
const removeTimeMarker = removeConstructionPeriod
```

在删除前确认文件中已经不存在对这些旧名称的调用。

- [ ] **Step 6: 提交 UI 改动并通过 GitHub Actions 全量验证**

提交：

```bash
git add src/system-management-enhancements.ts
git commit -m "feat: rename system panel to construction periods"
git push
```

查看最新提交触发的 `Frontend CI`。预期 `Type check`、`Run unit tests` 和 `Build production bundle` 全部成功。

- [ ] **Step 7: 创建 Draft PR 并核对变更范围**

创建从 `agent/construction-period-config` 到 `main` 的 Draft PR，标题：

```text
feat: 增加施工时段配置与旧数据迁移
```

PR 描述：

```markdown
## 变更内容

- 系统管理页面标题与菜单保持一致
- 将原时间标记配置统一调整为施工时段配置
- 保留列表新增、编辑、删除和模糊检索
- 将旧 `arch-monitor:time-markers` 数据自动迁移到 `arch-monitor:construction-periods`
- 后续操作仅写入新存储键，旧数据保留

## 验证结果

仅通过 GitHub Actions 验证，未在本地运行调试、测试或构建。

- Type check：通过
- Vitest unit tests：通过
- Production build：通过
```

PR 变更文件应仅包含：

```text
docs/superpowers/specs/2026-07-23-construction-period-config-design.md
docs/superpowers/plans/2026-07-23-construction-period-config.md
src/system-management-enhancements.ts
src/system-management.test.ts
```

若出现其他文件，先移除无关改动。PR 最新提交的 GitHub Actions 全部通过后，才可标记为 Ready for review 或合并。
