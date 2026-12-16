import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { json, mockApi, profile, renderRoute } from '@/test/utils'

import type { ChatSession, ChatSessionDetail } from './queries'

const A = '00000000-0000-4000-8000-0000000000a1'
const NOW = '2026-12-14T02:00:00Z'

const session: ChatSession = {
  id: A,
  title: 'Chuyện deadline',
  visibility: 'PRIVATE',
  messageCount: 1,
  submittedAt: null,
  createdAt: NOW,
  updatedAt: NOW,
}

const detail: ChatSessionDetail = {
  ...session,
  isReplying: false,
  maxTurns: 50,
  messages: [{ id: 'm1', sender: 'EMPLOYEE', content: 'Dạo này mình hơi mệt', triggeredSos: false, createdAt: NOW }],
}

function routes(sessions: ChatSession[]): Parameters<typeof mockApi>[0] {
  return {
    'GET /me': () => json(200, { data: profile() }),
    'GET /chat/sessions': () => json(200, { data: sessions, meta: { page: 1, limit: 50, total: sessions.length } }),
    [`GET /chat/sessions/${A}`]: () => json(200, { data: detail }),
    [`DELETE /chat/sessions/${A}`]: () => new Response(null, { status: 204 }),
  }
}

describe('Chat AI đang ẩn (D52)', () => {
  it('link chat cũ mở mục Trò chuyện, không tạo phiên mới', async () => {
    const { calls } = mockApi(routes([]))
    const { router } = renderRoute('/employee/chat')
    await waitFor(() => expect(router.state.location.pathname).toBe('/employee/assessment'))
    expect(calls.some((call) => call.method === 'POST')).toBe(false)
  })

  it('link tới một phiên cũ mở trang chỉ đọc, không có ô nhập tin', async () => {
    mockApi(routes([session]))
    const { router } = renderRoute(`/employee/chat/${A}`)
    expect(await screen.findByText('Dạo này mình hơi mệt')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`/employee/chat-history/${A}`)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gửi' })).not.toBeInTheDocument()
  })

  it('xóa phiên đang mở thì về danh sách phiên cũ', async () => {
    const { calls } = mockApi(routes([session]))
    const { user, router } = renderRoute(`/employee/chat-history/${A}`)
    await user.click(await screen.findByRole('button', { name: 'Tùy chọn cuộc trò chuyện' }))
    await user.click(await screen.findByRole('button', { name: 'Xóa vĩnh viễn' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tiếp tục' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa vĩnh viễn' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/employee/chat-history'))
    expect(calls.some((call) => call.method === 'DELETE')).toBe(true)
  })

  it('Thông tin cá nhân chỉ có lối vào khi còn phiên cũ', async () => {
    mockApi(routes([session]))
    renderRoute('/employee/settings')
    expect(await screen.findByRole('link', { name: 'Xem phiên chat cũ' })).toHaveAttribute(
      'href',
      '/employee/chat-history',
    )
  })

  it('người chưa từng chat không thấy lối vào phiên cũ', async () => {
    const { calls } = mockApi(routes([]))
    renderRoute('/employee/settings')
    await screen.findByRole('heading', { name: 'Thông tin cá nhân' })
    await waitFor(() => expect(calls.some((call) => call.url.includes('/chat/sessions'))).toBe(true))
    expect(screen.queryByText('Phiên chat với trợ lý AI trước đây')).not.toBeInTheDocument()
  })
})
