/** Kiểm SĐT ở giao diện (backend chỉ giới hạn 30 ký tự): số Việt Nam hoặc quốc tế, 8–15 chữ số. */
export function phoneProblem(value: string): string | null {
  const text = value.trim()
  if (!text) return null
  if (!/^\+?[0-9 .()-]+$/.test(text)) return 'Chỉ dùng chữ số, khoảng trắng và các dấu + - . ( ).'
  const digits = text.replace(/\D/g, '').length
  if (digits < 8 || digits > 15) return 'Số điện thoại cần từ 8 đến 15 chữ số.'
  return null
}

export function emailProblem(value: string): string | null {
  const text = value.trim()
  if (!text) return null
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? null : 'Email chưa đúng định dạng.'
}
