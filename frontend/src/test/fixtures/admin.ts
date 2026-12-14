import type { AdminUser, Department, DepartmentGroup } from '@/features/admin/queries'
import { json, profile } from '@/test/utils'

export const NOW = '2026-12-14T02:00:00Z'
export const DEPT = '00000000-0000-4000-8000-0000000000d1'
export const GROUP = '00000000-0000-4000-8000-0000000000e1'
export const PSY_A = '00000000-0000-4000-8000-0000000000a1'
export const PSY_B = '00000000-0000-4000-8000-0000000000a2'
export const PSY_C = '00000000-0000-4000-8000-0000000000a3'
export const EMP = '00000000-0000-4000-8000-0000000000b1'

export const admin = () => json(200, { data: profile({ role: 'ADMIN', fullName: 'Lê Quản Trị' }) })

export function page<T>(data: T[], total = data.length) {
  return json(200, { data, meta: { page: 1, limit: 20, total } })
}

export function department(overrides: Partial<Department> = {}): Department {
  return {
    id: DEPT,
    code: 'THU',
    name: 'Phòng Thử',
    group: null,
    isActive: true,
    activeUserCount: 3,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

export function group(overrides: Partial<DepartmentGroup> = {}): DepartmentGroup {
  return {
    id: GROUP,
    code: 'VH',
    name: 'Khối Vận hành',
    isActive: true,
    departmentCount: 1,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

export function user(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: EMP,
    email: 'minh@congty.vn',
    fullName: 'Lê Minh',
    role: 'EMPLOYEE',
    status: 'ACTIVE',
    phoneNumber: null,
    personalEmail: null,
    department: { id: DEPT, code: 'THU', name: 'Phòng Thử' },
    primaryPsychologist: { id: PSY_A, fullName: 'Trần Chính' },
    backupPsychologist: { id: PSY_B, fullName: 'Ngô Dự Phòng' },
    managerScopes: [],
    isAbsent: false,
    lockedUntil: null,
    inviteExpiresAt: null,
    deactivatedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

export const psychologists = [
  user({
    id: PSY_A,
    fullName: 'Trần Chính',
    email: 'chinh@congty.vn',
    role: 'PSYCHOLOGIST',
    department: null,
    primaryPsychologist: null,
    backupPsychologist: null,
  }),
  user({
    id: PSY_B,
    fullName: 'Ngô Dự Phòng',
    email: 'duphong@congty.vn',
    role: 'PSYCHOLOGIST',
    department: null,
    primaryPsychologist: null,
    backupPsychologist: null,
  }),
  user({
    id: PSY_C,
    fullName: 'Vũ Thay Thế',
    email: 'thaythe@congty.vn',
    role: 'PSYCHOLOGIST',
    department: null,
    primaryPsychologist: null,
    backupPsychologist: null,
  }),
]
