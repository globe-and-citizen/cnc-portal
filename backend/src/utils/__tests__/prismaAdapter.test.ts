import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPrismaAdapter } from '../prismaAdapter';
import { PrismaPg } from '@prisma/adapter-pg';

vi.mock('@prisma/adapter-pg', () => ({ PrismaPg: vi.fn(class {}) }));

describe('database adapter configuration', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('rejects missing configuration', () => {
    vi.stubEnv('DATABASE_URL', undefined);
    expect(createPrismaAdapter).toThrow('DATABASE_URL is required');
  });

  it.each([
    ['postgresql://db.invalid/app', undefined],
    ['postgresql://db.invalid/app?schema=test', 'test'],
  ])('passes the configured schema to the adapter', (connectionString, schema) => {
    vi.stubEnv('DATABASE_URL', connectionString);
    createPrismaAdapter();
    expect(PrismaPg).toHaveBeenCalledWith({ connectionString }, { schema });
  });
});
