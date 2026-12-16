import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setReduceMotion } from '@/lib/motion'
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
afterEach(() => {
  setReduceMotion(false)
  vi.restoreAllMocks()
})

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
  it('chọn một trong 10 hạt giống, hiện 1 thanh tiến độ gộp và bảng kể chuyện', async () => {
    api()
    const { user } = renderRoute(URL)

    expect(await screen.findByText('Hũ đang chờ một hạt giống')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Về Trò chơi/ })).toHaveAttribute('href', '/employee/games')
    expect(screen.getAllByRole('button', { name: /^Gieo hạt / })).toHaveLength(10)
    await user.click(screen.getByRole('button', { name: 'Gieo hạt Rong biển xanh' }))

    expect(screen.getByText('Mầm Rong biển xanh đang chờ bạn')).toBeInTheDocument()
    expect(screen.getByText('Hạt Rong biển xanh đã nằm trong cát.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: BLOW })).toHaveFocus()

    // Gộp 3 đoạn thành 1 thanh <progress> và thay checklist cũ bằng lời kể sắp tới bạn Ốc sên ghé thăm.
    const progress = screen.getByRole('progressbar')
    expect(progress).toHaveAttribute('value', '0')
    expect(screen.getByText('Lần chăm 1/3 · 0%')).toBeInTheDocument()
    expect(screen.getByText(/Sắp tới bạn Ốc sên nhỏ sẽ ghé thăm/)).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Các bước chăm mầm' })).not.toBeInTheDocument()
    expect(saved()).toEqual({ version: 1, species: 'KELP', stage: 0, step: 'blow', bubbles: 0 })
  })

  it('thổi đủ nổi 3 bọt khí khác cỡ, hộp đồ ăn kéo thả rắc, đèn nhắc rồi tự tắt và tiến độ tăng dần', async () => {
    api()
    const { user } = renderRoute(URL)
    await user.click(await screen.findByRole('button', { name: 'Gieo hạt Rong biển xanh' }))
    const button = screen.getByRole('button', { name: BLOW })

    hold(button, 300)
    expect(screen.getByText('Giữ lâu hơn một chút nhé')).toBeInTheDocument()
    expect(screen.getByText('Đã thổi 0/3 bong bóng')).toBeInTheDocument()

    hold(button, HOLD_MS)
    expect(screen.getByText('3 bọt khí đợt 1/3 đã bay lên.')).toBeInTheDocument()
    const bubbles = screen.getAllByTestId('floated-bubble')
    expect(bubbles).toHaveLength(3)
    expect(bubbles.map((el) => el.className)).toEqual([
      expect.stringContaining('w-[7.5%]'),
      expect.stringContaining('w-[11.5%]'),
      expect.stringContaining('w-[15.5%]'),
    ])
    expect(screen.getByText('Lần chăm 1/3 · 7%')).toBeInTheDocument()

    button.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByText('3 bọt khí đợt 2/3 đã bay lên.')).toBeInTheDocument()
    expect(screen.getByText('Đã thổi 2/3 bong bóng')).toBeInTheDocument()

    // Thả tay ở lượt thổi thứ 3: hộp đồ ăn xuất hiện Tada! cùng lời nhắc cho ăn.
    hold(button, HOLD_MS + 200)
    expect(screen.getByText('Đủ 3 lượt bong bóng rồi! Hộp đồ ăn đã xuất hiện bên hũ đó.')).toBeInTheDocument()
    const foodBox = screen.getByRole('button', { name: 'Hộp đồ ăn dinh dưỡng: chạm hoặc kéo vào hũ để rắc' })
    expect(screen.getByText('Cho mầm ăn nhé! Kéo hoặc chạm')).toBeInTheDocument()

    // Kéo thả hộp đồ ăn vào vùng đích của hũ thủy tinh để rắc dinh dưỡng.
    vi.spyOn(screen.getByTestId('jar-drop-zone'), 'getBoundingClientRect').mockReturnValue({
      left: 50,
      top: 50,
      right: 300,
      bottom: 350,
      width: 250,
      height: 300,
      x: 50,
      y: 50,
      toJSON: () => ({}),
    })
    fireEvent.pointerDown(foodBox, { button: 0, pointerId: 1, clientX: 20, clientY: 20 })
    fireEvent.pointerMove(foodBox, { pointerId: 1, clientX: 160, clientY: 160 })
    expect(screen.getByText('Thả để rắc vào hũ!')).toBeInTheDocument()
    fireEvent.pointerUp(foodBox, { pointerId: 1, clientX: 160, clientY: 160 })

    expect(screen.getByText('Vụn dinh dưỡng đang rơi xuống. Giờ bật đèn ấm nhé!')).toBeInTheDocument()
    expect(screen.getAllByTestId('fed-flake').length).toBeGreaterThan(0)
    expect(screen.getByText('Lần chăm 1/3 · 27%')).toBeInTheDocument()

    // Bóng đèn hiện lời nhắc sau một nhịp chờ, bấm đèn trực tiếp để sưởi ấm rồi đèn tự tắt.
    expect(await screen.findByText('Hãy bật đèn cho cây mau lớn nhé', {}, { timeout: 2000 })).toBeInTheDocument()
    const valueBeforeLight = Number(screen.getByRole('progressbar').getAttribute('value'))
    await user.click(screen.getByRole('button', { name: 'Bật đèn trên hũ cho cây mau lớn' }))

    expect(screen.getByTestId('jar-warm-glow')).toHaveAttribute('data-lit', 'true')
    await waitFor(() =>
      expect(Number(screen.getByRole('progressbar').getAttribute('value'))).toBeGreaterThan(valueBeforeLight),
    )
    await waitFor(() => expect(screen.getByText('Rong biển xanh đã nhú mầm')).toBeInTheDocument(), { timeout: 3500 })

    expect(screen.getByTestId('jar-warm-glow')).toHaveAttribute('data-lit', 'false')
    expect(screen.getByText('Một chú ốc sên đã dọn tới ở cùng!')).toBeInTheDocument()
    expect(screen.getByText(/sắp tới bạn Cua đỏ tinh nghịch sẽ ghé thăm/i)).toBeInTheDocument()
    expect(screen.getByText('Lần chăm 2/3 · 33%')).toBeInTheDocument()
    const friends = screen.getByRole('list', { name: 'Bạn đồng hành trong hũ' })
    expect(within(friends).getByText('Ốc sên nhỏ').parentElement).toHaveTextContent('Đã dọn tới')
    expect(within(friends).getByText('Cua đỏ').parentElement).toHaveTextContent('Sắp ghé thăm')
    expect(saved()).toMatchObject({ stage: 1, step: 'blow', bubbles: 0 })
  })

  it('click trực tiếp vào hộp đồ ăn cũng tự rắc dinh dưỡng', async () => {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, species: 'PEARL', stage: 0, step: 'feed', bubbles: 3 }))
    api()
    const { user } = renderRoute(URL)

    const foodBox = await screen.findByRole('button', { name: 'Hộp đồ ăn dinh dưỡng: chạm hoặc kéo vào hũ để rắc' })
    await user.click(foodBox)
    expect(screen.getByText('Vụn dinh dưỡng đang rơi xuống. Giờ bật đèn ấm nhé!')).toBeInTheDocument()
    expect(saved()).toMatchObject({ step: 'light' })
  })

  it('chăm đủ 3 lần thì hoa nở, rồi mang sang Khu vườn bí mật', async () => {
    setReduceMotion(true)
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
    expect(screen.getByText('Đã nở rực rỡ · 100%')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '100')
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
