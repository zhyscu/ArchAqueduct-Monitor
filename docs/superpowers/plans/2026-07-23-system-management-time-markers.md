# System Management Time Markers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the mechanics/IoT settings panel with persistent time-marker CRUD and align the user-account table with the requested columns.

**Architecture:** Add an isolated system-management enhancement module invoked after Vue mounts, following the repository's existing interaction-installer pattern. Keep persistence and list operations as pure exported functions so Vitest can verify them without a browser environment.

**Tech Stack:** Vue 3, TypeScript 5.8, Vite 6, Vitest 2, browser localStorage, GitHub Actions.

## Global Constraints

- The page title must be exactly `系统管理`.
- Time-marker fields are sequence number, marker name, start time, and end time.
- The time-marker list must support add, edit, delete, and fuzzy search.
- Time-marker data must persist in localStorage.
- The user list must remove the role-permission column and insert email after contact information.
- Debugging, type checks, tests, and builds must run through GitHub Actions only.

---

### Task 1: Time-marker data operations

**Files:**
- Create: `src/system-management-enhancements.ts`
- Test: `src/system-management.test.ts`

**Interfaces:**
- Produces: `loadTimeMarkers`, `saveTimeMarkers`, `filterTimeMarkers`, `upsertTimeMarker`, and `removeTimeMarker`.

- [x] Write Vitest cases for default loading, persistence, malformed storage, fuzzy search, add, update, and delete.
- [x] Implement immutable time-marker operations and localStorage serialization.
- [ ] Run `npm test -- --run` in GitHub Actions; expected result is all tests passing.

### Task 2: System-management page behavior

**Files:**
- Create: `src/system-management-enhancements.ts`
- Create: `src/system-management-enhancements.css`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: the pure time-marker functions from Task 1.
- Produces: `installSystemManagementEnhancements(): () => void`.

- [x] Rename the visible page title and first tab.
- [x] Render time-marker search, table, add/edit modal, validation, delete confirmation, and persistence.
- [x] Remove the user-list role column, insert email after contact, and add email capture to the account form.
- [x] Import the enhancement stylesheet and invoke the installer after Vue mounts.
- [ ] Run `npm run typecheck` and `npm run build` in GitHub Actions; expected result is success.

### Task 3: GitHub Actions verification

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: existing npm scripts from `package.json`.
- Produces: one `verify` job for pushes and pull requests.

- [x] Configure Node.js 20 with npm cache and `npm ci`.
- [x] Execute type checking, Vitest in run mode, and the production build.
- [ ] Confirm the workflow is green after the branch is pushed to GitHub.
