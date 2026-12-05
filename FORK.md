# FORK.md — divergence from upstream (frontend)

Upstream: `donetick/frontend@develop`. Last merged upstream commit: `ede1c38` (Release 1.2.78, 2026-11-23).

This file lists every way this fork differs from upstream, one section per feature. Keep it accurate. Upstream
merges are resolved from it (see `CLAUDE.md`). Check it against `git diff upstream/develop...HEAD --stat`.

Section template:

```
## <Feature name>
- **Purpose**: why the fork needs it.
- **Flag**: `VITE_*` var / backend setting (default: off), or "none — additive only" / "none — bug fix".
- **Fork-owned files**: new files that upstream never touches.
- **Upstream files touched**: `path` — what the hook/change is and why it has to live there.
- **Merge notes**: what to check or re-apply when upstream changes the touched areas.
```

---

## Sign-in survives a stuck IndexedDB

- **Purpose**: on mobile Safari, IndexedDB can stop answering after the tab is backgrounded. Login waited
  forever on the offline-cache clear, so sign-in spun after the server had already accepted the credentials.
- **Flag**: none (bug fix; behavior is unchanged when IndexedDB is healthy).
- **Fork-owned files**: `tests/auth-session.test.mjs`.
- **Upstream files touched**:
  - `src/utils/AuthSession.js`: the offline-cache clear during login is bounded at 3s. On timeout the stuck
    connection is dropped and clearing continues in the background. An outright failure still raises
    `SessionStorageError`.
  - `src/utils/OfflineDB.js` (web path): closes the old connection before re-opening after a visibility
    change, and shares one in-flight open between concurrent callers.
- **Merge notes**: if upstream rewrites login/session restore or `OfflineDB` opening, check the timeout and
  single-open behavior still hold (run `node --test tests/auth-session.test.mjs`). If upstream fixes the hang
  itself, drop the fork's version and this section.
- Commit: `c722a29`.

## Test-suite fixes (unit + e2e)

- **Purpose**: bring upstream's failing unit tests (30) and e2e specs (11) back to green, so fork changes can be
  verified.
- **Flag**: none.
- **Fork-owned files**: none.
- **Upstream files touched**:
  - Unit tests: `tests/action-theme`, `feedback-theme`, `navigation-theme`, `project-board-card`,
    `project-board-offline`, `project-task-row`, `settings-navigation`, `startup-screen`,
    `task-editor-compatibility` (`*.test.mjs`): new mocks and assertions updated to current upstream UI.
  - E2E: `e2e/global-setup.js` (UTC user, cleans leftover "E2E " projects/filters), `e2e/playwright.config.js`
    (UTC timezone, optional `E2E_CHROMIUM_PATH`), `e2e/run-e2e.sh` (finds the backend at `$BACKEND_DIR` or
    `../donetick`, uses `/opt/pw-browsers/chromium` when present), `e2e/fixtures/auth.js`, and specs
    `add-task-modal`, `auth`, `chore-edit`, `chores`, `projects-filters`.
  - App code, two small fixes found by the tests:
    - `src/views/components/BaseOptionPicker.jsx`: trigger `aria-label` uses the visible text.
    - `src/views/Timer/TimerDetails.jsx`: the finished-session chip uses the skin-aware completion color.
- **Merge notes**: these files conflict whenever upstream edits the same tests. **Prefer upstream's version**
  of a test, then re-run `node --test tests/` and `bash e2e/run-e2e.sh`, and re-apply only what's still needed.
  Keep the `run-e2e.sh` backend discovery and Chromium path, since cloud sessions depend on them. Drop the
  two app-code fixes if upstream fixes them differently.
- Commits: `9c71acb`, `41b5501`.

## Email notification channel

- **Purpose**: offer **Email** in Settings → Notification integrations → Service, backed by the backend fork's
  email channel (backend `FORK.md` → Email notifications).
- **Flag**: runtime, from the backend: `emailNotifications` in `GET /api/v1/fork/features`, which follows
  `DT_FORK_EMAIL_NOTIFICATIONS` on the server. Any error (older backend, offline) counts as off. The option is
  also hidden for users without an email address. Off → the screen is exactly upstream's.
- **Fork-owned files**: `src/fork/notifications/emailChannel.js` (`EMAIL_TARGET_TYPE = '100'`,
  `readForkFeatures`, `canPickEmail`), `src/fork/notifications/EmailChannelSettings.jsx` (`EmailChannelOption`,
  `EmailTargetInfo`), `src/fork/queries/useForkFeatures.js`, `public/locales/en/fork.json` (English only),
  `tests/fork-email-channel.test.mjs`.
- **Upstream files touched**:
  - `src/views/Settings/NotificationIntegrationsSettings.jsx`: one import, `<EmailChannelOption />` as the last
    child of the Service `Select`, and `<EmailTargetInfo target={target} />` after the Webhooks links line.
    `save()` is unchanged: it sends `type: 100`, and the server replaces the target with the account email.
  - `src/i18n/config.js`: `'fork'` added to `ns`. Shared by any future fork strings; keep it once.
- **Merge notes**: if upstream rewrites this screen, re-add both components (the unit test
  `fork-email-channel.test.mjs` fails if either is missing or the option leaves the `Select`). If upstream adds a
  channel with value `'100'`, change the backend and `EMAIL_TARGET_TYPE` together. If the flag is turned off
  while a user has Email saved, the Select shows empty until they pick another service (accepted).

## Periodic task levels

- **Purpose**: show and edit the backend's periodic task levels (pre-due → desirable → acceptable →
  unacceptable) for repeating tasks. Requirements: backend `docs/plans/periodic-task-levels.md`; backend
  `FORK.md` → Periodic task levels for the API and notifications.
- **Flag**: none. The owner waived the fork rules for this feature. Tasks without
  `acceptableAfterDays`/`unacceptableAfterDays` (every existing task, and every task on an older backend)
  render exactly as upstream.
- **Fork-owned files**:
  - `src/utils/ChoreLevels.js`: the level math (anchor, boundaries, eligibility, validation, timezone-aware
    calendar arithmetic with `Intl`, no new dependency), list grouping (`splitLevelGroups`), colors, and the
    editor payload helpers. Twin of the backend's `internal/chore/model/levels.go`.
  - `src/components/ChoreLevelChip.jsx`: `ChoreLevelChip` (list countdown chip), `ChoreLevelDetails` (detail
    page), `HistoryLevelChip`.
  - `src/views/ChoreEdit/ChoreLevelsSection.jsx`: switch, two day inputs, preview.
  - `src/views/components/useQuickAddLevels.jsx`: the same section in the quick-add modal (state, validity,
    request fields).
  - `public/locales/en/fork.json` (`levels.*`, English only).
  - Tests: `tests/chore-levels.test.mjs` (run as `node --test tests/*.test.mjs`), shared fixture
    `tests/fixtures/chore-levels-cases.json` (identical to the backend's
    `internal/chore/model/testdata/levels_cases.json`; change both), `e2e/tests/chore-levels.spec.js`.
- **Upstream files touched**:
  - `src/utils/ChoreCardHelpers.jsx`: `getDueDateChipColor` returns the level color first (no 48h amber for
    tasks with levels).
  - `src/utils/Chores.jsx`: default and due-date grouping put the Unacceptable/Acceptable/Desirable groups
    (from `splitLevelGroups`) where Overdue is; tasks with levels leave the date groups while due.
  - `src/views/Chores/ChoreCard.jsx`: `<ChoreLevelChip />` after the due chip, and a 6px left stripe
    (`'&::after'`) in the level color.
  - `src/views/Chores/CompactChoreCard.jsx`: the `::before` bar prefers `levelStripeColor(chore)` over
    `getPriorityColor(...)`, so the level color replaces the priority color while the task is due;
    `<ChoreLevelChip />` after `ChoreStatusChip`.
  - `src/views/ChoreEdit/ChoreEdit.jsx`: `levels` state and validation (`errors.levels`, step and section
    maps), `levels` + flat fields in the payload, forced `isRolling`, loader `setLevels(levelsFromChore(...))`,
    "from due date" radio disabled while levels are on, `<ChoreLevelsSection />` after the scheduling
    preferences box.
  - `src/views/components/AddTaskModal.jsx`: an `eslint-disable max-lines` comment (the file was 1 line under
    the cap), the import, `const levels = useQuickAddLevels(...)` after the `deadlineOffset` state,
    `levels.reset()` in `resetFormFields`, `if (!levels.apply(chore)) return` before the reminders block in
    `createChore`, `|| levels.invalid` on the Create button, and `{levels.section}` above
    `<AdvancedOptionsSection>`.
  - `src/views/ChoreEdit/ChoreView.jsx`: `<ChoreLevelDetails />` after the Due chip.
  - `src/views/History/HistoryCard.jsx`: `<HistoryLevelChip level={historyEntry.level} />`.
  - `src/views/components/CalendarCard.jsx`, `CalendarDual.jsx`, `CalendarMonthly.jsx`:
    `levelHexColor(chore) || getPriorityColor(...)` for the dot/border color.
  - `src/views/Settings/NotificationSetting.jsx`: `level_change` and `unacceptable_daily` in `freeEvents` and a
    `taskLevels` group. Its strings are in `public/locales/en/settings.json` (`notifications.taskLevels`,
    `eventLevelChange*`, `eventUnacceptableDaily*`) because the screen builds its keys from that namespace;
    Crowdin may flag them as new source strings.
- **Merge notes**:
  - `ChoreEdit.jsx` and `Chores.jsx` are the likeliest conflicts; re-apply the hooks above on upstream's code.
  - If upstream changes how "repeat from completion" computes the next due date, update `ChoreLevels.js` and
    the backend twin together and keep the shared fixture passing on both sides.
  - If upstream adds its own left stripe or recolors due chips, the level color must still win for tasks with
    levels.
  - `e2e/tests/chore-edit.spec.js` "creates a chore, edits it after reload" is flaky on upstream code too
    (editor reload overwrites the typed name); not caused by this feature.

## Claude guidance files

- **Purpose**: instructions for Claude Code on working in this fork.
- **Flag**: none.
- **Fork-owned files**: `CLAUDE.md`, `FORK.md`.
- **Upstream files touched**: none.
