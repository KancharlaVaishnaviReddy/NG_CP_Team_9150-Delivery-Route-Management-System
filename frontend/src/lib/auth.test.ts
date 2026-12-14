import { describe, expect, it } from 'vitest';
import { homePathForRole, parseRoleParam } from './auth';

describe('role-based auth helpers', () => {
  it('parses known roles and defaults invalid values to dispatcher', () => {
    expect(parseRoleParam('admin')).toBe('admin');
    expect(parseRoleParam('dispatcher')).toBe('dispatcher');
    expect(parseRoleParam('driver')).toBe('driver');
    expect(parseRoleParam('unknown')).toBe('dispatcher');
    expect(parseRoleParam(null)).toBe('dispatcher');
  });

  it('maps each role to its workspace home route', () => {
    expect(homePathForRole('admin')).toBe('/dashboard');
    expect(homePathForRole('dispatcher')).toBe('/dashboard');
    expect(homePathForRole('driver')).toBe('/driver');
    expect(homePathForRole(undefined)).toBe('/dashboard');
  });
});

