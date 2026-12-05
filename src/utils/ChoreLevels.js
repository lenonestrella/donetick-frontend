// Periodic task levels (backend: docs/plans/periodic-task-levels.md).
//
// A repeating task measured from its last completion can carry two thresholds,
// acceptableAfterDays (X) and unacceptableAfterDays (Y). Counted from the
// anchor (the current due date minus one repeat interval), they split time into:
//
//   t <  due                     → pre_due
//   t <  anchor + (X + 1) days   → desirable
//   t <  anchor + (Y + 1) days   → acceptable
//   otherwise                    → unacceptable
//
// Days are calendar days in the task's timezone, so every boundary falls at the
// due date's time of day. This mirrors internal/chore/model/levels.go in the
// backend; tests/fixtures/chore-levels-cases.json is shared with its tests.
// Keep the two in step. No imports, so Node tests can load it directly.

export const LEVEL_PRE_DUE = 'pre_due'
export const LEVEL_DESIRABLE = 'desirable'
export const LEVEL_ACCEPTABLE = 'acceptable'
export const LEVEL_UNACCEPTABLE = 'unacceptable'

// Joy UI colors per level (FR22).
export const LEVEL_COLORS = {
  [LEVEL_PRE_DUE]: 'neutral',
  [LEVEL_DESIRABLE]: 'success',
  [LEVEL_ACCEPTABLE]: 'warning',
  [LEVEL_UNACCEPTABLE]: 'danger',
}

// Levels that put a task in its own list group, most urgent first.
export const DUE_LEVELS = [
  LEVEL_UNACCEPTABLE,
  LEVEL_ACCEPTABLE,
  LEVEL_DESIRABLE,
]

const DAY_UNITS = ['days', 'weeks', 'months', 'years']

export const isLevelsEligible = (frequencyType, unit) => {
  if (['daily', 'weekly', 'monthly', 'yearly'].includes(frequencyType)) {
    return true
  }
  return frequencyType === 'interval' && DAY_UNITS.includes(unit)
}

// The longest the repeat interval can be in days. The acceptable threshold
// must exceed it. 0 for ineligible types.
export const levelsMaxIntervalDays = (frequencyType, frequency, unit) => {
  if (!isLevelsEligible(frequencyType, unit)) return 0
  const fixed = { daily: 1, weekly: 7, monthly: 31, yearly: 366 }
  if (fixed[frequencyType]) return fixed[frequencyType]
  const n = Math.max(1, Number(frequency) || 0)
  return n * { days: 1, weeks: 7, months: 31, years: 366 }[unit]
}

export const validLevels = (frequencyType, frequency, unit, x, y) => {
  const maxInterval = levelsMaxIntervalDays(frequencyType, frequency, unit)
  return (
    maxInterval > 0 &&
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x > maxInterval &&
    y > x
  )
}

export const hasLevels = chore =>
  Number.isInteger(chore?.acceptableAfterDays) &&
  Number.isInteger(chore?.unacceptableAfterDays)

// --- calendar arithmetic in an IANA timezone, like Go's time.AddDate in a Location

const formatters = {}
const formatterFor = timeZone => {
  if (!formatters[timeZone]) {
    formatters[timeZone] = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
  }
  return formatters[timeZone]
}

const resolveZone = timeZone => {
  if (!timeZone) return 'UTC'
  try {
    formatterFor(timeZone)
    return timeZone
  } catch {
    return 'UTC' // unknown zone: the backend falls back to UTC as well
  }
}

// Wall-clock fields of an instant in timeZone.
const wallClock = (ms, timeZone) => {
  const parts = {}
  for (const { type, value } of formatterFor(timeZone).formatToParts(ms)) {
    parts[type] = Number(value)
  }
  return {
    year: parts.year,
    month: parts.month - 1,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
    ms: ((ms % 1000) + 1000) % 1000,
  }
}

const offsetAt = (ms, timeZone) => {
  const w = wallClock(ms, timeZone)
  const asUTC = Date.UTC(
    w.year,
    w.month,
    w.day,
    w.hour,
    w.minute,
    w.second,
    w.ms,
  )
  return asUTC - ms
}

// The instant of a wall-clock time in timeZone. Fields may overflow (day 32),
// like Go's time.Date.
const fromWallClock = (w, timeZone) => {
  const asUTC = Date.UTC(
    w.year,
    w.month,
    w.day,
    w.hour,
    w.minute,
    w.second,
    w.ms,
  )
  let ms = asUTC - offsetAt(asUTC, timeZone)
  ms = asUTC - offsetAt(ms, timeZone)
  return ms
}

const addDays = (ms, days, timeZone) => {
  const w = wallClock(ms, timeZone)
  return fromWallClock({ ...w, day: w.day + days }, timeZone)
}

// Months and years clamp to the end of the month (Mar 31 − 1 month = Feb 28).
const addMonthsClamped = (ms, months, timeZone) => {
  const w = wallClock(ms, timeZone)
  const first = new Date(Date.UTC(w.year, w.month + months, 1))
  const lastDay = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate()
  return fromWallClock(
    {
      ...w,
      year: first.getUTCFullYear(),
      month: first.getUTCMonth(),
      day: Math.min(w.day, lastDay),
    },
    timeZone,
  )
}

// Steps one repeat interval from ms: back with sign -1, forward with 1.
const stepInterval = (ms, frequencyType, frequency, unit, timeZone, sign) => {
  const n = Number(frequency) || 0
  switch (frequencyType) {
    case 'daily':
      return addDays(ms, sign, timeZone)
    case 'weekly':
      return addDays(ms, 7 * sign, timeZone)
    case 'monthly':
      return addMonthsClamped(ms, sign, timeZone)
    case 'yearly':
      return addMonthsClamped(ms, 12 * sign, timeZone)
  }
  switch (unit) {
    case 'days':
      return addDays(ms, n * sign, timeZone)
    case 'weeks':
      return addDays(ms, 7 * n * sign, timeZone)
    case 'months':
      return addMonthsClamped(ms, n * sign, timeZone)
    default:
      return addMonthsClamped(ms, 12 * n * sign, timeZone)
  }
}

const boundariesFrom = (dueMs, settings) => {
  const {
    acceptableAfterDays,
    frequency,
    frequencyType,
    timeZone,
    unacceptableAfterDays,
    unit,
  } = settings
  const anchor = stepInterval(
    dueMs,
    frequencyType,
    frequency,
    unit,
    timeZone,
    -1,
  )
  return {
    anchor: new Date(anchor),
    due: new Date(dueMs),
    acceptable: new Date(addDays(anchor, acceptableAfterDays + 1, timeZone)),
    unacceptable: new Date(
      addDays(anchor, unacceptableAfterDays + 1, timeZone),
    ),
  }
}

const settingsOf = chore => ({
  frequencyType: chore.frequencyType,
  frequency: chore.frequency,
  unit: chore.frequencyMetadata?.unit,
  timeZone: resolveZone(chore.frequencyMetadata?.timezone),
  acceptableAfterDays: chore.acceptableAfterDays,
  unacceptableAfterDays: chore.unacceptableAfterDays,
})

// The instants the task changes level for its current due date, or null when
// it has no levels, no due date, or an ineligible repeat type.
export const getLevelBoundaries = chore => {
  if (!hasLevels(chore) || !chore.nextDueDate) return null
  const settings = settingsOf(chore)
  if (!isLevelsEligible(settings.frequencyType, settings.unit)) return null
  return boundariesFrom(new Date(chore.nextDueDate).getTime(), settings)
}

export const levelAt = (boundaries, now) => {
  const t = new Date(now).getTime()
  if (t < boundaries.due.getTime()) return LEVEL_PRE_DUE
  if (t < boundaries.acceptable.getTime()) return LEVEL_DESIRABLE
  if (t < boundaries.unacceptable.getTime()) return LEVEL_ACCEPTABLE
  return LEVEL_UNACCEPTABLE
}

// The task's level at now, or null when it has none.
export const getChoreLevel = (chore, now = new Date()) => {
  const boundaries = getLevelBoundaries(chore)
  return boundaries ? levelAt(boundaries, now) : null
}

// Level, when the level started, and the next level with when it starts (null
// once unacceptable). Null when the task has no levels.
export const getLevelInfo = (chore, now = new Date()) => {
  const boundaries = getLevelBoundaries(chore)
  if (!boundaries) return null
  const level = levelAt(boundaries, now)
  const steps = {
    [LEVEL_PRE_DUE]: [null, LEVEL_DESIRABLE, boundaries.due],
    [LEVEL_DESIRABLE]: [
      boundaries.due,
      LEVEL_ACCEPTABLE,
      boundaries.acceptable,
    ],
    [LEVEL_ACCEPTABLE]: [
      boundaries.acceptable,
      LEVEL_UNACCEPTABLE,
      boundaries.unacceptable,
    ],
    [LEVEL_UNACCEPTABLE]: [boundaries.unacceptable, null, null],
  }
  const [since, nextLevel, nextAt] = steps[level]
  return { level, boundaries, since, nextLevel, nextAt }
}

// Whole days from a to b, rounding off a DST hour.
export const daysBetween = (a, b) =>
  Math.floor(
    (new Date(b).getTime() - new Date(a).getTime()) / 86400000 + 1 / 24,
  )

// The boundaries a task would have if completed at now (edit page preview).
export const previewLevels = (
  { frequency, frequencyType, timezone, unit, x, y },
  now = new Date(),
) => {
  const timeZone = resolveZone(timezone)
  const anchor = new Date(now).getTime()
  return {
    anchor: new Date(anchor),
    due: new Date(
      stepInterval(anchor, frequencyType, frequency, unit, timeZone, 1),
    ),
    acceptable: new Date(addDays(anchor, x + 1, timeZone)),
    unacceptable: new Date(addDays(anchor, y + 1, timeZone)),
  }
}

// List groups for tasks that are due (FR25): Unacceptable, Acceptable,
// Desirable, each ordered by who entered the level first. Started and pending
// approval tasks are left to the caller's own groups. rest is every other task.
const LEVEL_GROUPS = {
  [LEVEL_UNACCEPTABLE]: { name: 'Unacceptable', color: '#F03A47' },
  [LEVEL_ACCEPTABLE]: { name: 'Acceptable', color: '#f6ad55' },
  [LEVEL_DESIRABLE]: { name: 'Desirable', color: '#4ec1a2' },
}

export const splitLevelGroups = (chores, now = new Date()) => {
  const byLevel = {
    [LEVEL_UNACCEPTABLE]: [],
    [LEVEL_ACCEPTABLE]: [],
    [LEVEL_DESIRABLE]: [],
  }
  const rest = []
  for (const chore of chores) {
    const info = [1, 2, 3].includes(chore.status)
      ? null
      : getLevelInfo(chore, now)
    if (info && byLevel[info.level]) {
      byLevel[info.level].push({ chore, since: info.since.getTime() })
    } else {
      rest.push(chore)
    }
  }
  const groups = DUE_LEVELS.filter(level => byLevel[level].length > 0).map(
    level => ({
      ...LEVEL_GROUPS[level],
      level,
      content: byLevel[level]
        .sort((a, b) => a.since - b.since)
        .map(entry => entry.chore),
    }),
  )
  return { groups, rest }
}

// Joy palette token for the card stripe of a task that is due (desirable,
// acceptable or unacceptable), or null.
export const levelStripeColor = (chore, now = new Date()) => {
  const level = getChoreLevel(chore, now)
  return DUE_LEVELS.includes(level) ? `${LEVEL_COLORS[level]}.500` : null
}

// The levels part of the task editor's save payload. Always sent, so turning
// levels off (or switching to a repeat type without levels) clears them.
export const levelsPayload = (levels, frequencyType, unit) =>
  levels && isLevelsEligible(frequencyType, unit)
    ? {
        acceptableAfterDays: levels.acceptableAfterDays,
        unacceptableAfterDays: levels.unacceptableAfterDays,
      }
    : { acceptableAfterDays: null, unacceptableAfterDays: null }

// The editor's levels state from a loaded task: null when it has none.
export const levelsFromChore = chore =>
  hasLevels(chore)
    ? {
        acceptableAfterDays: chore.acceptableAfterDays,
        unacceptableAfterDays: chore.unacceptableAfterDays,
      }
    : null

// Hex color of a task that is due, for plain CSS such as calendar dots (FR29);
// null otherwise, so callers fall back to their usual color.
export const levelHexColor = (chore, now = new Date()) => {
  const level = getChoreLevel(chore, now)
  return LEVEL_GROUPS[level]?.color ?? null
}
