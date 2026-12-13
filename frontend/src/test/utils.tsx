import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { vi } from 'vitest'

import type { UserProfile } from '@/lib/roles'
import { createQueryClient } from '@/lib/query'
import { createRoutes } from '@/router'

type Handler = (request: Request) => Response | Promise<Response>

export function json(status: number, body?: unknown, headers: Record<string, string> = {}): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

export function apiError(status: number, code: string, message: string, headers: Record<string, string> = {}) {
  return json(status, { error: { code, message, details: [] } }, headers)
}

function sseText(events: [string, unknown][]): string {
  return events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join('')
}

/** Luồng SSE trọn vẹn, cắt thành từng mẩu 7 byte để thử cả chỗ sự kiện bị cắt giữa chừng. */
export function sse(events: [string, unknown][]): Response {
  const bytes = new TextEncoder().encode(sseText(events))
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let start = 0; start < bytes.length; start += 7) controller.enqueue(bytes.slice(start, start + 7))
      controller.close()
    },
  })
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
}

/** Luồng SSE do test đẩy từng sự kiện, để kiểm giao diện giữa hai sự kiện (ví dụ khối SOS trước khi AI xác nhận). */
export function controlledSse() {
  const encoder = new TextEncoder()
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c
    },
  })
  return {
    response: new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
    push: (event: string, data: unknown) => controller.enqueue(encoder.encode(sseText([[event, data]]))),
    close: () => controller.close(),
  }
}

/**
 * Thay `fetch` bằng bảng trả lời theo "METHOD /đường-dẫn" (bỏ tiền tố /api/v1).
 * Request không có trong bảng làm test hỏng ngay, để không gọi nhầm ra ngoài.
 */
export function mockApi(routes: Record<string, Handler>) {
  const calls: Request[] = []
  const fetch = vi.fn<(input: RequestInfo | URL) => Promise<Response>>(async (input) => {
    const request = input instanceof Request ? input : new Request(input)
    calls.push(request.clone())
    const key = `${request.method} ${new URL(request.url).pathname.replace(/^\/api\/v1/, '')}`
    const handler = routes[key]
    if (!handler) throw new Error(`Chưa giả lập ${key}`)
    return handler(request)
  })
  vi.stubGlobal('fetch', fetch)
  return { calls, fetch }
}

/**
 * `EventSource` giả (jsdom không có). Mọi test dùng bản này qua `src/test/setup.ts`;
 * test thông báo lấy kết nối đang mở bằng `FakeEventSource.latest()` rồi đẩy sự kiện.
 */
export class FakeEventSource extends EventTarget {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 2
  static instances: FakeEventSource[] = []

  readonly url: string
  readonly withCredentials = false
  readyState = FakeEventSource.CONNECTING

  constructor(url: string | URL) {
    super()
    this.url = String(url)
    FakeEventSource.instances.push(this)
  }

  static latest(): FakeEventSource {
    const open = FakeEventSource.instances.filter((source) => source.readyState !== FakeEventSource.CLOSED)
    const last = open.at(-1)
    if (!last) throw new Error('Không có kết nối EventSource nào đang mở')
    return last
  }

  open() {
    this.readyState = FakeEventSource.OPEN
    this.dispatchEvent(new Event('open'))
  }

  emit(event: string, data: unknown) {
    this.dispatchEvent(new MessageEvent(event, { data: JSON.stringify(data) }))
  }

  /** Máy chủ đóng hẳn luồng (ví dụ hết phiên): trình duyệt báo `error` với `readyState = CLOSED`. */
  fail() {
    this.readyState = FakeEventSource.CLOSED
    this.dispatchEvent(new Event('error'))
  }

  close() {
    this.readyState = FakeEventSource.CLOSED
  }
}

export function profile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'an@congty.vn',
    fullName: 'Nguyễn An',
    role: 'EMPLOYEE',
    idleTimeoutSeconds: 3600,
    phoneNumber: null,
    personalEmail: null,
    department: null,
    primaryPsychologist: { id: '00000000-0000-4000-8000-000000000002', fullName: 'Trần Bình' },
    backupPsychologist: null,
    ...overrides,
  }
}

export const signedOut = () => apiError(401, 'ERR-COMMON-401', 'Phiên đăng nhập đã hết hạn.')

/** Dựng cả ứng dụng (route, loader, layout) ở một đường dẫn, không cần trình duyệt thật. */
export function renderRoute(path: string, queryClient: QueryClient = createQueryClient()) {
  const router = createMemoryRouter(createRoutes(queryClient), { initialEntries: [path] })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { router, user, queryClient }
}
