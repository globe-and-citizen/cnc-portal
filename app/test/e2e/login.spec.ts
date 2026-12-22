import { expect, test } from './fixtures/mocked'

/**
 * Covers US-AUTH-001: Sign in to the Client (happy path).
 *
 * SIWE login flow, driven by the in-browser e2e mock connector.
 *
 * No MetaMask extension and no running chain are involved: the mock
 * connector (registered when `VITE_E2E=true`) signs the SIWE message
 * locally with Hardhat test account #0, and the backend is stubbed so the
 * test stays hermetic and fast.
 */

// Hardhat account #0 — the address the mock connector signs with.
const TEST_ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'
const NONCE = '41vj7bz5Ow8oT5xaE'

const json = (body: unknown) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify(body)
})

test.describe('US-AUTH-001: Sign in to the Client', { tag: ['@browser', '@parallel-safe'] }, () => {
  test(
    'a portal user signs in with the mock wallet and accesses their companies',
    { tag: '@US-AUTH-001' },
    async ({ page }) => {
      // Catch-all: any backend call we don't explicitly stub returns an empty
      // 200. This prevents the global axios 401 interceptor (which logs the
      // user out and redirects to /login) from kicking in on background calls
      // the post-login screens make (e.g. /api/notification). Scoped to the
      // backend origin via regex so Vite source imports under
      // `/src/api/index.ts` aren't intercepted.
      await page.route(/\/\/[^/]+(?::\d+)?\/api\//, (route) => route.fulfill(json({})))
      await page.route('**/api/user/nonce/**', (route) => route.fulfill(json({ nonce: NONCE })))
      await page.route('**/api/auth/siwe', (route) =>
        route.fulfill(json({ accessToken: 'e2e.test.token' }))
      )
      await page.route('**/api/user/0x*', (route) =>
        route.fulfill(
          json({ address: TEST_ADDRESS, name: 'E2E Tester', nonce: NONCE, imageUrl: null })
        )
      )
      await page.route('**/api/teams**', (route) => route.fulfill(json([])))

      await page.goto('/')

      // One click: connect (mock wallet) -> sign SIWE message -> authenticate.
      await page.getByTestId('sign-in').click()

      // Successful login pushes the router to the companies page. We poll the URL
      // with `toHaveURL` rather than `waitForURL` because Vue Router's SPA
      // navigation uses pushState and never fires a `load` event, which would
      // otherwise hang `waitForURL`'s default `waitUntil: 'load'`.
      await expect(page).toHaveURL(/\/teams$/, { timeout: 15000 })
      await expect(page.locator('[data-test="team-list"]')).toBeVisible()
    }
  )
})

test.describe(
  'Restoring a portal session',
  { tag: ['@browser', '@mocked', '@parallel-safe'] },
  () => {
    test('requires sign-in when only the previous address key is present', async ({ page }) => {
      await page.addInitScript(
        ({ address }) => {
          localStorage.setItem('authToken', 'previous-token')
          localStorage.setItem('ownerAddress', address)
        },
        { address: TEST_ADDRESS }
      )
      await page.goto('/teams')
      await expect(page).toHaveURL(/\/login$/)
      await expect(page.getByTestId('sign-in')).toBeVisible()
    })

    test('[AC-US-AUTH-001-08] keeps the workspace hidden until the server verifies the saved token', async ({
      page
    }) => {
      await page.route(/\/\/[^/]+(?::\d+)?\/api\//, (route) => route.fulfill(json({})))
      await page.addInitScript(
        ({ address }) => {
          localStorage.setItem('authToken', 'expired-test-token')
          localStorage.setItem('userAddress', address)
          localStorage.setItem('isAuth', 'true')
        },
        { address: TEST_ADDRESS }
      )

      const releaseVerification = Promise.withResolvers<void>()
      await page.route('**/api/auth/token', async (route) => {
        await releaseVerification.promise
        await route.fulfill({ status: 401, json: { message: 'Unauthorized' } })
      })

      const verification = page.waitForRequest('**/api/auth/token')
      await page.goto('/teams/123/vesting')
      expect((await verification).headers().authorization).toBe('Bearer expired-test-token')

      const workspace = page.locator('[data-test="profile"], [data-test="user-name"]')
      try {
        await expect(workspace).toHaveCount(0)
        await expect(page.getByTestId('sign-in')).toHaveCount(0)
      } finally {
        releaseVerification.resolve()
      }

      await expect(page).toHaveURL(/\/login$/)
      await expect(page.getByTestId('sign-in')).toBeVisible()
      await expect(workspace).toHaveCount(0)
      expect(await page.evaluate(() => localStorage.getItem('authToken'))).toBeNull()
    })
  }
)
