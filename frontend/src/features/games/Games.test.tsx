import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import * as download from '@/lib/download'
import { json, mockApi, profile, renderRoute } from '@/test/utils'

import { bubbleLayout } from './energy'

const me = () => json(200, { data: profile() })
const plays = () => new Response(null, { status: 204 })

function game(path: string) {
  const api = mockApi({ 'GET /me': me, 'POST /games/plays': plays })
  return { ...api, ...renderRoute(`/employee/games/${path}`) }
}

const played = (calls: Request[]) => calls.filter((call) => new URL(call.url).pathname.endsWith('/games/plays'))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Sinh tố cảm xúc', () => {
  it('khóa START tới khi chọn trái cây, dầm trong 60 giây rồi ra thành phẩm', async () => {
    const { calls, user } = game('blend-your-mood')
    const start = await screen.findByRole('button', { name: 'START' })
    expect(start).toBeDisabled()

    await user.click(screen.getByRole('checkbox', { name: /Dâu/ }))
    const mood = screen.getByRole('textbox', { name: 'Cảm xúc gắn với Dâu' })
    expect(mood).toHaveAttribute('maxLength', '50')
    await user.type(mood, 'hơi lo')
    expect(start).toBeEnabled()

    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    fireEvent.click(start)
    for (let i = 0; i < 60; i++) fireEvent.click(screen.getByRole('button', { name: 'Dầm tiếp' }))
    expect(screen.getByTestId('blend-scene')).toHaveAttribute('data-level', '90')
    act(() => vi.advanceTimersByTime(60_000))

    expect(screen.getByRole('heading', { name: 'Ly sinh tố của bạn' })).toBeInTheDocument()
    expect(screen.getByText(/Dâu · hơi lo/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Làm ly khác' }))
    expect(screen.getByRole('button', { name: 'START' })).toBeDisabled()
    expect(played(calls)).toHaveLength(1)
    expect(await played(calls)[0]!.json()).toEqual({ game: 'BLEND_YOUR_MOOD' })
  })
})

describe('Bản đồ năng lượng', () => {
  it('thêm, sửa, xóa bong bóng và chặn ở bong bóng thứ 13', async () => {
    const { user } = game('energy-map')
    const input = await screen.findByRole('textbox', { name: 'Điều bạn yêu thích, trân trọng' })
    expect(input).toHaveAttribute('maxLength', '24')
    const blow = screen.getByRole('button', { name: '+ Thổi bong bóng' })

    for (let i = 1; i <= 12; i++) {
      fireEvent.change(input, { target: { value: `điều ${i}` } })
      fireEvent.click(blow)
    }
    fireEvent.change(input, { target: { value: 'điều 13' } })
    expect(blow).toBeDisabled()
    expect(screen.getAllByRole('button', { name: /^Chỉnh / })).toHaveLength(12)

    await user.click(screen.getByRole('button', { name: 'Chỉnh điều 1' }))
    await user.clear(input)
    await user.type(input, 'Trà sữa')
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    await user.click(screen.getByRole('button', { name: 'Chỉnh Trà sữa' }))
    await user.click(screen.getByRole('button', { name: 'Xóa bong bóng' }))
    expect(screen.getAllByRole('button', { name: /^Chỉnh / })).toHaveLength(11)
  })

  it('thêm từ gợi ý và lưu ảnh PNG đúng tên', async () => {
    const context = new Proxy(
      { measureText: () => ({ width: 1 }) },
      { get: (target, key) => (key in target ? target[key as 'measureText'] : () => {}), set: () => true },
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['png'])))
    const save = vi.spyOn(download, 'saveBlob').mockImplementation(() => {})
    const { user } = game('energy-map')

    await user.click(await screen.findByRole('button', { name: 'Gợi ý ngẫu nhiên' }))
    await user.click(screen.getByRole('button', { name: 'Trà sữa' }))
    expect(screen.getByRole('button', { name: 'Chỉnh Trà sữa' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Lưu bản đồ' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(Blob), 'ban-do-nang-luong.png'))
    await user.click(screen.getByRole('button', { name: 'Làm lại' }))
    expect(screen.queryByRole('button', { name: /^Chỉnh / })).not.toBeInTheDocument()
  })

  it('xếp 12 bong bóng không đè lên nhau', () => {
    const circles = Array.from({ length: 12 }, (_, index) => bubbleLayout(index))
    circles.forEach((a, i) => {
      circles.slice(i + 1).forEach((b) => {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual((a.size + b.size) / 2)
      })
      // Không tràn khỏi bản đồ và không đè nhân vật ở giữa (rộng 24%).
      expect(Math.hypot(a.x - 50, a.y - 50) + a.size / 2).toBeLessThanOrEqual(50)
      expect(Math.hypot(a.x - 50, a.y - 50) - a.size / 2).toBeGreaterThanOrEqual(12)
    })
  })
})

describe('Khu vườn nhỏ', () => {
  it('thả bong bóng qua 4 giai đoạn rồi gieo mầm mới', async () => {
    const { user } = game('mini-garden')
    expect(await screen.findByText('Mầm san hô đang chờ bạn')).toBeInTheDocument()
    for (const text of ['San hô đã nhú thêm nhánh', 'San hô đang lớn lên', 'San hô đã nở rực rỡ']) {
      await user.click(screen.getByRole('button', { name: 'Thả bong bóng dinh dưỡng' }))
      expect(screen.getByText(text)).toBeInTheDocument()
    }
    await user.click(screen.getByRole('button', { name: 'Gieo một mầm mới' }))
    expect(screen.getByText('Mầm san hô đang chờ bạn')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Về Trò chơi/ })).toHaveAttribute('href', '/employee/games')
  })
})
