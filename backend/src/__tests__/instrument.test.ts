import { afterEach, describe, expect, it, vi } from 'vitest';
import { init } from '@sentry/node';

vi.mock('@sentry/node', () => ({ init: vi.fn() }));

describe('telemetry initialization', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['stage', 'production', 'stage'],
    [undefined, 'test', 'test'],
    [undefined, undefined, 'development'],
  ])('selects the configured environment in priority order', async (configured, node, expected) => {
    vi.resetModules();
    vi.stubEnv('SENTRY_ENVIRONMENT', configured);
    vi.stubEnv('NODE_ENV', node);
    vi.stubEnv('SENTRY_DSN', 'test-dsn');
    await import('../instrument');
    expect(init).toHaveBeenLastCalledWith({
      environment: expected,
      dsn: 'test-dsn',
      tracesSampleRate: 0.1,
    });
  });
});
