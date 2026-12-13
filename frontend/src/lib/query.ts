import { QueryClient } from '@tanstack/react-query'

import { ApiError } from './api/errors'

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Lỗi 4xx là trả lời chắc chắn của API, thử lại không đổi được kết quả.
        retry: (failures, error) => !(error instanceof ApiError && error.status < 500) && failures < 2,
      },
      // Thao tác ghi không tự thử lại: người dùng bấm lại với cùng Idempotency-Key nếu cần.
      mutations: { retry: 0 },
    },
  })
}
