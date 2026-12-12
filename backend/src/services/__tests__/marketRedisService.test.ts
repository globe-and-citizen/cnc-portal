import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from 'redis';

vi.mock('redis', () => ({ createClient: vi.fn() }));

function mockClient() {
  const client = { isReady: false, connect: vi.fn(), on: vi.fn() };
  vi.mocked(createClient).mockReturnValue(client as unknown as ReturnType<typeof createClient>);
  return client;
}

describe('getMarketRedis', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.mocked(createClient).mockReset();
    vi.stubEnv('REDIS_URL', 'redis://cache.invalid');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('reports missing configuration before opening a connection', async () => {
    vi.stubEnv('REDIS_URL', undefined);
    const { getMarketRedis } = await import('../marketRedisService');

    await expect(getMarketRedis()).rejects.toThrow('Market cache is not configured');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('shares the pending connection and reuses the ready client', async () => {
    const client = mockClient();
    const connection = Promise.withResolvers<void>();
    client.connect.mockReturnValue(connection.promise);
    const { getMarketRedis } = await import('../marketRedisService');

    const first = getMarketRedis();
    const second = getMarketRedis();
    expect(createClient).toHaveBeenCalledTimes(1);
    client.isReady = true;
    connection.resolve();
    await expect(first).resolves.toBe(client);
    await expect(second).resolves.toBe(client);
    await expect(getMarketRedis()).resolves.toBe(client);
    expect(client.connect).toHaveBeenCalledTimes(1);
  });

  it('opens a new connection after a rejected attempt', async () => {
    const first = mockClient();
    first.connect.mockRejectedValue(new Error('offline'));
    const { getMarketRedis } = await import('../marketRedisService');
    await expect(getMarketRedis()).rejects.toThrow('offline');

    const second = mockClient();
    second.connect.mockResolvedValue(undefined);
    await expect(getMarketRedis()).resolves.toBe(second);
    expect(createClient).toHaveBeenCalledTimes(2);
  });

  it('reports connection errors without logging their contents', async () => {
    const client = mockClient();
    client.connect.mockResolvedValue(undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { getMarketRedis } = await import('../marketRedisService');
    await getMarketRedis();
    const [eventName, listener] = client.on.mock.calls[0];
    expect(eventName).toBe('error');

    listener(new Error('private connection details'));
    expect(warn).toHaveBeenCalledExactlyOnceWith('Market cache connection unavailable');
  });
});
