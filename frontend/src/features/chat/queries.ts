import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { api } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'
import type { components } from '@/lib/api/schema'

type Schemas = components['schemas']
export type ChatSession = Schemas['ChatSession']
export type ChatSessionDetail = Schemas['ChatSessionDetailResponse']['data']
export type ChatMessage = Schemas['ChatMessage']
export type ChatVisibility = Schemas['ChatVisibility']

export const SESSIONS_PAGE_SIZE = 50
/** Nhịp hỏi lại khi AI đang trả lời hoặc đang xác nhận an toàn mà trang không giữ luồng SSE (tải lại trang, đứt mạng). */
export const REPLY_POLL_MS = 2000

export const chatKeys = {
  sessions: ['chat', 'sessions'] as const,
  session: (id: string) => ['chat', 'session', id] as const,
  prompts: ['chat', 'quick-prompts'] as const,
}

export const sessionsQuery = infiniteQueryOptions({
  queryKey: chatKeys.sessions,
  queryFn: async ({ pageParam }) =>
    unwrap(await api.GET('/chat/sessions', { params: { query: { page: pageParam, limit: SESSIONS_PAGE_SIZE } } })),
  initialPageParam: 1,
  getNextPageParam: ({ meta }) => (meta.page * meta.limit < meta.total ? meta.page + 1 : undefined),
})

/** Chi tiết phiên. `poll`: hỏi lại tới khi `isReplying` về `false` (tắt khi trang đang tự đọc luồng). */
export function sessionQuery(id: string, poll: boolean) {
  return queryOptions({
    queryKey: chatKeys.session(id),
    queryFn: async () => unwrap(await api.GET('/chat/sessions/{id}', { params: { path: { id } } })).data,
    refetchInterval: (query) => (poll && query.state.data?.isReplying ? REPLY_POLL_MS : false),
  })
}

export const quickPromptsQuery = queryOptions({
  queryKey: chatKeys.prompts,
  queryFn: async () => unwrap(await api.GET('/chat/quick-prompts', { params: { query: { limit: 5 } } })).data,
  staleTime: 10 * 60_000,
})

/** Tab "Đã gửi Tâm lý viên": cả phiên SOS đang xác nhận (FR-EMP-02). */
export const SENT_VISIBILITIES: ReadonlySet<ChatVisibility> = new Set([
  'SUBMITTED',
  'SOS_PENDING_CONFIRM',
  'SOS_ESCALATED',
])

export const VISIBILITY_LABEL: Record<ChatVisibility, string> = {
  PRIVATE: 'Lưu nội bộ',
  SUBMITTED: 'Đã gửi Tâm lý viên',
  SOS_PENDING_CONFIRM: 'Đang xử lý',
  SOS_ESCALATED: 'Đã chuyển Tâm lý viên',
}
