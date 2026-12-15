import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import * as download from '@/lib/download'
import { json, mockApi, profile, renderRoute } from '@/test/utils'

import { drawFortune, quoteGroup, type Quote } from './fortune'
import { lunarAnimal, lunarYear, zodiac } from './lunar'

const QUOTES: Quote[] = [1, 2, 3, 4].map((group) => ({
  id: `00000000-0000-4000-8000-00000000000${group}`,
  groupNumber: group,
  content: `Câu nhóm ${group}`,
}))

afterEach(() => vi.restoreAllMocks())

describe('âm lịch Việt Nam', () => {
  it.each([
    // Tết 1985 của Việt Nam sớm hơn Trung Quốc một tháng.
    [20, 1, 1985, 1984],
    [21, 1, 1985, 1985],
    [16, 2, 2007, 2006],
    [17, 2, 2007, 2007],
    [16, 2, 2026, 2025],
    [17, 2, 2026, 2026],
    [15, 12, 2026, 2026],
    [1, 1, 1900, 1899],
    [31, 1, 1900, 1900],
  ])('ngày %i/%i/%i thuộc năm âm %i', (day, month, year, expected) => {
    expect(lunarYear(day, month, year)).toBe(expected)
  })

  it('tính con giáp và cung hoàng đạo', () => {
    expect(lunarAnimal('1985-01-20')).toBe('Tý')
    expect(lunarAnimal('1985-01-21')).toBe('Sửu')
    expect(lunarAnimal('2026-03-01')).toBe('Ngọ')
    expect([zodiac('2000-01-19'), zodiac('2000-01-20'), zodiac('2000-03-21'), zodiac('2000-12-22')]).toEqual([
      'Ma Kết',
      'Bảo Bình',
      'Bạch Dương',
      'Ma Kết',
    ])
  })
})

describe('luật bốc quẻ', () => {
  it('chọn nhóm theo nỗi lo rồi tới dấu mộc', () => {
    expect(quoteGroup('CRUSH', 99)).toBe(3)
    expect([quoteGroup('DEADLINE', 99), quoteGroup('WALLET', 50)]).toEqual([4, 4])
    expect([quoteGroup('FOOD', 80), quoteGroup(null, 79)]).toEqual([1, 2])
  })

  it('giữ các chỉ số trong khoảng cho phép', () => {
    const low = drawFortune(QUOTES, null, () => 0)
    const high = drawFortune(QUOTES, null, () => 0.999999)
    expect(low).toMatchObject({ seal: 'CÁT', luck: 50, number: '01', crush: 1, luckyNumber: 0, quote: 'Câu nhóm 2' })
    expect(high).toMatchObject({
      seal: 'ĐẠI CÁT',
      luck: 99,
      number: '99',
      crush: 5,
      luckyNumber: 9,
      quote: 'Câu nhóm 1',
    })
  })
})

describe('Gieo quẻ Thầy Mèo', () => {
  it('đi hết bốn màn hình, chọn đúng nhóm câu và lưu thẻ', async () => {
    const { calls } = mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'POST /games/plays': () => new Response(null, { status: 204 }),
      'GET /games/fortune/quotes': () => json(200, { data: QUOTES }),
    })
    const context = new Proxy(
      { measureText: () => ({ width: 1 }) },
      { get: (target, key) => (key in target ? target[key as 'measureText'] : () => {}), set: () => true },
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['png'])))
    const save = vi.spyOn(download, 'saveBlob').mockImplementation(() => {})
    const { user } = renderRoute('/employee/games/fortune')

    await user.click(await screen.findByRole('button', { name: 'Bắt đầu xin quẻ' }))
    await user.type(screen.getByRole('textbox', { name: 'Tên hiển thị' }), 'An')
    fireEvent.change(screen.getByLabelText('Ngày sinh'), { target: { value: '1985-01-21' } })
    expect(screen.getByText('Cung Bảo Bình · Tuổi Sửu')).toBeInTheDocument()
    const crush = screen.getByRole('button', { name: 'Crush chưa rep' })
    await user.click(crush)
    expect(crush).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Lắc ống xăm' }))

    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Lắc!' }))

    expect(screen.getByText('Câu nhóm 3')).toBeInTheDocument()
    expect(screen.getByText('An · Cung Bảo Bình · Tuổi Sửu')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tải thẻ về' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(Blob), 'que-thay-meo.png'))
    await user.click(screen.getByRole('button', { name: 'Gieo lại' }))
    expect(screen.getByRole('status', { name: 'Đã lắc 0 trên 3 lần' })).toBeInTheDocument()

    // Tên, ngày sinh, nỗi lo không được gửi đi đâu.
    const writes = calls.filter((call) => call.method !== 'GET')
    expect(writes).toHaveLength(1)
    expect(await writes[0]!.json()).toEqual({ game: 'FORTUNE' })
  })

  it('đếm cú lắc của cảm biến, bỏ qua rung liên tiếp trong 650 ms', async () => {
    mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'POST /games/plays': () => new Response(null, { status: 204 }),
      'GET /games/fortune/quotes': () => json(200, { data: QUOTES }),
    })
    vi.stubGlobal('DeviceMotionEvent', function DeviceMotionEvent() {})
    const { user } = renderRoute('/employee/games/fortune')
    await user.click(await screen.findByRole('button', { name: 'Bắt đầu xin quẻ' }))
    await user.click(screen.getByRole('button', { name: 'Lắc ống xăm' }))
    await user.click(screen.getByRole('button', { name: 'Bật lắc thiết bị' }))

    let now = 10_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    const shake = (x: number) => {
      const event = Object.assign(new Event('devicemotion'), { accelerationIncludingGravity: { x, y: 0, z: 9.8 } })
      fireEvent(window, event)
    }
    shake(1) // đứng yên: không tính
    shake(20)
    now += 300
    shake(20) // còn trong 650 ms
    expect(screen.getByRole('status', { name: 'Đã lắc 1 trên 3 lần' })).toBeInTheDocument()
  })
})
