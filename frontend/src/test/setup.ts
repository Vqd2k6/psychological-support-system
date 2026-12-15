import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

import { FakeEventSource } from './utils'

// jsdom chưa có ResizeObserver; Radix (checkbox, radio) cần nó để đo kích thước.
class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= NoopResizeObserver

// jsdom chưa có EventSource; chuông thông báo mở một kết nối ở mọi trang trong cổng.
globalThis.EventSource = FakeEventSource as unknown as typeof EventSource

afterEach(() => {
  cleanup()
  FakeEventSource.instances = []
  document.cookie.split(';').forEach((part) => {
    const name = part.split('=')[0]?.trim()
    if (name) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`
  })
  localStorage.clear()
  sessionStorage.clear()
  delete document.documentElement.dataset.theme
})
