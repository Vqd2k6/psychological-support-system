/** Thứ tự hiển thị: số nguyên 0–10000, như backend. */
export function sortOrderProblem(raw: string): string | null {
  if (!/^\d+$/.test(raw.trim())) return 'Hãy nhập một số nguyên từ 0.'
  return Number(raw) > 10000 ? 'Tối đa 10000.' : null
}

/** Chỉ giữ các trường khác với bản đang lưu, để PATCH không ghi nhật ký thay đổi giả. */
export function changedFields<T extends Record<string, unknown>>(
  next: T,
  current: Record<string, unknown>,
): Partial<T> {
  return Object.fromEntries(Object.entries(next).filter(([key, value]) => current[key] !== value)) as Partial<T>
}
