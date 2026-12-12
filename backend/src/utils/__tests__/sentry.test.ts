import { beforeEach, describe, expect, it, vi } from 'vitest';
import { captureBackendException } from '../sentry';

const { setTag, captureException, captureMessage } = vi.hoisted(() => ({
  setTag: vi.fn(),
  captureException: vi.fn(),
  captureMessage: vi.fn(),
}));
vi.mock('@sentry/node', () => ({
  withScope: (run: (scope: { setTag: typeof setTag }) => void) => run({ setTag }),
  captureException,
  captureMessage,
}));

describe('backend error reporting', () => {
  beforeEach(() => vi.clearAllMocks());

  it('captures an exception and attaches provided request metadata', () => {
    const error = new Error('unavailable');
    captureBackendException(error, { source: 'controller', operation: 'read', status: 503 });
    expect(captureException).toHaveBeenCalledWith(error);
    expect(setTag.mock.calls).toEqual(
      expect.arrayContaining([
        ['runtime', 'backend'],
        ['error.source', 'controller'],
        ['error.operation', 'read'],
        ['http.status_code', '503'],
      ])
    );
    expect(captureMessage).not.toHaveBeenCalled();
  });

  it.each([
    ['unavailable', 'unavailable'],
    [{ private: 'payload' }, 'Unknown backend error'],
  ])('captures a safe message for a non-Error value', (error, message) => {
    captureBackendException(error);
    expect(setTag).toHaveBeenCalledExactlyOnceWith('runtime', 'backend');
    expect(captureMessage).toHaveBeenCalledExactlyOnceWith(message, 'error');
    expect(captureException).not.toHaveBeenCalled();
  });
});
