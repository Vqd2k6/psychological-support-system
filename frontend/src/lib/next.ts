import { belongsTo, type Role } from './roles'

const PROBE_ORIGIN = 'http://workwell.invalid'

/**
 * Kiểm tham số `?next=` sau khi đăng nhập, chống chuyển hướng ra trang ngoài (open redirect).
 * Chỉ nhận đường dẫn nội bộ thuộc cổng của chính vai trò đó; còn lại trả `null`.
 */
export function safeNext(raw: string | null, role: Role): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return null
  let url: URL
  try {
    // Trình duyệt bỏ tab, xuống dòng và coi "\" như "/", nên phân tích bằng URL rồi so origin.
    url = new URL(raw, PROBE_ORIGIN)
  } catch {
    return null
  }
  if (url.origin !== PROBE_ORIGIN || !belongsTo(url.pathname, role)) return null
  return `${url.pathname}${url.search}${url.hash}`
}

export function loginPath(next?: string): string {
  return next ? `/login?next=${encodeURIComponent(next)}` : '/login'
}
