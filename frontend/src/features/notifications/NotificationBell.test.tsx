import { act, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { describe, expect, it, vi } from 'vitest'

import { setUnauthorizedHandler } from '@/lib/api/client'
import { FakeEventSource, json, mockApi, profile, renderRoute, signedOut } from '@/test/utils'

import type { Notification } from './queries'

const NOW = '2026-12-14T02:00:00Z'

function notification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: '00000000-0000-4000-8000-0000000000n1',
    neutralTitle: 'Có bài tự đánh giá mới trong hồ sơ của bạn',
    priority: 'NORMAL',
    targetRoute: '/employee/progress',
    isRead: false,
    createdAt: NOW,
    ...overrides,
  }
}

function list(items: Notification[], unreadCount: number) {
  return json(200, { data: { items, unreadCount }, meta: { page: 1, limit: 20, total: items.length } })
}

const bell = (name: RegExp = /^Thông báo/) => screen.findByRole('button', { name })

describe('Chuông thông báo', () => {
  it('lấy số chưa đọc từ luồng SSE và chèn thông báo mới vào danh sách', async () => {
    mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'GET /notifications': () => list([notification()], 1),
    })
    const { user } = renderRoute('/employee')
    await bell()
    const stream = FakeEventSource.latest()
    expect(stream.url).toBe('/api/v1/notifications/stream')

    act(() => stream.emit('unread_count', { unreadCount: 1 }))
    await user.click(await bell(/1 chưa đọc/))
    expect(await screen.findByText('Có bài tự đánh giá mới trong hồ sơ của bạn')).toBeInTheDocument()

    act(() =>
      stream.emit('notification', {
        notification: notification({ id: '00000000-0000-4000-8000-0000000000n2', neutralTitle: 'Bạn có lời nhắn mới' }),
        unreadCount: 2,
      }),
    )
    // TanStack Query báo thay đổi cho giao diện ở lượt sau, nên phải chờ.
    await waitFor(() =>
      expect(within(screen.getByRole('dialog')).getAllByRole('listitem')[0]).toHaveTextContent('Bạn có lời nhắn mới'),
    )
    expect(await bell(/2 chưa đọc/)).toBeInTheDocument()
  })

  it('bấm một thông báo thì đánh dấu đã đọc rồi mở đúng trang', async () => {
    const { calls } = mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'GET /notifications': () => list([notification()], 1),
      'PATCH /notifications/00000000-0000-4000-8000-0000000000n1': () =>
        json(200, { data: notification({ isRead: true }) }),
    })
    const { user, router } = renderRoute('/employee')
    await user.click(await bell())
    await user.click(await screen.findByRole('button', { name: /Có bài tự đánh giá mới/ }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/employee/progress'))
    const patch = calls.find((call) => call.method === 'PATCH')
    expect(await patch?.json()).toEqual({ isRead: true })
  })

  it('đánh dấu đã đọc hết bằng một lần gọi', async () => {
    const { calls } = mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'GET /notifications': () => list([notification()], 1),
      'PATCH /notifications/batch': () => json(200, { data: { updatedCount: 1 } }),
    })
    const { user } = renderRoute('/employee')
    await user.click(await bell())
    await user.click(await screen.findByRole('button', { name: 'Đánh dấu đã đọc hết' }))

    await waitFor(() => expect(calls.some((call) => call.url.endsWith('/notifications/batch'))).toBe(true))
    expect(await bell(/^Thông báo$/)).toBeInTheDocument()
  })

  it('thông báo ca SOS hiện toast giữ tới khi đóng, có nút mở ca', async () => {
    const error = vi.spyOn(toast, 'error')
    mockApi({ 'GET /me': () => json(200, { data: profile({ role: 'PSYCHOLOGIST' }) }) })
    renderRoute('/psychologist/erasure-requests')
    await bell()

    act(() =>
      FakeEventSource.latest().emit('notification', {
        notification: notification({
          priority: 'HIGH_SOS',
          neutralTitle: 'Có ca khẩn cần bạn xử lý ngay',
          targetRoute: '/psychologist/sos-escalations/00000000-0000-4000-8000-0000000000e1',
        }),
        unreadCount: 1,
      }),
    )
    expect(error).toHaveBeenCalledWith(
      'Có ca khẩn cần bạn xử lý ngay',
      expect.objectContaining({
        duration: Infinity,
        classNames: expect.objectContaining({ toast: expect.stringContaining('border-sos') }),
        action: expect.objectContaining({ label: 'Mở ngay' }),
      }),
    )

    // Bấm "Mở ngay": bỏ focus khỏi toast trước khi chuyển trang để Sonner không kéo focus về chuông.
    const action = error.mock.calls[0]?.[1]?.action
    if (!action || typeof action !== 'object' || !('onClick' in action)) throw new Error('toast thiếu nút')
    const bellButton = screen.getByRole('button', { name: /Thông báo/ })
    bellButton.focus()
    act(() => action.onClick({} as never))
    expect(bellButton).not.toHaveFocus()
  })

  it('luồng bị đóng vì hết phiên thì báo hết phiên, không nối lại', async () => {
    const expired = vi.fn<() => void>()
    setUnauthorizedHandler(expired)
    mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'GET /notifications': () => signedOut(),
    })
    renderRoute('/employee')
    await bell()
    act(() => FakeEventSource.latest().fail())

    await waitFor(() => expect(expired).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(FakeEventSource.instances).toHaveLength(1)
    setUnauthorizedHandler(() => {})
  })

  it('luồng bị đóng mà phiên còn thì nối lại và tải lại danh sách', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'GET /notifications': () => list([], 0),
    })
    renderRoute('/employee')
    await bell()
    act(() => FakeEventSource.latest().fail())
    await act(() => vi.advanceTimersByTimeAsync(2_100))

    expect(FakeEventSource.instances).toHaveLength(2)
    expect(FakeEventSource.latest().readyState).toBe(FakeEventSource.CONNECTING)
    vi.useRealTimers()
  })
})
