import { keepPreviousData, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'

export const CERTIFICATE_PAGE_SIZE = 10

export const certificateKeys = { all: ['certificates'] as const }

export function certificatesQuery(page: number) {
  return queryOptions({
    queryKey: [...certificateKeys.all, page],
    queryFn: async () =>
      unwrap(await api.GET('/relax/certificates', { params: { query: { page, limit: CERTIFICATE_PAGE_SIZE } } })),
    placeholderData: keepPreviousData,
  })
}
