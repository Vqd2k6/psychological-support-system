import { ApiError, errorMessage } from '@/lib/api/errors'

/** Lỗi khi bài dính từ khóa Nhóm 1: không đăng, không lưu, không báo ai; chỉ mở khối hỗ trợ. */
export function isSafetyStop(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'ERR-GAME-007'
}

/** Câu lỗi hiện trong form; lỗi Nhóm 1 đã có hộp thoại riêng nên không lặp lại. */
export function formError(error: unknown): string | null {
  return error && !isSafetyStop(error) ? errorMessage(error) : null
}
