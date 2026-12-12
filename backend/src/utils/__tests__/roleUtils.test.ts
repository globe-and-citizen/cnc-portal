import { describe, expect, it } from 'vitest';
import { UserRole } from '../../types/roles';
import { hasAllRoles, hasAnyRole, hasRole, isAdmin, isSuperAdmin } from '../roleUtils';

const { ROLE_ADMIN, ROLE_SUPER_ADMIN, ROLE_USER } = UserRole;

describe('role inheritance', () => {
  it('uses the hierarchy when matching combinations of permissions', () => {
    expect(hasAllRoles([ROLE_ADMIN], [ROLE_USER, ROLE_ADMIN])).toBe(true);
    expect(hasAllRoles([ROLE_ADMIN], [ROLE_USER, ROLE_SUPER_ADMIN])).toBe(false);
    expect(hasAnyRole([ROLE_ADMIN], [ROLE_SUPER_ADMIN, ROLE_USER])).toBe(true);
    expect(hasAnyRole([ROLE_USER], [ROLE_ADMIN, ROLE_SUPER_ADMIN])).toBe(false);
  });

  it('ignores unknown stored roles while still checking known roles', () => {
    expect(hasRole(['legacy' as UserRole], ROLE_USER)).toBe(false);
    expect(hasRole(['legacy' as UserRole, ROLE_ADMIN], ROLE_USER)).toBe(true);
  });

  it.each([
    [ROLE_USER, false, false],
    [ROLE_ADMIN, true, false],
    [ROLE_SUPER_ADMIN, true, true],
  ] as const)('derives admin and super admin permissions for %s', (role, admin, superAdmin) => {
    expect(isAdmin([role])).toBe(admin);
    expect(isSuperAdmin([role])).toBe(superAdmin);
  });
});
