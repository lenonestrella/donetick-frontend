// Periodic task levels: the level helper must agree with the backend on every
// boundary. tests/fixtures/chore-levels-cases.json is a copy of the backend's
// internal/chore/model/testdata/levels_cases.json; keep them identical.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
  daysBetween,
  getChoreLevel,
  getLevelBoundaries,
  getLevelInfo,
  LEVEL_ACCEPTABLE,
  LEVEL_DESIRABLE,
  LEVEL_UNACCEPTABLE,
  levelsFromChore,
  levelsMaxIntervalDays,
  levelsPayload,
  levelStripeColor,
  previewLevels,
  splitLevelGroups,
  validLevels,
} from '../src/utils/ChoreLevels.js'

const cases = JSON.parse(
  readFileSync(
    new URL('./fixtures/chore-levels-cases.json', import.meta.url),
    'utf8',
  ),
)

for (const c of cases) {
  test(`shared case: ${c.name}`, () => {
    const chore = {
      frequencyType: c.frequencyType,
      frequency: c.frequency,
      frequencyMetadata: { unit: c.unit, timezone: c.timezone },
      nextDueDate: c.nextDueDate,
      acceptableAfterDays: c.acceptableAfterDays,
      unacceptableAfterDays: c.unacceptableAfterDays,
    }
    assert.equal(getChoreLevel(chore, new Date(c.at)), c.level)
    const b = getLevelBoundaries(chore)
    if (c.acceptable)
      assert.equal(
        b.acceptable.toISOString(),
        new Date(c.acceptable).toISOString(),
      )
    if (c.unacceptable)
      assert.equal(
        b.unacceptable.toISOString(),
        new Date(c.unacceptable).toISOString(),
      )
  })
}

test('validLevels requires interval < acceptable < unacceptable', () => {
  assert.equal(validLevels('weekly', 1, undefined, 14, 30), true)
  assert.equal(validLevels('weekly', 1, undefined, 7, 30), false)
  assert.equal(validLevels('weekly', 1, undefined, 14, 14), false)
  assert.equal(validLevels('monthly', 1, undefined, 31, 60), false)
  assert.equal(validLevels('interval', 2, 'weeks', 15, 30), true)
  assert.equal(validLevels('interval', 8, 'hours', 14, 30), false)
  assert.equal(validLevels('days_of_the_week', 1, undefined, 14, 30), false)
  assert.equal(validLevels('weekly', 1, undefined, 14.5, 30), false)
  assert.equal(levelsMaxIntervalDays('interval', 2, 'months'), 62)
})

test('getLevelInfo gives the current level and the next boundary', () => {
  const chore = {
    frequencyType: 'weekly',
    frequency: 1,
    nextDueDate: '2026-12-08T09:00:00Z',
    acceptableAfterDays: 14,
    unacceptableAfterDays: 30,
  }
  const desirable = getLevelInfo(chore, new Date('2026-12-13T09:00:00Z'))
  assert.equal(desirable.level, LEVEL_DESIRABLE)
  assert.equal(desirable.nextLevel, LEVEL_ACCEPTABLE)
  assert.equal(desirable.nextAt.toISOString(), '2026-12-16T09:00:00.000Z')

  const unacceptable = getLevelInfo(chore, new Date('2027-01-06T10:00:00Z'))
  assert.equal(unacceptable.level, LEVEL_UNACCEPTABLE)
  assert.equal(unacceptable.nextLevel, null)
  assert.equal(daysBetween(unacceptable.since, '2027-01-06T10:00:00Z'), 5)
})

test('previewLevels counts from a completion now', () => {
  const p = previewLevels(
    { frequencyType: 'weekly', frequency: 1, x: 14, y: 30, timezone: 'UTC' },
    new Date('2026-12-04T09:00:00Z'),
  )
  assert.equal(p.due.toISOString(), '2026-12-11T09:00:00.000Z')
  assert.equal(p.acceptable.toISOString(), '2026-12-19T09:00:00.000Z')
  assert.equal(p.unacceptable.toISOString(), '2027-01-04T09:00:00.000Z')
})

const weekly = (name, nextDueDate, extra = {}) => ({
  name,
  frequencyType: 'weekly',
  frequency: 1,
  nextDueDate,
  acceptableAfterDays: 14,
  unacceptableAfterDays: 30,
  ...extra,
})

test('splitLevelGroups puts due tasks in level groups, most urgent first', () => {
  const now = new Date('2026-12-20T12:00:00Z')
  const chores = [
    weekly('desirable', '2026-12-18T09:00:00Z'),
    weekly('acceptable later', '2026-12-12T09:00:00Z'), // acceptable since Dec 20
    weekly('acceptable earlier', '2026-12-10T09:00:00Z'), // since Dec 18
    weekly('unacceptable', '2026-11-01T09:00:00Z'),
    weekly('pre-due', '2026-12-25T09:00:00Z'),
    weekly('started', '2026-11-01T09:00:00Z', { status: 1 }),
    { name: 'no levels', nextDueDate: '2026-11-01T09:00:00Z' },
  ]
  const { groups, rest } = splitLevelGroups(chores, now)
  assert.deepEqual(
    groups.map(g => [g.name, g.content.map(c => c.name)]),
    [
      ['Unacceptable', ['unacceptable']],
      ['Acceptable', ['acceptable earlier', 'acceptable later']],
      ['Desirable', ['desirable']],
    ],
  )
  assert.deepEqual(
    rest.map(c => c.name),
    ['pre-due', 'started', 'no levels'],
  )
  assert.equal(levelStripeColor(chores[0], now), 'success.500')
  assert.equal(levelStripeColor(chores[4], now), null)
})

test('levelsPayload clears levels when off or no longer eligible', () => {
  const on = { acceptableAfterDays: 14, unacceptableAfterDays: 30 }
  assert.deepEqual(levelsPayload(on, 'weekly'), on)
  const cleared = { acceptableAfterDays: null, unacceptableAfterDays: null }
  assert.deepEqual(levelsPayload(null, 'weekly'), cleared)
  assert.deepEqual(levelsPayload(on, 'days_of_the_week'), cleared)
  assert.deepEqual(levelsFromChore(weekly('x', null)), on)
  assert.equal(levelsFromChore({ acceptableAfterDays: null }), null)
})
