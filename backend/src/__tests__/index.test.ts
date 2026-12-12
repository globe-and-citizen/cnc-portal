import { afterEach, describe, expect, it, vi } from 'vitest';
import server from '../config/serverConfig';
import { disconnectPrisma } from '../utils';

vi.mock('../config/serverConfig', () => ({ default: { listen: vi.fn() } }));
vi.mock('../utils', () => ({ disconnectPrisma: vi.fn() }));

describe('server lifecycle', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    { event: 'SIGINT', args: [], fails: false },
    { event: 'SIGTERM', args: [], fails: true },
    { event: 'uncaughtException', args: [new Error('unit error')], fails: false },
    { event: 'unhandledRejection', args: ['reason', Promise.resolve()], fails: false },
  ])('disconnects on $event before exiting', async ({ event, args, fails }) => {
    vi.resetModules();
    vi.clearAllMocks();
    const hooks = vi.spyOn(process, 'on').mockReturnValue(process);
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit intercepted');
    });
    if (fails) vi.mocked(disconnectPrisma).mockRejectedValueOnce(new Error('disconnect failed'));
    await import('../index');
    expect(server.listen).toHaveBeenCalledOnce();
    const listener = hooks.mock.calls.find(([name]) => name === event)?.[1];
    expect(listener).toBeDefined();
    await expect(listener!(...args)).rejects.toThrow('exit intercepted');
    expect(disconnectPrisma).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledWith(0);
    expect(disconnectPrisma).toHaveBeenCalledBefore(exit);
  });
});
