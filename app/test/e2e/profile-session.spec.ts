import { expect, test } from './fixtures/mocked'
import { json, stubBackend } from './e2e-page'

test(
  '[AC-US-PROFILE-001-01] updates the displayed profile without reloading',
  { tag: ['@browser', '@mocked', '@parallel-safe'] },
  async ({ page }) => {
    const user = {
      address: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266' as const,
      name: 'Original Name',
      imageUrl: null
    }
    await stubBackend(page, {
      user,
      team: {},
      respond: (path, request) => {
        if (path === '/api/teams') return json([])
        if (path !== `/api/user/${user.address}`) return
        if (request.method() === 'PUT') user.name = 'Updated Name'
        return json(user)
      }
    })
    let navigations = 0
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) navigations++
    })
    await page.goto('/login')
    await page.getByTestId('sign-in').click()
    await expect(page.locator('[data-test="user-name"]')).toHaveText('Original Name')
    await page.locator('[data-test="edit-user-card"]').click()
    await page.locator('[data-test="name-input"]').fill('Updated Name')
    const beforeSave = navigations
    await page.locator('[data-test="submit-edit-user"]').click()
    await expect(page.locator('[data-test="user-name"]')).toHaveText('Updated Name')
    expect(navigations).toBe(beforeSave)
  }
)
