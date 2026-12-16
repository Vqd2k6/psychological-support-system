import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import * as download from '@/lib/download'
import { vnToday } from '@/lib/format'
import * as images from '@/lib/image'
import { json, mockApi, profile, renderRoute } from '@/test/utils'

import type { Certificate } from './activities'

const me = () => json(200, { data: profile() })
const breathCert: Certificate = {
  id: '00000000-0000-4000-8000-0000000000d1',
  activityType: 'BREATH',
  completedDate: '2026-12-15',
  createdAt: '2026-12-15T02:00:00Z',
}
const waterCert: Certificate = {
  id: '00000000-0000-4000-8000-0000000000d2',
  activityType: 'WATER',
  completedDate: '2026-12-15',
  createdAt: '2026-12-15T02:05:00Z',
}
const moveCert: Certificate = {
  id: '00000000-0000-4000-8000-0000000000d3',
  activityType: 'MOVE',
  completedDate: '2026-12-15',
  createdAt: '2026-12-15T02:10:00Z',
}
const legacyCert: Certificate = {
  id: '00000000-0000-4000-8000-0000000000d4',
  activityType: 'SENSES',
  completedDate: '2026-12-10',
  createdAt: '2026-12-10T02:00:00Z',
}
const list = (items: Certificate[]) => () =>
  json(200, { data: items, meta: { page: 1, limit: 10, total: items.length } })

/** jsdom không vẽ canvas và không có URL.createObjectURL: giả lập đủ để chứng chỉ "vẽ" được. */
function mockCanvas() {
  const fillText = vi.fn<(text: string, x: number, y: number, maxWidth?: number) => void>()
  const context = new Proxy(
    { measureText: () => ({ width: 100 }), fillText },
    { get: (target, key) => (key in target ? target[key as keyof typeof target] : () => {}), set: () => true },
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['png'])))
  URL.createObjectURL = vi.fn<(object: Blob | MediaSource) => string>(() => 'blob:chung-chi')
  URL.revokeObjectURL = vi.fn<(url: string) => void>()
  return {
    fillText,
    save: vi.spyOn(download, 'saveBlob').mockImplementation(() => {}),
    frame: vi.spyOn(images, 'loadImage').mockResolvedValue({} as never),
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Thư giãn và trò chơi', () => {
  it('hiện 3 hoạt động mới, tiến độ hôm nay và ẩn 2 bài cũ', async () => {
    const today = vnToday()
    mockApi({
      'GET /me': me,
      'GET /relax/certificates': list([
        { ...waterCert, completedDate: today },
        { ...breathCert, completedDate: today },
        // Chứng chỉ cũ và chứng chỉ ngày trước không cộng vào tiến độ hôm nay.
        { ...legacyCert, completedDate: today },
        { ...moveCert, completedDate: '2026-12-01' },
      ]),
    })
    renderRoute('/employee/relax')

    const waterCard = await screen.findByRole('link', { name: /Uống nước/ })
    const breathCard = screen.getByRole('link', { name: /Hít thở/ })
    const moveCard = screen.getByRole('link', { name: /Vận động nhẹ/ })

    expect(waterCard).toHaveAttribute('href', '/employee/relax/water')
    expect(breathCard).toHaveAttribute('href', '/employee/relax/breath')
    expect(moveCard).toHaveAttribute('href', '/employee/relax/move')
    expect(screen.queryByRole('link', { name: /Để ý xung quanh/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Viết tự do/ })).not.toBeInTheDocument()

    // Mỗi thẻ có nhãn nhịp hoạt động riêng và minh họa trang trí không bị đọc thành text rác.
    expect(within(waterCard).getByText('3 ngụm tương tác')).toBeInTheDocument()
    expect(within(breathCard).getByText('4 nhịp × 4 giây')).toBeInTheDocument()
    expect(within(moveCard).getByText('3 hiệp × 20 giây')).toBeInTheDocument()
    for (const card of [waterCard, breathCard, moveCard]) {
      expect(card.querySelector('svg.relax-stage-art')).toHaveAttribute('aria-hidden', 'true')
    }

    expect(await screen.findByText('Hôm nay bạn đã hoàn thành 2 / 3 hoạt động')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Hôm nay bạn đã hoàn thành 2 / 3 hoạt động' })).toHaveAttribute(
      'value',
      '2',
    )
    expect(within(waterCard).getByText('Đã xong hôm nay')).toBeInTheDocument()
    expect(within(waterCard).getByText('Làm lại')).toBeInTheDocument()
    expect(within(breathCard).getByText('Đã xong hôm nay')).toBeInTheDocument()
    expect(within(breathCard).getByText('Làm lại')).toBeInTheDocument()
    expect(within(moveCard).queryByText('Đã xong hôm nay')).not.toBeInTheDocument()
    expect(within(moveCard).getByText('Bắt đầu')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: /Chứng chỉ của mình/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Mở Trò chơi' })).toHaveAttribute('href', '/employee/games')
  })

  it('truy cập thẳng link 2 bài tạm ẩn sẽ báo không tìm thấy', async () => {
    mockApi({ 'GET /me': me })
    const { router } = renderRoute('/employee/relax/senses')
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy trang' })).toBeInTheDocument()

    await act(() => router.navigate('/employee/relax/writing'))
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy trang' })).toBeInTheDocument()
  })

  it('trang Trò chơi mở được mọi trò chơi', async () => {
    mockApi({ 'GET /me': me })
    renderRoute('/employee/games')

    expect(await screen.findByRole('link', { name: /Khu vườn bí mật/ })).toHaveAttribute(
      'href',
      '/employee/games/secret-garden',
    )
    expect(screen.getByRole('link', { name: /Dear Little Me/ })).toHaveAttribute(
      'href',
      '/employee/games/dear-little-me',
    )
    expect(screen.queryByText('Sắp có')).not.toBeInTheDocument()
  })

  it('bài Uống nước: uống đủ 3 ngụm sẽ tự cấp chứng chỉ và mở hộp thoại chúc mừng', async () => {
    mockCanvas()
    const { calls } = mockApi({
      'GET /me': me,
      'POST /relax/certificates': () => json(201, { data: waterCert }),
      'GET /relax/certificates': list([waterCert]),
    })
    const { router } = renderRoute('/employee/relax/water')

    expect(await screen.findByRole('heading', { name: 'Uống nước' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('0 / 3 ngụm')

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    fireEvent.click(screen.getByRole('button', { name: 'Uống ngụm 1' }))
    expect(screen.getByRole('status')).toHaveTextContent('1 / 3 ngụm')
    fireEvent.click(screen.getByRole('button', { name: 'Uống ngụm 2' }))
    expect(screen.getByRole('status')).toHaveTextContent('2 / 3 ngụm')
    fireEvent.click(screen.getByRole('button', { name: 'Uống ngụm 3' }))
    expect(screen.getByRole('status')).toHaveTextContent('Đã nạp đủ nước tươi mát!')
    expect(screen.queryByRole('button', { name: /Uống ngụm/ })).not.toBeInTheDocument()

    await act(async () => {
      vi.advanceTimersByTime(1900)
    })
    vi.useRealTimers()

    const dialog = await screen.findByRole('dialog', { name: 'Chúc mừng! Bạn đã hoàn thành bài Uống nước' })
    expect(router.state.location.pathname).toBe('/employee/certificates')
    expect(
      await within(dialog).findByRole('img', {
        name: 'Chứng chỉ Seahorses: hoàn thành bài Uống nước, ngày 15/12/2026.',
      }),
    ).toHaveAttribute('src', 'blob:chung-chi')

    const sent = calls.find((call) => call.method === 'POST')
    expect(sent?.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await sent?.json()).toEqual({ activityType: 'WATER' })
  })

  it('bài Hít thở: tự chạy 4 nhịp × 4 giây trong 48 giây rồi tự cấp chứng chỉ và mở chúc mừng', async () => {
    const { fillText } = mockCanvas()
    const { calls } = mockApi({
      'GET /me': me,
      'POST /relax/certificates': () => json(201, { data: breathCert }),
      'GET /relax/certificates': list([breathCert]),
    })
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    const { router } = renderRoute('/employee/relax/breath')

    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.getByRole('heading', { name: 'Hít thở' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Hít vào')
    expect(screen.getByText('1 giây • Còn 48 giây')).toBeInTheDocument()

    act(() => vi.advanceTimersByTime(4_000))
    expect(screen.getByRole('status')).toHaveTextContent('Giữ hơi')
    act(() => vi.advanceTimersByTime(4_000))
    expect(screen.getByRole('status')).toHaveTextContent('Thở ra')
    act(() => vi.advanceTimersByTime(4_000))
    expect(screen.getByRole('status')).toHaveTextContent('Thả lỏng')
    expect(screen.getByText('1 giây • Còn 36 giây')).toBeInTheDocument()

    act(() => vi.advanceTimersByTime(36_000))
    vi.useRealTimers()

    const dialog = await screen.findByRole('dialog', { name: 'Chúc mừng! Bạn đã hoàn thành bài Hít thở' })
    expect(router.state.location.pathname).toBe('/employee/certificates')
    expect(
      await within(dialog).findByRole('img', {
        name: 'Chứng chỉ Seahorses: hoàn thành bài Hít thở, ngày 15/12/2026.',
      }),
    ).toHaveAttribute('src', 'blob:chung-chi')
    expect(fillText).toHaveBeenCalledWith('CHỨNG NHẬN CÒN THỞ ĐỀU ĐẶN', 800, 308)
    expect(fillText).toHaveBeenCalledWith('Ngày hoàn thành: 15/12/2026', 490, 1014)

    // Đóng rồi thì bỏ state: tải lại trang không chúc mừng lần nữa.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(router.state.location.state).toBeNull()

    const sent = calls.find((call) => call.method === 'POST')
    expect(sent?.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await sent?.json()).toEqual({ activityType: 'BREATH' })
  })

  it('bài Vận động nhẹ: chạy đủ 3 hiệp 60 giây rồi tự cấp chứng chỉ MOVE', async () => {
    mockCanvas()
    const { calls } = mockApi({
      'GET /me': me,
      'POST /relax/certificates': () => json(201, { data: moveCert }),
      'GET /relax/certificates': list([moveCert]),
    })
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    renderRoute('/employee/relax/move')

    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.getByRole('heading', { name: 'Vận động nhẹ' })).toBeInTheDocument()
    const steps = screen.getByRole('list', { name: 'Ba hiệp vận động' })
    expect(
      within(steps)
        .getByText(/Xoay cổ/)
        .closest('li'),
    ).toHaveAttribute('aria-current', 'step')

    act(() => vi.advanceTimersByTime(20_000))
    expect(
      within(steps)
        .getByText(/Xoay khớp vai/)
        .closest('li'),
    ).toHaveAttribute('aria-current', 'step')

    act(() => vi.advanceTimersByTime(20_000))
    expect(
      within(steps)
        .getByText(/Vươn tay/)
        .closest('li'),
    ).toHaveAttribute('aria-current', 'step')

    act(() => vi.advanceTimersByTime(20_000))
    vi.useRealTimers()

    expect(
      await screen.findByRole('dialog', { name: 'Chúc mừng! Bạn đã hoàn thành bài Vận động nhẹ' }),
    ).toBeInTheDocument()
    const sent = calls.find((call) => call.method === 'POST')
    expect(await sent?.json()).toEqual({ activityType: 'MOVE' })
  })

  it('cho phép thử lại khi lưu chứng chỉ tự động gặp lỗi mạng', async () => {
    mockCanvas()
    let attempt = 0
    mockApi({
      'GET /me': me,
      'POST /relax/certificates': () => {
        attempt += 1
        return attempt === 1
          ? json(503, { error: { code: 'ERR-COMMON-503', message: 'Máy chủ tạm bận.' } })
          : json(201, { data: breathCert })
      },
      'GET /relax/certificates': list([breathCert]),
    })
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    renderRoute('/employee/relax/breath')
    await act(async () => {
      await Promise.resolve()
    })
    act(() => vi.advanceTimersByTime(48_000))
    vi.useRealTimers()

    expect(await screen.findByRole('alert')).toHaveTextContent('Máy chủ tạm bận.')
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByRole('dialog', { name: 'Chúc mừng! Bạn đã hoàn thành bài Hít thở' })).toBeInTheDocument()
  })

  it('xem chứng chỉ ngay trên web, hỗ trợ chứng chỉ cũ và tải PNG dùng lại ảnh đã vẽ', async () => {
    const { save, frame, fillText } = mockCanvas()
    mockApi({ 'GET /me': me, 'GET /relax/certificates': list([waterCert, legacyCert]) })
    const { user } = renderRoute('/employee/certificates')

    expect(await screen.findByText('Giọt nước tươi mát')).toBeInTheDocument()
    expect(screen.getByText('Để ý xung quanh')).toBeInTheDocument()

    const viewButtons = screen.getAllByRole('button', { name: 'Xem chứng chỉ' })
    await user.click(viewButtons[0]!)
    const dialog = await screen.findByRole('dialog', { name: 'Chứng chỉ: Uống nước' })
    expect(
      await within(dialog).findByRole('img', { name: /hoàn thành bài Uống nước, ngày 15\/12\/2026/ }),
    ).toBeVisible()
    expect(fillText).toHaveBeenCalledWith('KHÔNG BỊ KHÔ HÉO', 800, 428, 960)
    await user.click(within(dialog).getByRole('button', { name: 'Tải về PNG' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(Blob), `seahorses-${waterCert.id}-2026-12-15.png`))
    expect(frame).toHaveBeenCalledOnce()

    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }))
    await user.click(screen.getAllByRole('button', { name: 'Tải chứng chỉ PNG' })[1]!)
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.any(Blob), `seahorses-${legacyCert.id}-2026-12-10.png`),
    )
  })

  it('tải chứng chỉ PNG đúng tên và xóa sau khi xác nhận', async () => {
    let items = [moveCert]
    const { calls } = mockApi({
      'GET /me': me,
      'GET /relax/certificates': () => list(items)(),
      'DELETE /relax/certificates': () => {
        items = []
        return new Response(null, { status: 204 })
      },
    })
    const { save, frame } = mockCanvas()
    const { user } = renderRoute('/employee/certificates')

    await user.click(await screen.findByRole('button', { name: 'Tải chứng chỉ PNG' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(Blob), `seahorses-${moveCert.id}-2026-12-15.png`))
    expect(frame).toHaveBeenCalledOnce()

    await user.click(screen.getByRole('button', { name: 'Xóa chứng chỉ' }))
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Xóa tất cả' }))
    expect(await screen.findByText('Chưa có chứng chỉ nào.')).toBeInTheDocument()
  })
})
