// Periodic task levels (backend: docs/plans/periodic-task-levels.md).
import { expect, test } from '../fixtures/auth.js'
import { API_URL } from '../global-setup.js'

const DAY = 24 * 60 * 60 * 1000

const api = async (page, path, options = {}) => {
  const token = await page.evaluate(() => localStorage.getItem('token'))
  const res = await fetch(`${API_URL}/api/v1${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  expect(res.ok, `${path}: ${res.status}`).toBe(true)
  return res.json()
}

// A weekly task with levels 14/30, due daysAgo days ago.
const createLevelTask = (page, name, daysAgo) =>
  api(page, '/chores/', {
    method: 'POST',
    body: JSON.stringify({
      name,
      frequencyType: 'weekly',
      frequency: 1,
      isRolling: true,
      nextDueDate: new Date(Date.now() - daysAgo * DAY).toISOString(),
      assignStrategy: 'no_assignee',
      levels: { acceptableAfterDays: 14, unacceptableAfterDays: 30 },
    }),
  })

test.describe('Periodic task levels', () => {
  test.use({ storageState: '.auth/state.json' })

  test('turns levels on in the editor and saves them', async ({ page }) => {
    const choreName = `E2E Levels ${Date.now()}`
    await page.goto('/chores/create')
    await page.locator('input').first().fill(choreName)
    await page.getByRole('combobox', { name: 'Schedule type' }).click()
    await page.getByRole('option', { name: 'Repeating task' }).click()
    await page.getByLabel('Weekly').click()

    await page.getByLabel('Tolerance levels').check()
    await expect(page.getByText('If completed today:')).toBeVisible()

    await page.getByRole('button', { name: 'Create' }).click()
    await page.waitForURL('**/chores', { timeout: 15_000 })

    const { res: chores } = await api(page, '/chores/')
    const created = chores.find(c => c.name === choreName)
    expect(created).toBeDefined()
    expect(created.acceptableAfterDays).toBe(14)
    expect(created.unacceptableAfterDays).toBe(30)
    expect(created.isRolling).toBe(true)
  })

  test('turns levels on in the quick-add modal', async ({ page }) => {
    const choreName = `E2E Quick Levels ${Date.now()}`
    await page.goto('/chores')
    await page.getByTestId('open-add-task-modal').click()
    const dialog = page.getByRole('dialog', { name: 'Create new task' })
    await dialog.locator('textarea').fill(choreName)

    // Hidden until the task repeats on an eligible schedule
    await expect(dialog.getByLabel('Tolerance levels')).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Repeat', exact: true }).click()
    const repeatDialog = page.getByRole('dialog', { name: 'Repeat Schedule' })
    await repeatDialog
      .getByRole('checkbox', { name: 'Weekly', exact: true })
      .click()
    await repeatDialog
      .getByRole('button', { name: 'Apply', exact: true })
      .click()

    await dialog.getByLabel('Tolerance levels').check()
    await expect(dialog.getByText('If completed today:')).toBeVisible()

    // Invalid thresholds block creation
    const create = dialog.getByRole('button', { name: 'Create', exact: true })
    const acceptable = dialog.locator('input[type=number]').first()
    await acceptable.fill('3')
    await expect(create).toBeDisabled()
    await acceptable.fill('14')

    await create.click()
    await expect(dialog).toBeHidden()

    const { res: chores } = await api(page, '/chores/')
    const created = chores.find(c => c.name === choreName)
    expect(created).toBeDefined()
    expect(created.frequencyType).toBe('weekly')
    expect(created.acceptableAfterDays).toBe(14)
    expect(created.unacceptableAfterDays).toBe(30)
    expect(created.isRolling).toBe(true)
  })

  test('groups and labels tasks by level, and records the level in history', async ({
    page,
  }) => {
    await page.goto('/chores') // the API helper reads the token from the app
    const stamp = Date.now()
    const acceptableName = `E2E Acceptable ${stamp}` // day 27
    const unacceptableName = `E2E Unacceptable ${stamp}` // day 47
    const { res: acceptableId } = await createLevelTask(
      page,
      acceptableName,
      20,
    )
    await createLevelTask(page, unacceptableName, 40)

    await page.goto('/chores')
    await expect(page.getByText(acceptableName)).toBeVisible({
      timeout: 10_000,
    })
    await expect(page.getByText('Unacceptable', { exact: true })).toBeVisible()
    await expect(page.getByText('Acceptable', { exact: true })).toBeVisible()
    await expect(
      page.getByText(/^Acceptable · unacceptable in \dd$/).first(),
    ).toBeVisible()
    await expect(page.getByText(/^Unacceptable · \d+d$/).first()).toBeVisible()

    await api(page, `/chores/${acceptableId}/do`, {
      method: 'POST',
      body: '{}',
    })
    await page.goto(`/chores/${acceptableId}/history`)
    await expect(
      page.locator('.MuiChip-root', { hasText: /^Acceptable$/ }).first(),
    ).toBeVisible({ timeout: 10_000 })
  })
})
