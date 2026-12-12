import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../types/roles';
import {
  requireRole,
  requireAnyRole,
  requireAllRoles,
  requireAdmin,
  requireSuperAdmin,
} from '../roleMiddleware';

const { ROLE_USER, ROLE_ADMIN, ROLE_SUPER_ADMIN } = UserRole;

describe('role middleware', () => {
  const guards = [
    { name: 'single role', guard: requireRole(ROLE_ADMIN), minimum: ROLE_ADMIN },
    {
      name: 'one of the requested roles',
      guard: requireAnyRole([ROLE_ADMIN, ROLE_SUPER_ADMIN]),
      minimum: ROLE_ADMIN,
    },
    {
      name: 'all requested roles',
      guard: requireAllRoles([ROLE_USER, ROLE_ADMIN]),
      minimum: ROLE_ADMIN,
    },
    { name: 'admin', guard: requireAdmin, minimum: ROLE_ADMIN },
    { name: 'super admin', guard: requireSuperAdmin, minimum: ROLE_SUPER_ADMIN },
  ];
  it.each(guards)('denies missing roles for $name', ({ guard }) => {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const next = vi.fn();
    guard({} as Request, { status } as unknown as Response, next);
    expect(status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith({ message: expect.stringContaining('Forbidden') });
    expect(next).not.toHaveBeenCalled();
  });

  it.each(guards)('passes through an eligible $name', ({ guard, minimum }) => {
    const next = vi.fn();
    guard({ user: { roles: [minimum] } } as Request, {} as Response, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it.each([
    [ROLE_USER, false],
    [ROLE_SUPER_ADMIN, true],
  ] as const)('checks admin access for %s', (role, allowed) => {
    const next = vi.fn();
    const status = vi.fn(() => ({ json: vi.fn() }));
    requireAdmin({ user: { roles: [role] } } as Request, { status } as unknown as Response, next);
    expect(next).toHaveBeenCalledTimes(allowed ? 1 : 0);
    expect(status).toHaveBeenCalledTimes(allowed ? 0 : 1);
  });
});
