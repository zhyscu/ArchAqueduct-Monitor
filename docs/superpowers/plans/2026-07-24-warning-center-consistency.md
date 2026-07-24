# 预警中心一致性与处置联动实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将预警中心、顶部消息角标、侧边栏角标和活动预警档案统一到同一响应式数据源，并完善通知接收人列表、保存时间和处置人员展示。

**Architecture:** 新建 `src/warning-center.ts` 承载预警记录、统计、通知接收人和持久化纯逻辑；新建 `src/pages/WarningCenterPage.vue` 承载预警中心界面与处置交互；`src/App.vue` 只负责全局导航和顶部未解决数量展示。通过 CSS 变量统一场景展示与预警中心的黄、橙、红三级颜色，并删除 `src/interactions.ts` 中直接修改预警 DOM 的旧逻辑。

**Tech Stack:** Vue 3 Composition API、TypeScript、Vitest、Vite、GitHub Actions。

## Global Constraints

- 所有 debug、类型检查、单元测试和生产构建仅通过 GitHub Actions 执行。
- 不在本地执行 `npm run dev`、`npm run typecheck`、`npm test` 或 `npm run build`。
- 注意、警告、严重分别复用场景展示一级黄色、二级橙色、三级红色。
- 未处理记录的处理人必须为空；处理中和已解决记录必须显示实际指派人员。
- 所有处理按钮只能出现在操作列。

---

### Task 1: 预警纯逻辑测试先行

**Files:**
- Create: `src/warning-center.test.ts`
- Create: `src/warning-center.ts`

**Interfaces:**
- Produces: `AlertRecord`、`AlertLevel`、`AlertStatus`、`NotificationRecipient`、`DEFAULT_ALERTS`、`DEFAULT_NOTIFICATION_SETTINGS`。
- Produces: `getAlertStatistics(alerts)`、`getUnresolvedCount(alerts)`、`updateAlertStatus(alerts, id, status, assignee)`、`addNotificationRecipient(recipients, recipient)`、`removeNotificationRecipient(recipients, id)`、`saveNotificationSettings(storage, settings, now)`、`loadNotificationSettings(storage)`。

- [ ] **Step 1: 写失败测试**

测试必须覆盖：

```ts
expect(getUnresolvedCount(DEFAULT_ALERTS)).toBe(3)
expect(getAlertStatistics(DEFAULT_ALERTS)).toEqual({ critical: 1, warning: 1, attention: 1, resolved: 1 })
expect(updateAlertStatus(DEFAULT_ALERTS, 'ALT001', 'resolved', '现场勘测巡查员')[0]).toMatchObject({ status: 'resolved', assignee: '现场勘测巡查员' })
expect(updateAlertStatus(DEFAULT_ALERTS, 'ALT003', 'unhandled', '不应保留')).toMatchObject([{ id: 'ALT003', assignee: '' }])
expect(addNotificationRecipient([{ id: 'REC001', name: '系统管理员', email: 'admin@company.com' }], { id: 'REC002', name: '项目负责人', email: 'ADMIN@company.com' }).ok).toBe(false)
expect(removeNotificationRecipient([{ id: 'REC001', name: '系统管理员', email: 'admin@company.com' }], 'REC001').ok).toBe(false)
```

- [ ] **Step 2: 提交失败测试并创建 Draft PR**

Commit: `test: define warning center state behavior`

Expected GitHub Actions result: Type check 或 Vitest 因 `warning-center.ts` 尚未实现而失败。

- [ ] **Step 3: 实现最小纯逻辑**

`AlertRecord` 字段：

```ts
interface AlertRecord {
  id: string
  alarmTime: string
  level: 'attention' | 'warning' | 'critical'
  point: string
  category: string
  value: string
  threshold: string
  status: 'unhandled' | 'processing' | 'resolved'
  assignee: string
}
```

通知设置字段：

```ts
interface NotificationSettings {
  emailEnabled: boolean
  popupEnabled: boolean
  recipients: NotificationRecipient[]
  lastSavedAt: string
}
```

保存函数返回：

```ts
{ ok: true, settings: NotificationSettings }
// 或
{ ok: false, error: string }
```

- [ ] **Step 4: 通过 GitHub Actions 验证纯逻辑**

Expected: Type check、Vitest、build 全部通过。

- [ ] **Step 5: 提交**

Commit: `feat: add warning center state model`

---

### Task 2: 新建响应式预警中心页面

**Files:**
- Create: `src/pages/WarningCenterPage.vue`
- Create: `src/warning-center.css`
- Modify: `src/main.ts`
- Modify: `src/App.vue`

**Interfaces:**
- Consumes: Task 1 导出的预警类型、统计函数和通知设置函数。
- Produces: `WarningCenterPage` 组件事件 `alerts-change`，payload 为最新 `AlertRecord[]`。

- [ ] **Step 1: 在 `App.vue` 建立全局预警状态**

```ts
const warningAlerts = ref(loadAlerts(window.localStorage))
const unresolvedAlertCount = computed(() => getUnresolvedCount(warningAlerts.value))
```

顶部铃铛、顶部弹层和侧边栏菜单角标全部绑定 `unresolvedAlertCount`，不得保留写死的 `3`。

- [ ] **Step 2: 新建 `WarningCenterPage.vue`**

页面包含：

1. 四个统计卡片，注意、警告、严重由 `getAlertStatistics` 计算；正常运行保持既有展示值 157。
2. 接收人员表格：序号、接收人、邮箱、操作。
3. “新增接收人”按钮与表单弹窗。
4. 每行删除按钮；最后一名接收人不可删除。
5. 通知方式复选框。
6. 保存按钮、最近保存时间和保存成功/失败提示。
7. 活动预警表格：报警时间、报警等级、监测点、监测类别、监测值、阈值要求、处理状态、处理人、操作。
8. 处理人列仅展示文字；按钮位于操作列。
9. 处置弹窗支持“处理中”“已解决”“跟踪观察”。

- [ ] **Step 3: 处置后同步全局状态**

组件更新本地 `alerts` 后触发：

```ts
emit('alerts-change', alerts.value.map(alert => ({ ...alert })))
```

`App.vue` 接收后更新 `warningAlerts`，顶部统计和菜单角标自动刷新。

- [ ] **Step 4: 替换原内联预警模板**

将 `App.vue` 中 `active==='warnings'` 的整段静态 HTML 替换为：

```vue
<WarningCenterPage
  v-else-if="active==='warnings'"
  :alerts="warningAlerts"
  @alerts-change="warningAlerts=$event"
/>
```

- [ ] **Step 5: 在 `main.ts` 引入样式**

```ts
import './warning-center.css'
```

- [ ] **Step 6: 通过 GitHub Actions 验证**

Expected: Type check、Vitest、build 全部通过。

- [ ] **Step 7: 提交**

Commit: `feat: add reactive warning center page`

---

### Task 3: 统一三级预警颜色

**Files:**
- Create: `src/alarm-levels.css`
- Modify: `src/main.ts`
- Modify: `src/exact-six.css`
- Modify: `src/pages/WarningCenterPage.vue`
- Test: `src/warning-center.test.ts`

**Interfaces:**
- Produces CSS 变量：`--alarm-attention`、`--alarm-warning`、`--alarm-critical`。

- [ ] **Step 1: 增加颜色常量测试**

`warning-center.ts` 导出：

```ts
export const ALERT_LEVEL_CLASS = {
  attention: 'alarm-level-attention',
  warning: 'alarm-level-warning',
  critical: 'alarm-level-critical',
} as const
```

测试三个等级都映射到唯一 class。

- [ ] **Step 2: 新建统一颜色文件**

```css
:root {
  --alarm-attention: #facc15;
  --alarm-warning: #f97316;
  --alarm-critical: #ef4444;
}
```

同时定义统计标志、等级标签、分布点和阈值等级的通用类。

- [ ] **Step 3: 场景展示阈值颜色引用变量**

在 `exact-six.css` 尾部增加对 `.threshold-levels span:nth-child(1..3)` 的变量绑定，禁止在预警中心重复写颜色值。

- [ ] **Step 4: 预警中心引用统一类**

统计卡片、等级单元格和报警分布点通过 `ALERT_LEVEL_CLASS[level]` 使用统一颜色。

- [ ] **Step 5: GitHub Actions 验证并提交**

Commit: `style: unify warning level colors`

---

### Task 4: 删除旧 DOM 预警交互并完成回归验证

**Files:**
- Modify: `src/interactions.ts`
- Modify: `src/App.vue`
- Test: `src/warning-center.test.ts`

**Interfaces:**
- Removes: `openAlertModal(row)` 及 `.alarm-table` 的 DOM 状态直改逻辑。

- [ ] **Step 1: 删除旧交互分支**

删除：

```ts
function openAlertModal(row: HTMLElement) { ... }
```

以及点击、双击 `.alarm-table` 时调用该函数的分支；删除“保存通知设置”仅弹 Toast 的旧分支，避免与 Vue 页面重复处理。

- [ ] **Step 2: 检查无静态未解决数字**

`App.vue` 中不得再存在：

```html
<em>3</em>
<span>3 条未解决</span>
badge:3
```

- [ ] **Step 3: 检查处理人规则**

单元测试覆盖：

- `unhandled` 强制 `assignee === ''`；
- `processing` 与 `resolved` 保存所选姓名；
- 记录不存在时原数组保持不变；
- 更新函数不修改原数组。

- [ ] **Step 4: 最终 GitHub Actions 验证**

Expected:

- Install dependencies：通过；
- Type check：通过；
- Vitest：通过；
- Production build：通过。

- [ ] **Step 5: 核对 PR 文件范围并更新 PR 描述**

只允许包含本规格、实施计划及以下功能文件：

- `src/App.vue`
- `src/main.ts`
- `src/interactions.ts`
- `src/warning-center.ts`
- `src/warning-center.test.ts`
- `src/pages/WarningCenterPage.vue`
- `src/alarm-levels.css`
- `src/warning-center.css`
- 必要的 `src/exact-six.css`

- [ ] **Step 6: 提交**

Commit: `fix: synchronize warning resolution counts`
