import { describe, expect, it } from 'vitest';
import { getNotificationsQuerySchema } from '../notification';

describe('notification read filter', () => {
  it.each([
    [true, true],
    [false, false],
    ['true', true],
    ['false', false],
  ])('normalizes %j to %j', (input, expected) => {
    expect(getNotificationsQuerySchema.parse({ isRead: input })).toEqual({ isRead: expected });
  });

  it('keeps the read filter optional and rejects unrecognized filter values', () => {
    expect(getNotificationsQuerySchema.parse({})).toEqual({});
    expect(getNotificationsQuerySchema.safeParse({ isRead: 'yes' }).success).toBe(false);
  });
});
