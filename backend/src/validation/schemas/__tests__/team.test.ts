import { describe, expect, it } from 'vitest';
import { getAllTeamsQuerySchema } from '../team';

describe('team visibility filters', () => {
  it('leaves omitted filters unset', () => {
    expect(getAllTeamsQuerySchema.parse({})).toEqual({});
  });

  it.each([
    [true, true],
    [false, false],
    ['true', true],
    ['false', false],
  ])('parses showHidden and showArchived values %j', (input, expected) => {
    expect(getAllTeamsQuerySchema.parse({ showHidden: input, showArchived: input })).toEqual({
      showHidden: expected,
      showArchived: expected,
    });
  });

  it.each([1, 'yes', ['false'], null])('rejects malformed filter values %j', (input) => {
    expect(getAllTeamsQuerySchema.safeParse({ showArchived: input }).success).toBe(false);
  });
});
