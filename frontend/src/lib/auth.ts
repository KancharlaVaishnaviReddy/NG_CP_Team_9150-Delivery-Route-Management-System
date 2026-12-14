import { type AuthSession } from './api';

export type UserRole = 'dispatcher' | 'admin' | 'driver';

export interface RoleMeta {
  id: UserRole;
  label: string;
  shortTitle: string;
  tagline: string;
  placeholder: string;
  workspaceName: string;
  homePath: string;
  capabilities: string[];
}

export const ROLE_ORDER: UserRole[] = ['dispatcher', 'admin', 'driver'];

export const ROLE_META: Record<UserRole, RoleMeta> = {
  dispatcher: {
    id: 'dispatcher',
    label: 'Dispatcher',
    shortTitle: 'Dispatch Console',
    tagline: 'Orders, OR-Tools route planning, stop adjustments, and live fleet monitoring.',
    placeholder: 'dispatcher@example.com',
    workspaceName: 'Operations workspace',
    homePath: '/dashboard',
    capabilities: [
      'Create & import delivery orders',
      'Optimize multi-stop routes',
      'Monitor live driver locations',
    ],
  },
  admin: {
    id: 'admin',
    label: 'Admin',
    shortTitle: 'Admin Control',
    tagline: 'Full operations access plus fleet setup, analytics, and notification channels.',
    placeholder: 'admin@example.com',
    workspaceName: 'Administrator workspace',
    homePath: '/dashboard',
    capabilities: [
      'Configure depots, drivers & vehicles',
      'Manage Email, SMS & Push channels',
      'Full operations & analytics oversight',
    ],
  },
  driver: {
    id: 'driver',
    label: 'Driver',
    shortTitle: 'Driver App',
    tagline: 'Shift controls, consent-based GPS tracking, offline queue, and signed POD.',
    placeholder: 'driver@example.com',
    workspaceName: 'Driver workspace',
    homePath: '/driver',
    capabilities: [
      'Start & end shift with location consent',
      'Complete stops with signature & photo',
      'Queue updates offline & auto-sync',
    ],
  },
};

export function parseRoleParam(value: string | null | undefined): UserRole {
  if (value === 'admin' || value === 'dispatcher' || value === 'driver') {
    return value;
  }
  return 'dispatcher';
}

export function homePathForRole(role?: string | null): string {
  return role === 'driver' ? '/driver' : '/dashboard';
}

export function getStoredUser(): AuthSession['user'] | null {
  try {
    return JSON.parse(sessionStorage.getItem('routely.user') || 'null') as AuthSession['user'] | null;
  } catch {
    return null;
  }
}

