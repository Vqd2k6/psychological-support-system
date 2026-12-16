import { keepPreviousData, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'

export const PAGE_SIZE = 10

export type Box = 'RECEIVED' | 'SENT'

export const gardenKeys = {
  all: ['garden'] as const,
  stats: ['garden', 'stats'] as const,
  reef: ['garden', 'reef'] as const,
  mine: ['garden', 'mine'] as const,
  picks: ['garden', 'picks'] as const,
  inbox: ['garden', 'inbox'] as const,
}

/** Số hoa đang nở và lượt còn lại; gọi lại mỗi 30 giây khi trang đang hiện (docs/05). */
export const statsQuery = queryOptions({
  queryKey: gardenKeys.stats,
  queryFn: async () => unwrap(await api.GET('/games/secret-garden/stats')).data,
  refetchInterval: 30_000,
})

/** Hoa trên rạn, chưa kèm lời nhắn; gọi lại mỗi 30 giây để bông người khác vừa hái biến mất. */
export const reefQuery = queryOptions({
  queryKey: gardenKeys.reef,
  queryFn: async () => unwrap(await api.GET('/games/secret-garden/reef')).data.flowers,
  refetchInterval: 30_000,
})

export function myPicksQuery(page: number) {
  return queryOptions({
    queryKey: [...gardenKeys.picks, page],
    queryFn: async () =>
      unwrap(await api.GET('/games/secret-garden/my-picks', { params: { query: { page, limit: PAGE_SIZE } } })),
    placeholderData: keepPreviousData,
  })
}

export function myFlowersQuery(page: number) {
  return queryOptions({
    queryKey: [...gardenKeys.mine, page],
    queryFn: async () =>
      unwrap(await api.GET('/games/secret-garden/my-flowers', { params: { query: { page, limit: PAGE_SIZE } } })),
    placeholderData: keepPreviousData,
  })
}

export function inboxQuery(box: Box, page: number) {
  return queryOptions({
    queryKey: [...gardenKeys.inbox, box, page],
    queryFn: async () =>
      unwrap(await api.GET('/games/secret-garden/my-inbox', { params: { query: { box, page, limit: PAGE_SIZE } } })),
    placeholderData: keepPreviousData,
  })
}
