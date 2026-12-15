import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiError, json, mockApi, profile, renderRoute } from '@/test/utils'

const URL = '/employee/games/secret-garden'
const GARDEN = '/games/secret-garden'
const FLOWER = '00000000-0000-4000-8000-0000000000f1'
const SEED = '00000000-0000-4000-8000-0000000000a1'

function stats(overrides: Record<string, unknown> = {}) {
  return { bloomingCount: 4, flowersLeftToday: 2, repliesLeftToday: 10, canReport: true, ...overrides }
}

function picked(overrides: Record<string, unknown> = {}) {
  return {
    id: FLOWER,
    flowerType: 'TULIP',
    content: 'Hôm nay mình đã làm xong một việc khó.',
    heartCount: 2,
    likedByMe: false,
    repliedByMe: false,
    isSeed: false,
    sampleReply: null,
    ...overrides,
  }
}

function base(extra: Record<string, (request: Request) => Response | Promise<Response>>, garden = stats()) {
  return mockApi({
    'GET /me': () => json(200, { data: profile() }),
    'POST /games/plays': () => new Response(null, { status: 204 }),
    [`GET ${GARDEN}/stats`]: () => json(200, { data: garden }),
    ...extra,
  })
}

const emptyPage = { data: [], meta: { page: 1, limit: 10, total: 0 } }

afterEach(() => vi.restoreAllMocks())

describe('Khu vườn bí mật', () => {
  it('hiện số hoa đang nở và trồng một bông hoa', async () => {
    const { calls } = base({
      [`POST ${GARDEN}/flowers`]: () =>
        json(201, {
          data: {
            id: FLOWER,
            flowerType: 'LAVENDER',
            content: 'Gửi gió',
            heartCount: 0,
            replyCount: 0,
            status: 'VISIBLE',
            createdAt: '2026-12-15T02:00:00Z',
          },
        }),
      [`GET ${GARDEN}/my-flowers`]: () => json(200, emptyPage),
    })
    const { user } = renderRoute(URL)

    expect(await screen.findByText('🌸 4 bông hoa đang nở')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Trồng bông hoa' }))
    expect(screen.getByText('Còn 2 lượt trồng hoa hôm nay')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Hải quỳ tím/ }))
    await user.type(screen.getByLabelText('Lời nhắn ẩn danh'), '  Gửi gió  ')
    await user.click(screen.getByRole('button', { name: 'Gieo xuống vườn' }))

    expect(await screen.findByRole('heading', { name: 'Hoa bạn đã trồng' })).toBeInTheDocument()
    const post = calls.find((request) => request.method === 'POST' && request.url.endsWith('/flowers'))!
    expect(await post.json()).toEqual({ flowerType: 'LAVENDER', content: 'Gửi gió' })
    expect(post.headers.get('Idempotency-Key')).toBeTruthy()
  })

  it('mở khối hỗ trợ khi lời nhắn dính Nhóm 1 và giữ chữ khi dính từ cấm khác', async () => {
    let code = 'ERR-GAME-007'
    base({
      [`POST ${GARDEN}/flowers`]: () => apiError(422, code, 'Lời nhắn có chứa từ ngữ chưa phù hợp.'),
      'GET /public/sos-hotlines': () => json(200, { data: { hotlines: [], workingHoursNotice: '' } }),
    })
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Trồng bông hoa' }))
    await user.type(screen.getByLabelText('Lời nhắn ẩn danh'), 'Một câu')
    await user.click(screen.getByRole('button', { name: 'Gieo xuống vườn' }))
    const dialog = await screen.findByRole('dialog', { name: 'Bạn không một mình' })
    expect(within(dialog).getByRole('link', { name: /Gọi 115/ })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Quay lại khu vườn' }))

    code = 'ERR-GAME-006'
    await user.click(screen.getByRole('button', { name: 'Gieo xuống vườn' }))
    expect(await screen.findByText('Lời nhắn có chứa từ ngữ chưa phù hợp.')).toBeInTheDocument()
    expect(screen.getByLabelText('Lời nhắn ẩn danh')).toHaveValue('Một câu')
  })

  it('hoa mầm không có thao tác ghi và hái bông khác thì tránh bông vừa xem', async () => {
    const { calls } = base({
      [`GET ${GARDEN}/flowers/random`]: (request) =>
        new globalThis.URL(request.url).searchParams.get('after')
          ? json(200, { data: picked() })
          : json(200, { data: picked({ id: SEED, isSeed: true, sampleReply: 'Cảm ơn bạn đã ghé vườn 🌿' }) }),
    })
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Hái bông hoa' }))
    expect(await screen.findByText(/Lời đáp mẫu: “Cảm ơn bạn đã ghé vườn 🌿”/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Thả tim/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Báo cáo' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Hái bông khác' }))
    expect(await screen.findByRole('button', { name: /Thả tim · 2/ })).toBeInTheDocument()
    const last = calls.filter((request) => request.url.includes('/flowers/random')).at(-1)!
    expect(new globalThis.URL(last.url).searchParams.get('after')).toBe(SEED)
  })

  it('thả tim, gửi lời đáp và báo cáo một bông hoa', async () => {
    const { calls } = base({
      [`GET ${GARDEN}/flowers/random`]: () => json(200, { data: picked() }),
      [`PUT ${GARDEN}/flowers/${FLOWER}/heart`]: () => json(200, { data: { heartCount: 3, likedByMe: true } }),
      [`POST ${GARDEN}/flowers/${FLOWER}/replies`]: () =>
        json(201, {
          data: {
            id: '00000000-0000-4000-8000-0000000000b1',
            flowerId: FLOWER,
            flowerExcerpt: 'Hôm nay mình đã làm xong một việc khó.',
            content: 'Giỏi quá!',
            status: 'VISIBLE',
            createdAt: '2026-12-15T02:00:00Z',
          },
        }),
      [`POST ${GARDEN}/reports`]: () =>
        json(201, { data: { targetType: 'FLOWER', targetId: FLOWER, reportedAt: '2026-12-15T02:00:00Z' } }),
    })
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Hái bông hoa' }))
    await user.click(await screen.findByRole('button', { name: /Thả tim · 2/ }))
    expect(await screen.findByRole('button', { name: /Bỏ tim · 3/ })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Viết lời đáp' }))
    await user.type(screen.getByLabelText('Lời đáp ẩn danh'), 'Giỏi quá!')
    await user.click(screen.getByRole('button', { name: 'Gửi lời đáp' }))
    expect(await screen.findByText('Bạn đã gửi lời đáp')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Báo cáo' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: 'Quấy rối' }))
    await user.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const report = calls.find((request) => request.url.endsWith('/reports'))!
    expect(await report.json()).toEqual({ targetType: 'FLOWER', targetId: FLOWER, reason: 'HARASSMENT' })
    // Báo cáo xong thì tự hái bông khác, tránh bông vừa báo cáo.
    await waitFor(() => {
      const last = calls.filter((request) => request.url.includes('/flowers/random')).at(-1)!
      expect(new globalThis.URL(last.url).searchParams.get('after')).toBe(FLOWER)
    })
  })

  it('ẩn nút báo cáo khi đang bị tạm khóa', async () => {
    base({ [`GET ${GARDEN}/flowers/random`]: () => json(200, { data: picked() }) }, stats({ canReport: false }))
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Hái bông hoa' }))
    expect(await screen.findByText('Tính năng báo cáo tạm thời không khả dụng.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Báo cáo' })).not.toBeInTheDocument()
  })

  it('hộp thư gắn nhãn lời đã bị ẩn, lịch sử cho xóa hoa', async () => {
    const reply = {
      id: '00000000-0000-4000-8000-0000000000b1',
      flowerId: FLOWER,
      flowerExcerpt: 'Một bông hoa',
      content: 'Lời mình gửi',
      status: 'AUTO_HIDDEN',
      createdAt: '2026-12-15T02:00:00Z',
    }
    const mine = {
      id: FLOWER,
      flowerType: 'DAISY',
      content: 'Hoa của mình',
      heartCount: 5,
      replyCount: 1,
      status: 'AUTO_HIDDEN',
      createdAt: '2026-12-15T02:00:00Z',
    }
    const { calls } = base({
      [`GET ${GARDEN}/my-inbox`]: (request) =>
        new globalThis.URL(request.url).searchParams.get('box') === 'SENT'
          ? json(200, { data: [reply], meta: { page: 1, limit: 10, total: 1 } })
          : json(200, emptyPage),
      [`GET ${GARDEN}/my-flowers`]: () => json(200, { data: [mine], meta: { page: 1, limit: 10, total: 1 } }),
      [`DELETE ${GARDEN}/flowers/${FLOWER}`]: () => new Response(null, { status: 204 }),
    })
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Hộp thư lời đáp' }))
    expect(await screen.findByText('Chưa có lời đáp nào cho hoa của bạn.')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Đã gửi' }))
    expect(await screen.findByText('Lời mình gửi')).toBeInTheDocument()
    expect(screen.getByText('Bài này đã bị ẩn khỏi khu vườn chung')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Lịch sử hoa đã trồng' }))
    expect(await screen.findByText('Hoa của mình')).toBeInTheDocument()
    expect(screen.getByText('5 tim')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Xóa bông hoa này' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Xóa bông hoa' }))
    await waitFor(() =>
      expect(calls.some((request) => request.method === 'DELETE' && request.url.endsWith(FLOWER))).toBe(true),
    )
  })
})
