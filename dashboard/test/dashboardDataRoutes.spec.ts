import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => vi.unstubAllGlobals())

describe('dashboard data routes', () => {
  it('returns customers with distinct IDs and recognized subscription statuses', async () => {
    vi.stubGlobal('eventHandler', (handler: unknown) => handler)
    const { default: list } = await import('../server/api/customers')
    const customers = await list({} as never)
    expect(customers.length).toBeGreaterThan(0)
    expect(new Set(customers.map(user => user.id)).size).toBe(customers.length)
    for (const customer of customers) {
      expect(customer).toMatchObject({ name: expect.any(String), email: expect.stringContaining('@') })
      expect(['subscribed', 'unsubscribed', 'bounced']).toContain(customer.status)
    }
  })

  it('provides assignable member roles and searchable identities', async () => {
    vi.stubGlobal('eventHandler', (handler: unknown) => handler)
    const { default: list } = await import('../server/api/members')
    const members = await list({} as never)
    expect(members.length).toBeGreaterThan(0)
    for (const member of members) {
      expect(member).toMatchObject({ name: expect.any(String), username: expect.any(String) })
      expect(['member', 'owner']).toContain(member.role)
    }
  })

  it('provides dated messages and notification senders for the inbox', async () => {
    vi.stubGlobal('eventHandler', (handler: unknown) => handler)
    const { default: listMail } = await import('../server/api/mails')
    const { default: listNotifications } = await import('../server/api/notifications')
    const mails = await listMail({} as never)
    const notifications = await listNotifications({} as never)
    expect(mails.length).toBeGreaterThan(0)
    expect(notifications.length).toBeGreaterThan(0)
    for (const mail of mails) {
      expect(mail.from.name).toBeTruthy()
      expect(mail.subject).toBeTruthy()
      expect(mail.body).toBeTruthy()
      expect(Number.isFinite(Date.parse(mail.date))).toBe(true)
    }
    for (const notification of notifications) {
      expect(notification.sender.name).toBeTruthy()
      expect(notification.body).toBeTruthy()
      expect(Number.isFinite(Date.parse(notification.date))).toBe(true)
    }
  })
})
