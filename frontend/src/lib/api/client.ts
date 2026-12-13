import createClient, { type Middleware } from 'openapi-fetch'

import type { paths } from './schema'

/** Cookie do backend đặt khi đăng nhập; không có HttpOnly để giao diện đọc và gửi lại trong header. */
export const CSRF_COOKIE = 'ww_csrf'
export const CSRF_HEADER = 'X-CSRF-Token'

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export function readCookie(name: string): string | null {
  for (const part of document.cookie.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decodeURIComponent(rest.join('='))
  }
  return null
}

// ---- Hết phiên ----

type Listener = () => void
let onUnauthorized: Listener = () => {}

/** Gọi khi một request đã đăng nhập nhận 401 (phiên hết hạn hoặc bị hủy ở thiết bị khác). */
export function setUnauthorizedHandler(listener: Listener): void {
  onUnauthorized = listener
}

/**
 * Các request này tự xử lý 401: đăng nhập sai, kích hoạt, đặt lại mật khẩu,
 * và `GET /me` (bộ chặn cổng dùng nó để biết đã đăng nhập hay chưa).
 */
function handlesOwnUnauthorized(url: URL): boolean {
  const path = url.pathname.replace(/^\/api\/v1/, '')
  return path.startsWith('/auth/') || path === '/me' || path.startsWith('/public/')
}

// ---- Lần gọi API cuối (để cảnh báo sắp hết phiên) ----

let lastActivity = Date.now()
const activityListeners = new Set<Listener>()

/** Mỗi request đã đăng nhập thành công đều gia hạn phiên ở server (backend/app/modules/identity/sessions.py). */
export function lastApiActivity(): number {
  return lastActivity
}

export function subscribeApiActivity(listener: Listener): () => void {
  activityListeners.add(listener)
  return () => activityListeners.delete(listener)
}

function markActivity(): void {
  lastActivity = Date.now()
  for (const listener of activityListeners) listener()
}

export const sessionMiddleware: Middleware = {
  onRequest({ request }) {
    if (WRITE_METHODS.has(request.method)) {
      const token = readCookie(CSRF_COOKIE)
      if (token) request.headers.set(CSRF_HEADER, token)
    }
    return request
  },
  onResponse({ request, response }) {
    const url = new URL(request.url)
    if (response.status === 401) {
      if (!handlesOwnUnauthorized(url)) onUnauthorized()
    } else if (response.ok && !url.pathname.startsWith('/api/v1/public/')) {
      markActivity()
    }
    return response
  },
}

export const api = createClient<paths>({
  // URL tuyệt đối để chạy được cả trong test (Request của Node không nhận đường dẫn tương đối).
  baseUrl: new URL('/api/v1', window.location.origin).toString(),
  credentials: 'same-origin',
  // Đọc fetch lúc gọi, không giữ bản lúc khởi tạo, để test thay được.
  fetch: (request) => globalThis.fetch(request),
})
api.use(sessionMiddleware)

/** Khóa cho các thao tác tạo mới (header `Idempotency-Key`). Tạo một lần mỗi lần người dùng bấm gửi. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID()
}
