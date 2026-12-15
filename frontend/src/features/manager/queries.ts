import { keepPreviousData, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'
import type { components } from '@/lib/api/schema'

type Schemas = components['schemas']
export type ScopeOptions = Schemas['ManagerScopeOptions']
export type Overview = Schemas['DashboardOverview']
export type Cell = Schemas['DashboardCell']
export type MaskedCount = Schemas['MaskedCount']
export type SensitiveMaskedCount = Schemas['SensitiveMaskedCount']
export type PeriodType = Schemas['DashboardPeriodType']
export type ScopeType = Schemas['DashboardScopeType']

export type Filters = {
  scopeType: ScopeType
  scopeId: string | null
  periodType: PeriodType
  from: string
  to: string
}

export const managerKeys = {
  scopes: ['manager', 'scopes'] as const,
  overview: (filters: Filters | null) => ['manager', 'overview', filters] as const,
}

export const scopesQuery = queryOptions({
  queryKey: managerKeys.scopes,
  queryFn: async () => unwrap(await api.GET('/manager/scopes')).data,
  staleTime: 5 * 60_000,
})

/** `filters` là `null` khi chưa biết phạm vi được gán: chưa gọi API. */
export function overviewQuery(filters: Filters | null) {
  return queryOptions({
    queryKey: managerKeys.overview(filters),
    queryFn: async () => {
      if (!filters) throw new Error('Chưa có bộ lọc')
      const { scopeId, ...rest } = filters
      return unwrap(
        await api.GET('/manager/dashboard/overview', {
          params: { query: { ...rest, ...(scopeId ? { scopeId } : {}) } },
        }),
      ).data
    },
    enabled: filters !== null,
    placeholderData: keepPreviousData,
  })
}
