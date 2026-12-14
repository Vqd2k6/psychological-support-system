import { keepPreviousData, queryOptions, useQueryClient } from '@tanstack/react-query'

import { api } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'
import type { components, operations } from '@/lib/api/schema'

type Schemas = components['schemas']
export type AdminUser = Schemas['AdminUser']
export type UserRole = Schemas['UserRole']
export type UserStatus = Schemas['UserStatus']
export type Department = Schemas['Department']
export type DepartmentGroup = Schemas['DepartmentGroup']
export type ManagerScope = Schemas['ManagerScope']
export type ManagerScopeInput = Schemas['ManagerScopeInput']
export type UserImport = Schemas['UserImport']
export type AdminSosEscalation = Schemas['AdminSosEscalation']
export type AdminErasureRequest = Schemas['AdminErasureRequest']
export type ErasureStatus = Schemas['ErasureStatus']
export type SystemConfig = Schemas['SystemConfig']
export type SosHotline = Schemas['SosHotline']
export type BannedKeyword = Schemas['BannedKeyword']
export type BannedKeywordChannel = Schemas['BannedKeywordChannel']
export type QuickPrompt = Schemas['QuickPrompt']
export type FortuneQuote = Schemas['AdminFortuneQuote']
export type AuditLog = Schemas['AuditLog']

export type UserFilters = NonNullable<operations['listUsers']['parameters']['query']>
export type AuditFilters = NonNullable<operations['listAuditLogs']['parameters']['query']>

export const PAGE_SIZE = 20
/** Giới hạn lớn nhất của API: dùng cho danh sách chọn (Tâm lý viên, phòng ban, khối). */
export const PICK_LIMIT = 100
export const SOS_POLL_MS = 30_000

/** Mọi khóa bắt đầu bằng `admin`, để thông báo khẩn làm mới cả cổng bằng một lần gọi. */
export const adminKeys = {
  all: ['admin'] as const,
  sos: (page: number) => ['admin', 'sos', page] as const,
  count: (name: string) => ['admin', 'count', name] as const,
  users: (filters: UserFilters) => ['admin', 'users', 'list', filters] as const,
  user: (id: string) => ['admin', 'users', 'one', id] as const,
  psychologists: ['admin', 'users', 'psychologists'] as const,
  departments: (filters: object) => ['admin', 'departments', filters] as const,
  groups: (filters: object) => ['admin', 'groups', filters] as const,
  erasures: (status: ErasureStatus | 'ALL', page: number) => ['admin', 'erasures', status, page] as const,
  configs: ['admin', 'configs'] as const,
  keywords: (filters: object) => ['admin', 'keywords', filters] as const,
  prompts: ['admin', 'prompts'] as const,
  fortuneQuotes: ['admin', 'fortune-quotes'] as const,
  hotlines: ['admin', 'hotlines'] as const,
  audit: (filters: AuditFilters) => ['admin', 'audit', filters] as const,
}

/** Làm mới mọi dữ liệu của cổng Quản trị sau một thao tác ghi. */
export function useRefreshAdmin() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: adminKeys.all })
}

export function sosQuery(page: number) {
  return queryOptions({
    queryKey: adminKeys.sos(page),
    queryFn: async () =>
      unwrap(await api.GET('/admin/sos-escalations', { params: { query: { page, limit: PAGE_SIZE } } })),
    refetchInterval: SOS_POLL_MS,
    placeholderData: keepPreviousData,
  })
}

export function usersQuery(filters: UserFilters) {
  return queryOptions({
    queryKey: adminKeys.users(filters),
    queryFn: async () => unwrap(await api.GET('/admin/users', { params: { query: filters } })),
    placeholderData: keepPreviousData,
  })
}

export function userQuery(id: string) {
  return queryOptions({
    queryKey: adminKeys.user(id),
    queryFn: async () => unwrap(await api.GET('/admin/users/{id}', { params: { path: { id } } })).data,
  })
}

/** Tâm lý viên đang hoạt động, để chọn người phụ trách, người nhận chuyển giao, người thực hiện xóa. */
export const psychologistsQuery = queryOptions({
  queryKey: adminKeys.psychologists,
  queryFn: async () =>
    unwrap(
      await api.GET('/admin/users', {
        params: { query: { role: 'PSYCHOLOGIST', status: 'ACTIVE', limit: PICK_LIMIT, sort: 'fullName' } },
      }),
    ).data,
})

export function departmentsQuery(filters: { page?: number; q?: string; isActive?: boolean; limit?: number } = {}) {
  return queryOptions({
    queryKey: adminKeys.departments(filters),
    queryFn: async () =>
      unwrap(await api.GET('/admin/departments', { params: { query: { limit: PAGE_SIZE, ...filters } } })),
    placeholderData: keepPreviousData,
  })
}

export function groupsQuery(filters: { page?: number; q?: string; isActive?: boolean; limit?: number } = {}) {
  return queryOptions({
    queryKey: adminKeys.groups(filters),
    queryFn: async () =>
      unwrap(await api.GET('/admin/department-groups', { params: { query: { limit: PAGE_SIZE, ...filters } } })),
    placeholderData: keepPreviousData,
  })
}

/** Phòng ban và Khối đang bật, để chọn trong form. */
export const activeDepartmentsQuery = departmentsQuery({ isActive: true, limit: PICK_LIMIT })
export const activeGroupsQuery = groupsQuery({ isActive: true, limit: PICK_LIMIT })

export function erasuresQuery(status: ErasureStatus | 'ALL', page: number) {
  return queryOptions({
    queryKey: adminKeys.erasures(status, page),
    queryFn: async () =>
      unwrap(
        await api.GET('/admin/erasure-requests', {
          params: { query: { page, limit: PAGE_SIZE, ...(status === 'ALL' ? {} : { status }) } },
        }),
      ),
    placeholderData: keepPreviousData,
  })
}

export const configsQuery = queryOptions({
  queryKey: adminKeys.configs,
  queryFn: async () => unwrap(await api.GET('/admin/system-configs', { params: { query: { limit: 100 } } })).data,
})

export function keywordsQuery(filters: { groupNumber?: number; q?: string; page: number }) {
  return queryOptions({
    queryKey: adminKeys.keywords(filters),
    queryFn: async () =>
      unwrap(await api.GET('/admin/banned-keywords', { params: { query: { limit: PAGE_SIZE, ...filters } } })),
    placeholderData: keepPreviousData,
  })
}

export const promptsQuery = queryOptions({
  queryKey: adminKeys.prompts,
  queryFn: async () =>
    unwrap(await api.GET('/admin/quick-prompts', { params: { query: { limit: 100, sort: 'sortOrder' } } })).data,
})

export const hotlinesQuery = queryOptions({
  queryKey: adminKeys.hotlines,
  queryFn: async () =>
    unwrap(await api.GET('/admin/sos-hotlines', { params: { query: { limit: 100, sort: 'sortOrder' } } })).data,
})

export function auditQuery(filters: AuditFilters) {
  return queryOptions({
    queryKey: adminKeys.audit(filters),
    queryFn: async () => unwrap(await api.GET('/admin/audit-logs', { params: { query: filters } })),
    placeholderData: keepPreviousData,
  })
}
