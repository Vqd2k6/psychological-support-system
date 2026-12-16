import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { apiError, json, mockApi, profile, renderRoute } from '@/test/utils'

import { HOLD_MS, holdClock } from './useHold'

const URL = '/employee/games/mini-garden'
const KEY = `ww-user:${profile().id}:mini-garden`
const BLOW = 'Giữ để thổi bong bóng'

function api(extra: Record<string, (request: Request) => Response | Promise<Response>> = {}) {
  return mockApi({
    'GET /me': () => json(200, { data: profile() }),
    'POST /games/plays': () => new Response(null, { status: 204 }),
    ...extra,
  })
}

const saved = () => JSON.parse(localStorage.getItem(KEY) ?? 'null') as unknown

// Đồng hồ giả cho thao tác giữ: mỗi lần `hold` tua thêm đúng số ms đã giữ.
let now = 0
beforeEach(() => {
  now = 0
  vi.spyOn(holdClock, 'now').mockImplementation(() => now)
})
afterEach(() => vi.restoreAllMocks())

function hold(button: HTMLElement, ms: number) {
  fireEvent.pointerDown(button, { button: 0, pointerId: 1 })
  now += ms
  fireEvent.pointerUp(button, { pointerId: 1 })
}

/** Một lần chăm chỉ bằng bàn phím: 3 bong bóng, rắc dinh dưỡng, bật đèn, trên cùng một nút. */
async function careOnce(user: UserEvent) {
  screen.getByRole('button', { name: BLOW }).focus()
  for (let step = 0; step < 5; step++) await user.keyboard('{Enter}')
}

describe('Khu vườn nhỏ', () => {
  it('chọn một trong 10 hạt giống, hũ nhận hạt và chỉ ra bước đầu tiên', async () => {
    api()
    const { user } = renderRoute(URL)

    expect(await screen.findByText('Hũ đang chờ một hạt giống')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Về Trò chơi/ })).toHaveAttribute('href', '/employee/games')
    expect(screen.getAllByRole('button', { name: /^Gieo hạt / })).toHaveLength(10)
    await user.click(screen.getByRole('button', { name: 'Gieo hạt Rong biển xanh' }))

    expect(screen.getByText('Mầm Rong biển xanh đang chờ bạn')).toBeInTheDocument()
    expect(screen.getByText('Hạt Rong biển xanh đã nằm trong cát.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: BLOW })).toHaveFocus()
    const steps = within(screen.getByRole('list', { name: 'Các bước chăm mầm' })).getAllByRole('listitem')
    expect(steps.map((step) => step.getAttribute('aria-current'))).toEqual(['step', null, null])
    expect(saved()).toEqual({ version: 1, species: 'KELP', stage: 0, step: 'blow', bubbles: 0 })
  })

  it('giữ quá ngắn thì bong bóng vỡ, giữ đủ thì bay lên; Enter thổi một bong bóng đầy', async () => {
    api()
    const { user } = renderRoute(URL)
    await user.click(await screen.findByRole('button', { name: 'Gieo hạt Rong biển xanh' }))
    const button = screen.getByRole('button', { name: BLOW })

    hold(button, 300)
    expect(screen.getByText('Giữ lâu hơn một chút nhé')).toBeInTheDocument()
    expect(screen.getByText('Đã thổi 0/3 bong bóng')).toBeInTheDocument()

    hold(button, HOLD_MS)
    expect(screen.getByText('Bong bóng 1/3 đã bay lên.')).toBeInTheDocument()
    button.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByText('Bong bóng 2/3 đã bay lên.')).toBeInTheDocument()
    expect(screen.getByText('Đã thổi 2/3 bong bóng')).toBeInTheDocument()

    // Thả tay ở bong bóng thứ 3: nút đổi thành bước sau, cú click đi kèm cú thả không được tính.
    hold(button, HOLD_MS + 200)
    expect(screen.getByText('Đủ 3 bong bóng rồi! Giờ rắc dinh dưỡng nhé.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Rắc dinh dưỡng' }), { detail: 1 })
    expect(screen.getByRole('button', { name: 'Rắc dinh dưỡng' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Rắc dinh dưỡng' }))
    expect(screen.getByText('Vụn dinh dưỡng đang rơi xuống. Giờ bật đèn ấm nhé!')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Bật đèn ấm' }))

    expect(screen.getByText('Rong biển xanh đã nhú mầm')).toBeInTheDocument()
    expect(screen.getByText('Một chú ốc sên đã dọn tới ở cùng!')).toBeInTheDocument()
    const friends = screen.getByRole('region', { name: 'Bạn trong hũ' })
    expect(within(friends).getByText('Ốc sên nhỏ').parentElement).toHaveTextContent('Đã dọn tới')
    expect(within(friends).getByText('Cua đỏ').parentElement).toHaveTextContent('Tới khi mầm lớn')
    expect(saved()).toMatchObject({ stage: 1, step: 'blow', bubbles: 0 })
  })

  it('chăm đủ 3 lần thì hoa nở, rồi mang sang Khu vườn bí mật', async () => {
    api({
      'GET /games/secret-garden/stats': () =>
        json(200, {
          data: { bloomingCount: 0, flowersLeftToday: 3, picksLeftToday: 3, repliesLeftToday: 10, canReport: true },
        }),
      'GET /games/secret-garden/reef': () => json(200, { data: { flowers: [] } }),
    })
    const { user, router } = renderRoute(URL)
    await user.click(await screen.findByRole('button', { name: 'Gieo hạt Rong biển xanh' }))

    await careOnce(user)
    expect(screen.getByText('Rong biển xanh đã nhú mầm')).toBeInTheDocument()
    await careOnce(user)
    expect(screen.getByText('Rong biển xanh đang lớn lên')).toBeInTheDocument()
    expect(screen.getByText('Một bạn cua đỏ đã dọn tới!')).toBeInTheDocument()
    await careOnce(user)

    expect(screen.getByText('Rong biển xanh đã nở rực rỡ')).toBeInTheDocument()
    expect(screen.getByText('Cá ngựa và cá vàng đã dọn tới. Hoa đã nở!')).toBeInTheDocument()
    const handoff = screen.getByRole('button', { name: 'Trồng sang Khu vườn bí mật' })
    expect(handoff).toHaveFocus()
    await user.click(handoff)

    await waitFor(() => expect(router.state.location.pathname).toBe('/employee/games/secret-garden'))
    const tray = await screen.findByRole('region', { name: 'Trồng bông hoa' })
    expect(within(tray).getAllByRole('button')[0]).toHaveAccessibleName('Trồng Rong biển xanh')
    expect(saved()).toEqual({ version: 1, species: null, stage: 0, step: 'blow', bubbles: 0 })
  })

  it('mở lại trang thì hũ còn nguyên', async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, species: 'PEARL', stage: 2, step: 'feed', bubbles: 3 }))
    api()
    renderRoute(URL)

    expect(await screen.findByText('Sò ngọc trai đang lớn lên')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rắc dinh dưỡng' })).toBeInTheDocument()
    expect(screen.getByText('Cua đỏ').parentElement).toHaveTextContent('Đã dọn tới')
  })

  it('hũ đã lưu bị hỏng thì bắt đầu hũ trống', async () => {
    localStorage.setItem(KEY, '{hỏng')
    api()
    renderRoute(URL)
    expect(await screen.findByText('Hũ đang chờ một hạt giống')).toBeInTheDocument()
  })

  it('hoa đã nở thì gieo được mầm mới, tiêu điểm về hạt đầu tiên', async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, species: 'TULIP', stage: 3, step: 'blow', bubbles: 0 }))
    api()
    const { user } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: 'Gieo một mầm mới' }))
    expect(screen.getByText('Hũ đang chờ một hạt giống')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gieo hạt Hoa cát vàng' })).toHaveFocus()
    expect(saved()).toMatchObject({ species: null })
  })

  it('đăng xuất thì xóa hũ khỏi trình duyệt, giữ các thiết lập chung', async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, species: 'PEARL', stage: 1, step: 'blow', bubbles: 2 }))
    localStorage.setItem('ww-user:00000000-0000-4000-8000-00000000000f:mini-garden', '{}')
    localStorage.setItem('ww-sidebar', 'collapsed')
    let signedIn = true
    api({
      'GET /me': () =>
        signedIn ? json(200, { data: profile() }) : apiError(401, 'ERR-AUTH-401', 'Phiên đăng nhập đã hết hạn.'),
      'POST /auth/logout': () => {
        signedIn = false
        return new Response(null, { status: 204 })
      },
    })
    const { user, router } = renderRoute(URL)

    await user.click(await screen.findByRole('button', { name: /Tài khoản/ }))
    await user.click(await screen.findByRole('button', { name: 'Đăng xuất' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(localStorage.getItem('ww-user:00000000-0000-4000-8000-00000000000f:mini-garden')).toBeNull()
    expect(localStorage.getItem('ww-sidebar')).toBe('collapsed')
  })

  it('tự đăng xuất vì không thao tác cũng xóa hũ', async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, species: 'PEARL', stage: 1, step: 'blow', bubbles: 2 }))
    let signedIn = true
    api({
      'GET /me': () =>
        signedIn ? json(200, { data: profile() }) : apiError(401, 'ERR-AUTH-401', 'Phiên đăng nhập đã hết hạn.'),
    })
    const { router } = renderRoute(URL)
    expect(await screen.findByText('Sò ngọc trai đã nhú mầm')).toBeInTheDocument()

    // Đồng hồ nhảy qua hết thời gian chờ (1 giờ) kể từ lần gọi API cuối: phiên tự kết thúc.
    signedIn = false
    const realNow = Date.now.bind(Date)
    vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 3601_000)
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(localStorage.getItem(KEY)).toBeNull()
  })
})
