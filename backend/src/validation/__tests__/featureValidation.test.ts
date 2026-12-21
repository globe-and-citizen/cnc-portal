import { describe, expect, it } from 'vitest';
import {
  featureTeamParamsSchema,
  paginationQuerySchema,
  teamIdParamSchema,
} from '../featureValidation';

describe('feature team parameters', () => {
  it('converts team IDs in global and feature-specific routes', () => {
    expect(teamIdParamSchema.parse({ teamId: '42' })).toEqual({ teamId: 42 });
    expect(featureTeamParamsSchema.parse({ functionName: 'MY_FEATURE', teamId: '42' })).toEqual({
      functionName: 'MY_FEATURE',
      teamId: 42,
    });
  });

  it.each(['0', '-1', 'invalid'])('rejects invalid team ID %s on either route', (teamId) => {
    expect(teamIdParamSchema.safeParse({ teamId }).success).toBe(false);
    expect(featureTeamParamsSchema.safeParse({ teamId, functionName: 'MY_FEATURE' }).success).toBe(
      false
    );
  });
});

describe('feature pagination', () => {
  it('uses the first ten results by default and accepts up to 100 per page', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 10 });
    expect(paginationQuerySchema.parse({ page: '3', pageSize: '100' })).toEqual({
      page: 3,
      pageSize: 100,
    });
  });

  it.each([
    { page: '0' },
    { page: 'invalid' },
    { pageSize: '0' },
    { pageSize: 'invalid' },
    { pageSize: '101' },
  ])('rejects invalid pagination %j', (query) => {
    expect(paginationQuerySchema.safeParse(query).success).toBe(false);
  });
});
