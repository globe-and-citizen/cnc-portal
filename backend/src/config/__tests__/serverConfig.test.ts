import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getMissingConfig } from '../../services/storageService';
import type { Express } from 'express';

vi.mock('../../utils/prismaClient', () => ({ prisma: {} }));
vi.mock('../../instrument', () => ({}));
vi.mock('@sentry/node', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sentry/node')>()),
  setupExpressErrorHandler: vi.fn(),
}));
vi.mock('../../services/storageService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/storageService')>()),
  getMissingConfig: vi.fn(),
}));

describe('server configuration', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('FRONTEND_URL', 'https://client.invalid, https://preview-*.example.invalid');
    vi.stubEnv('SECRET_KEY', 'unit-test-secret');
    vi.stubEnv('CHAIN_ID', '1');
    vi.stubEnv('TRUST_PROXY', 'false');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('accepts configured origins and allows requests without an Origin header', async () => {
    const { default: server } = await import('../serverConfig');
    const app = server.getApp();
    expect(app.get('trust proxy')).toBe(false);
    for (const origin of ['https://client.invalid', 'https://preview-a.example.invalid']) {
      const response = await request(app).get('/api/health/').set('Origin', origin);
      expect(response.status).toBe(200);
      expect(response.headers['access-control-allow-origin']).toBe(origin);
    }
    const localRequest = await request(app).get('/api/health/');
    expect(localRequest.status).toBe(200);
    const unknownOrigin = await request(app)
      .get('/api/health/')
      .set('Origin', 'https://other.invalid');
    expect(unknownOrigin.status).toBe(500);
    expect(unknownOrigin.headers['access-control-allow-origin']).toBeUndefined();
  });

  it.each([
    ['development', 'true', 200],
    ['production', 'false', 404],
  ] as const)(
    'configures proxy and development routes in %s',
    async (environment, trust, status) => {
      vi.stubEnv('NODE_ENV', environment);
      vi.stubEnv('TRUST_PROXY', trust);
      vi.stubEnv('FRONTEND_URL', '');
      const { default: server } = await import('../serverConfig');
      expect(server.getApp().get('trust proxy')).toBe(true);
      expect((await request(server.getApp()).get('/api/dev/health')).status).toBe(status);
    }
  );

  it.each(['NODE_ENV', 'FRONTEND_URL', 'SECRET_KEY', 'DATABASE_URL', 'CHAIN_ID'])(
    'requires %s before serving requests',
    async (key) => {
      vi.stubEnv(key, undefined);
      await expect(import('../serverConfig')).rejects.toThrow(key);
    }
  );

  it.each([[], ['STORAGE_CONFIG']])(
    'checks storage readiness when listening',
    async (...missing) => {
      vi.stubEnv('PORT', '4321');
      const { default: server } = await import('../serverConfig');
      vi.mocked(getMissingConfig).mockReturnValue(missing);
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      const listen = vi
        .spyOn(server.getApp(), 'listen')
        .mockImplementation(((_port: number, ready: () => void) => ready()) as Express['listen']);
      server.listen();

      expect(listen).toHaveBeenCalledWith(4321, expect.any(Function));
      expect(getMissingConfig).toHaveBeenCalled();
      if (missing.length > 0) {
        expect(errors).toHaveBeenCalledWith(
          expect.stringContaining('Storage is not configured'),
          missing
        );
      } else {
        expect(errors).not.toHaveBeenCalled();
      }
    }
  );
});
