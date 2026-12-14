import { useRef } from 'react'

import { newIdempotencyKey } from '@/lib/api/client'
import { ApiError, errorMessage } from '@/lib/api/errors'

/**
 * `Idempotency-Key` gắn với nội dung gửi: bấm gửi lại cùng nội dung (thử lại sau lỗi mạng) dùng lại khóa cũ,
 * đổi nội dung thì sinh khóa mới. Gọi `reset()` khi gửi thành công.
 */
export function useKeyFor() {
  const last = useRef<{ body: string; key: string } | null>(null)
  return {
    keyFor(body: unknown): string {
      const text = JSON.stringify(body)
      if (last.current?.body !== text) last.current = { body: text, key: newIdempotencyKey() }
      return last.current.key
    },
    reset() {
      last.current = null
    },
  }
}

/** Bỏ một khóa khỏi bảng lỗi theo ô (khi người dùng sửa ô đó). */
export function without(record: Record<string, string>, key: string): Record<string, string> {
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key))
}

/** Câu lỗi của cả form, trừ khi lỗi đã gắn được vào một ô. */
export function formLevelError(error: unknown, fields: string[]): string | null {
  if (!error) return null
  if (error instanceof ApiError && fields.some((field) => field in error.fieldErrors())) return null
  return errorMessage(error)
}
