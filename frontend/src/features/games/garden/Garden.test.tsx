import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiError, json, mockApi, profile, renderRoute } from '@/test/utils'

const URL = '/employee/games/secret-garden'
const GARDEN = '/games/secret-garden'
const FLOWER = '00000000-0000-4000-8000-0000000000f1'
const MINE = '00000000-0000-4000-8000-0000000000f2'
const SEED = '00000000-0000-4000-8000-0000000000a1'
const LIMIT = 'Hôm nay bạn đã hái đủ số hoa. Hẹn gặp lại bạn vào ngày mai nhé!'

function stats(overrides: Record<string, unknown> = {}) {
  return {
    bloomingCount: 4,
    flowersLeftToday: 2,
    picksLeftToday: 3,
    repliesLeftToday: 10,
    canReport: true,
    ...overrides,
  }
}

function item(overrides: Record<string, unknown> = {}) {
  return { id: FLOWER, flowerType: 'TULIP', x: 0.1, y: 0.5, mine: false, isSeed: false, ...overrides }
}

function picked(overrides: Record<string, unknown> = {}) {
  return {
    id: FLOWER,
    flowerType: 'TULIP',
    content: 'Hôm nay mình đã làm xong một việc khó.',
    heartCount: 0,
    likedByMe: false,
    repliedByMe: false,
    isSeed: false,
    sampleReply: null,
    ...overrides,
  }
}

function planted(overrides: Record<string, unknown> = {}) {
  return {
    id: MINE,
    flowerType: 'SEA_LILY',
    content: 'Gửi gió',
    heartCount: 0,
    replyCount: 0,
    status: 'VISIBLE',
    picked: false,
    createdAt: '2026-12-15T02:00:00Z',
    ...overrides,
  }
}

const emptyPage = { data: [], meta: { page: 1, limit: 10, total: 0 } }

function base(
  extra: Record<string, (request: Request) => Response | Promise<Response>>,
  garden = stats(),
  reef = [item()],
) {
  return mockApi({
    'GET /me': () => json(200, { data: profile() }),
    'POST /games/plays': () => new Response(null, { status: 204 }),
    [`GET ${GARDEN}/stats`]: () => json(200, { data: garden }),
    [`GET ${GARDEN}/reef`]: () => json(200, { data: { flowers: reef } }),
    ...extra,
  })
}

/** Khung rạn rộng 400 px, dải 4 khu rộng 1600 px, cùng cao 300 px. */
function layout() {
  const frame = screen.getByRole('region', { name: /Rạn san hô của khu vườn/ })
  const strip = frame.firstElementChild as HTMLElement
  vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 400, 300))
  vi.spyOn(strip, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 1600, 300))
  return { frame, strip }
}

afterEach(() => vi.restoreAllMocks())

describe('Khu vườn bí mật', () => {
  it('rạn có 4 khu cuộn ngang, hoa của mình không hái được', async () => {
    base({}, stats(), [item(), item({ id: MINE, flowerType: 'PEARL', x: 0.6, y: 0.2, mine: true })])
    const { user } = renderRoute(URL)

    expect(await screen.findByText('🌸 4 bông hoa đang nở')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Hái bông San hô hồng' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Hoa của bạn: Sò ngọc trai' })).toBeInTheDocument()
    expect(screen.getByText('Khu 1/4 · Rạn san hô')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Khu trước' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Khu tiếp theo' }))
    expect(screen.getByText('Khu 2/4 · Rừng rong biển')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tới khu Hang đá ngầm' }))
    expect(screen.getByText('Khu 4/4 · Hang đá ngầm')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Khu tiếp theo' })).toBeDisabled()
  })

  it('kéo một loài từ khay thả vào rạn rồi gieo đúng chỗ đó', async () => {
    const reef = [item()]
    const { calls } = base(
      {
        [`POST ${GARDEN}/flowers`]: () => {
          reef.push(item({ id: MINE, flowerType: 'SEA_LILY', x: 0.125, y: 0.625, mine: true }))
          return json(201, { data: planted() })
        },
      },
      stats(),
      reef,
    )
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Trồng bông hoa' }))
    expect(screen.getByText('Còn 2 lượt trồng hoa hôm nay')).toBeInTheDocument()
    layout()
    const tray = screen.getByRole('button', { name: 'Trồng Huệ biển' })
    fireEvent.pointerDown(tray, { button: 0, clientX: 300, clientY: 500 })
    fireEvent.pointerMove(tray, { clientX: 300, clientY: 400 })
    fireEvent.pointerMove(tray, { clientX: 300, clientY: 260 })
    fireEvent.pointerUp(tray, { clientX: 300, clientY: 260 })

    const dialog = await screen.findByRole('dialog', { name: 'Lời nhắn cho bông Huệ biển' })
    await user.type(within(dialog).getByLabelText('Lời nhắn ẩn danh'), '  Gửi gió  ')
    await user.click(within(dialog).getByRole('button', { name: 'Gieo xuống vườn' }))

    expect(await screen.findByRole('img', { name: 'Hoa của bạn: Huệ biển' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const post = calls.find((request) => request.method === 'POST' && request.url.endsWith('/flowers'))!
    // x theo cả dải 1600 px: (300 - 100) / 1600; y theo lớp cát 50%–82% chiều cao: (0.7 - 0.5) / 0.32.
    expect(await post.json()).toEqual({ flowerType: 'SEA_LILY', content: 'Gửi gió', x: 0.125, y: 0.625 })
    expect(post.headers.get('Idempotency-Key')).toBeTruthy()
  })

  it('thả ra ngoài rạn thì không trồng; bấm thì trồng ở chỗ trống, hủy thì bỏ', async () => {
    const { calls } = base({})
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Trồng bông hoa' }))
    layout()
    const tray = screen.getByRole('button', { name: 'Trồng Rong biển xanh' })
    fireEvent.pointerDown(tray, { button: 0, clientX: 300, clientY: 500 })
    fireEvent.pointerMove(tray, { clientX: 300, clientY: 450 })
    fireEvent.pointerUp(tray, { clientX: 300, clientY: 450 })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(tray)
    const dialog = await screen.findByRole('dialog', { name: 'Lời nhắn cho bông Rong biển xanh' })
    await user.click(within(dialog).getByRole('button', { name: 'Hủy' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls.some((request) => request.method === 'POST' && request.url.endsWith('/flowers'))).toBe(false)
  })

  it('mở khối hỗ trợ khi lời nhắn dính Nhóm 1 và giữ chữ khi dính từ cấm khác', async () => {
    let code = 'ERR-GAME-007'
    const { calls } = base({
      [`POST ${GARDEN}/flowers`]: () => apiError(422, code, 'Lời nhắn có chứa từ ngữ chưa phù hợp.'),
      'GET /public/sos-hotlines': () => json(200, { data: { hotlines: [], workingHoursNotice: '' } }),
    })
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Trồng bông hoa' }))
    await user.click(screen.getByRole('button', { name: 'Trồng Hoa cát vàng' }))
    await user.type(screen.getByLabelText('Lời nhắn ẩn danh'), 'Một câu')
    await user.click(screen.getByRole('button', { name: 'Gieo xuống vườn' }))
    const safety = await screen.findByRole('dialog', { name: 'Bạn không một mình' })
    expect(within(safety).getByRole('link', { name: /Gọi 115/ })).toBeInTheDocument()
    await user.click(within(safety).getByRole('button', { name: 'Quay lại khu vườn' }))

    code = 'ERR-GAME-006'
    await user.click(screen.getByRole('button', { name: 'Gieo xuống vườn' }))
    expect(await screen.findByText('Lời nhắn có chứa từ ngữ chưa phù hợp.')).toBeInTheDocument()
    expect(screen.getByLabelText('Lời nhắn ẩn danh')).toHaveValue('Một câu')
    // Bấm trồng khi rạn có một bông ở (0.1, 0.5): chỗ trống nhất của khu 1 là góc trên bên phải.
    const post = calls.find((request) => request.method === 'POST' && request.url.endsWith('/flowers'))!
    expect(await post.json()).toMatchObject({ flowerType: 'DAISY', x: 0.205, y: 0.15 })
  })

  it('hái một bông: hỏi lại, đọc lời nhắn, bông rời rạn và vào giỏ', async () => {
    const { calls } = base({
      [`POST ${GARDEN}/flowers/${FLOWER}/pick`]: () => json(200, { data: picked() }),
      [`GET ${GARDEN}/my-picks`]: () =>
        json(200, {
          data: [{ ...picked(), isSeed: undefined, sampleReply: undefined, pickedAt: '2026-12-15T02:00:00Z' }],
          meta: { page: 1, limit: 10, total: 1 },
        }),
    })
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Hái bông hoa' }))
    expect(await screen.findByText(/Hôm nay bạn còn 3 lượt hái/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hái bông San hô hồng' }))
    const confirm = await screen.findByRole('dialog', { name: 'Hái bông San hô hồng?' })
    expect(within(confirm).getByText(/chỉ bạn đọc được lời nhắn/)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Hái bông này' }))

    const card = await screen.findByRole('dialog', { name: 'Bông hoa vừa hái' })
    expect(within(card).getByText('Hôm nay mình đã làm xong một việc khó.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hái bông San hô hồng' })).not.toBeInTheDocument()
    const pick = calls.find((request) => request.url.endsWith(`/flowers/${FLOWER}/pick`))!
    expect(pick.method).toBe('POST')
    await user.click(within(card).getByRole('button', { name: 'Cất vào giỏ' }))

    await user.click(screen.getByRole('button', { name: 'Giỏ hoa đã hái' }))
    expect(await screen.findByRole('heading', { name: 'Giỏ hoa đã hái' })).toBeInTheDocument()
    expect(await screen.findByText('Hôm nay mình đã làm xong một việc khó.')).toBeInTheDocument()
  })

  it('thả tim, gửi lời đáp và báo cáo bông vừa hái', async () => {
    const { calls } = base({
      [`POST ${GARDEN}/flowers/${FLOWER}/pick`]: () => json(200, { data: picked() }),
      [`PUT ${GARDEN}/flowers/${FLOWER}/heart`]: () => json(200, { data: { heartCount: 1, likedByMe: true } }),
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

    await user.click(await screen.findByRole('button', { name: 'Hái bông San hô hồng' }))
    await user.click(await screen.findByRole('button', { name: 'Hái bông này' }))
    const card = await screen.findByRole('dialog', { name: 'Bông hoa vừa hái' })
    await user.click(within(card).getByRole('button', { name: /Thả tim · 0/ }))
    expect(await within(card).findByRole('button', { name: /Bỏ tim · 1/ })).toHaveAttribute('aria-pressed', 'true')

    await user.click(within(card).getByRole('button', { name: 'Viết lời đáp' }))
    await user.type(within(card).getByLabelText('Lời đáp ẩn danh'), 'Giỏi quá!')
    await user.click(within(card).getByRole('button', { name: 'Gửi lời đáp' }))
    expect(await within(card).findByText('Bạn đã gửi lời đáp')).toBeInTheDocument()

    await user.click(within(card).getByRole('button', { name: 'Báo cáo' }))
    const report = await screen.findByRole('dialog', { name: 'Báo cáo bông hoa này' })
    await user.click(within(report).getByRole('radio', { name: 'Quấy rối' }))
    await user.click(within(report).getByRole('button', { name: 'Gửi báo cáo' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    const sent = calls.find((request) => request.url.endsWith('/reports'))!
    expect(await sent.json()).toEqual({ targetType: 'FLOWER', targetId: FLOWER, reason: 'HARASSMENT' })
  })

  it('hết lượt hái: bông không hái được, chỉ còn nút Đóng', async () => {
    const { calls } = base({}, stats({ picksLeftToday: 0 }))
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Hái bông hoa' }))
    expect(await screen.findByText(LIMIT)).toBeInTheDocument()
    const flower = screen.getByRole('button', { name: 'Hái bông San hô hồng' })
    expect(flower).toHaveAttribute('aria-disabled', 'true')
    await user.click(flower)
    const dialog = await screen.findByRole('dialog', { name: 'Hái bông San hô hồng?' })
    expect(within(dialog).getByText(LIMIT)).toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Hái bông này' })).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }))
    expect(calls.some((request) => request.url.endsWith('/pick'))).toBe(false)
  })

  it('đồng nghiệp hái trước thì báo nhẹ và bông rời rạn', async () => {
    const error = vi.spyOn(toast, 'error')
    base({ [`POST ${GARDEN}/flowers/${FLOWER}/pick`]: () => apiError(404, 'ERR-COMMON-404', 'Không tìm thấy.') })
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Hái bông San hô hồng' }))
    await user.click(await screen.findByRole('button', { name: 'Hái bông này' }))

    await waitFor(() => expect(error).toHaveBeenCalledWith('Bông hoa này vừa được người khác hái.'))
    expect(screen.queryByRole('dialog', { name: 'Bông hoa vừa hái' })).not.toBeInTheDocument()
  })

  it('hoa mầm đọc không tốn lượt, không thả tim hay báo cáo được, và vào giỏ', async () => {
    base(
      {
        [`POST ${GARDEN}/flowers/${SEED}/pick`]: () =>
          json(200, {
            data: picked({ id: SEED, flowerType: 'DAISY', isSeed: true, sampleReply: 'Cảm ơn bạn đã ghé vườn 🌿' }),
          }),
        [`GET ${GARDEN}/my-picks`]: () => json(200, emptyPage),
      },
      stats({ bloomingCount: 0 }),
      [item({ id: SEED, flowerType: 'DAISY', isSeed: true })],
    )
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Hái bông Hoa cát vàng (hoa mầm)' }))
    expect(await screen.findByText(/Đọc hoa mầm không tốn lượt hái/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hái bông này' }))
    const card = await screen.findByRole('dialog', { name: 'Bông hoa vừa hái' })
    expect(within(card).getByText(/Lời đáp mẫu: “Cảm ơn bạn đã ghé vườn 🌿”/)).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: /Thả tim/ })).not.toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Báo cáo' })).not.toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Cất vào giỏ' }))
    expect(await screen.findByText(/Rạn đang chờ những bông hoa mới/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Giỏ hoa đã hái' }))
    const seeds = await screen.findByRole('list', { name: 'Hoa mầm đã đọc' })
    expect(within(seeds).getAllByRole('listitem')).toHaveLength(1)
    expect(within(seeds).getByText('Hôm nay mình đã làm xong một việc khó.')).toBeInTheDocument()
    expect(screen.queryByText(/Bạn chưa hái bông hoa nào/)).not.toBeInTheDocument()

    // Mở lại trang: hoa mầm vẫn nằm trong giỏ.
    cleanup()
    const again = renderRoute(URL)
    await again.user.click(await screen.findByRole('button', { name: 'Giỏ hoa đã hái' }))
    expect(await screen.findByRole('list', { name: 'Hoa mầm đã đọc' })).toBeInTheDocument()
  })

  it('ẩn nút báo cáo khi đang bị tạm khóa', async () => {
    base(
      { [`POST ${GARDEN}/flowers/${FLOWER}/pick`]: () => json(200, { data: picked() }) },
      stats({ canReport: false }),
    )
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Hái bông San hô hồng' }))
    await user.click(await screen.findByRole('button', { name: 'Hái bông này' }))
    const card = await screen.findByRole('dialog', { name: 'Bông hoa vừa hái' })
    expect(within(card).getByText('Tính năng báo cáo tạm thời không khả dụng.')).toBeInTheDocument()
    expect(within(card).queryByRole('button', { name: 'Báo cáo' })).not.toBeInTheDocument()
  })

  it('hộp thư gắn nhãn lời đã bị ẩn, lịch sử cho biết đã có người hái và cho xóa hoa', async () => {
    const reply = {
      id: '00000000-0000-4000-8000-0000000000b1',
      flowerId: FLOWER,
      flowerExcerpt: 'Một bông hoa',
      content: 'Lời mình gửi',
      status: 'AUTO_HIDDEN',
      createdAt: '2026-12-15T02:00:00Z',
    }
    const hidden = planted({ id: FLOWER, flowerType: 'DAISY', content: 'Hoa của mình', heartCount: 5, replyCount: 1 })
    const mine = [
      { ...hidden, status: 'AUTO_HIDDEN', picked: true },
      planted({ content: 'Đã có người hái', picked: true }),
    ]
    const { calls } = base({
      [`GET ${GARDEN}/my-inbox`]: (request) =>
        new globalThis.URL(request.url).searchParams.get('box') === 'SENT'
          ? json(200, { data: [reply], meta: { page: 1, limit: 10, total: 1 } })
          : json(200, emptyPage),
      [`GET ${GARDEN}/my-flowers`]: () => json(200, { data: mine, meta: { page: 1, limit: 10, total: 2 } }),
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
    expect(screen.getByText('Đã có đồng nghiệp hái')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Xóa bông hoa này' })[0]!)
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Xóa bông hoa' }))
    await waitFor(() =>
      expect(calls.some((request) => request.method === 'DELETE' && request.url.endsWith(FLOWER))).toBe(true),
    )
  })

  it('loài mang sang từ Khu vườn nhỏ đứng đầu khay, khay mở sẵn', async () => {
    base({})
    const { router } = renderRoute('/employee/games')
    await act(() => router.navigate(URL, { state: { plant: 'KELP' } }))

    const tray = await screen.findByRole('region', { name: 'Trồng bông hoa' })
    const first = within(tray).getAllByRole('button')[0]!
    expect(first).toHaveAccessibleName('Trồng Rong biển xanh')
    expect(within(first).getByText('Từ Khu vườn nhỏ')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Trồng bông hoa' })).toHaveAttribute('aria-pressed', 'true')
  })
})
