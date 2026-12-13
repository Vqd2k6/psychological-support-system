import type { components } from './api/schema'

export type Role = components['schemas']['UserRole']
export type UserProfile = components['schemas']['UserProfile']

/** Thứ tự hiển thị ở màn hình đăng nhập (SCR-PUB-01). */
export const ROLES: readonly Role[] = ['EMPLOYEE', 'PSYCHOLOGIST', 'MANAGER', 'ADMIN']

export const ROLE_LABEL: Record<Role, string> = {
  EMPLOYEE: 'Nhân viên',
  PSYCHOLOGIST: 'Tâm lý viên',
  MANAGER: 'Quản lý',
  ADMIN: 'Quản trị',
}

/** Mỗi tài khoản chỉ vào được khu vực của vai trò mình (D33). */
export const ROLE_PREFIX: Record<Role, string> = {
  EMPLOYEE: '/employee',
  PSYCHOLOGIST: '/psychologist',
  MANAGER: '/manager',
  ADMIN: '/admin',
}

export const ROLE_HOME: Record<Role, string> = {
  EMPLOYEE: '/employee',
  PSYCHOLOGIST: '/psychologist',
  MANAGER: '/manager/dashboard',
  ADMIN: '/admin',
}

export function belongsTo(pathname: string, role: Role): boolean {
  const prefix = ROLE_PREFIX[role]
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

/** Đường dẫn nằm trong một cổng nào đó (cần đăng nhập). */
export function isPortalPath(pathname: string): boolean {
  return ROLES.some((role) => belongsTo(pathname, role))
}
