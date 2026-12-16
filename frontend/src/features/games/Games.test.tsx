import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import * as download from '@/lib/download'
import { json, mockApi, profile, renderRoute } from '@/test/utils'

import { bubbleLayout } from './energy'
import { blendRecipe, FRUITS, mixSmoothieColors } from './fruits'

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
    expect(screen.getByTestId('blend-left-column')).toHaveClass('md:w-[48%]')
    expect(screen.getByTestId('blend-stage')).toHaveClass('max-w-sm')
    expect(screen.getByTestId('blend-scene')).toHaveAttribute('data-stage', 'choosing')

    fireEvent.click(start)
    expect(screen.getByTestId('blend-left-column')).toHaveClass('md:w-52')
    expect(screen.getByTestId('blend-stage')).toHaveClass('max-w-xl')
    expect(screen.getByTestId('blend-scene')).toHaveAttribute('data-stage', 'running')
    expect(screen.getByTestId('blend-splash')).toBeInTheDocument()
    expect(screen.getByTestId('floating-fruits')).toBeInTheDocument()

    for (let i = 0; i < 60; i++) fireEvent.click(screen.getByRole('button', { name: 'Dầm tiếp' }))
    expect(screen.getByTestId('blend-scene')).toHaveAttribute('data-level', '90')
    expect(screen.getByRole('status')).toHaveTextContent('61 nhịp · Đánh bật sảng khoái')
    act(() => vi.advanceTimersByTime(60_000))

    expect(screen.getByRole('heading', { name: 'Ly sinh tố của bạn' })).toBeInTheDocument()
    expect(screen.getByTestId('blend-scene')).toHaveAttribute('data-stage', 'done')
    expect(screen.getByTestId('blend-left-column')).toHaveClass('md:w-[44%]')
    expect(screen.queryByTestId('blend-splash')).not.toBeInTheDocument()
    expect(screen.queryByTestId('floating-fruits')).not.toBeInTheDocument()
    expect(screen.getByText('Dâu Hồng Dịu Dàng')).toBeInTheDocument()
    expect(screen.getByText(/61 nhịp · Đánh bật sảng khoái/)).toBeInTheDocument()
    expect(screen.getByText(/Những cảm xúc bạn vừa gọi tên/)).toBeInTheDocument()
    expect(screen.getByText(/Dâu · hơi lo/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Làm ly khác' }))
    expect(screen.getByRole('button', { name: 'START' })).toBeDisabled()
    expect(played(calls)).toHaveLength(1)
    expect(await played(calls)[0]!.json()).toEqual({ game: 'BLEND_YOUR_MOOD' })
  })

  it('cho phép kéo hoặc chạm hoa quả trôi nổi ném vào ly và đổi màu tổ hợp', async () => {
    const { user } = game('blend-your-mood')
    await user.click(await screen.findByRole('checkbox', { name: /Dâu/ }))

    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    fireEvent.click(screen.getByRole('button', { name: 'START' }))

    const stage = screen.getByTestId('blend-stage').firstElementChild as HTMLElement
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 320,
      height: 200,
      right: 320,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })

    const drifters = screen.getAllByRole('button', { name: /Ném .* vào ly/ })
    expect(drifters.length).toBeGreaterThanOrEqual(2)
    const target = drifters[0]!
    const addedName = target
      .getAttribute('aria-label')!
      .replace(/^Ném /, '')
      .replace(/ vào ly$/, '')
    const addedFruit = FRUITS.find((fruit) => fruit.name === addedName)!

    // Kéo từ vùng trôi (220, 60) thả thẳng vào vùng miệng cối (80, 120).
    const beforeColor = screen.getByTestId('blend-scene').getAttribute('data-color')
    fireEvent.pointerDown(target, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 220, clientY: 60 })
    fireEvent.pointerMove(target, { pointerId: 1, pointerType: 'mouse', clientX: 80, clientY: 120 })
    fireEvent.pointerUp(target, { pointerId: 1, pointerType: 'mouse', clientX: 80, clientY: 120 })

    expect(screen.getByTestId('blend-scene')).toHaveAttribute('data-fruits', `strawberry,${addedFruit.id}`)
    expect(screen.getByTestId('blend-scene').getAttribute('data-color')).not.toBe(beforeColor)
    expect(within(screen.getByTestId('blend-left-column')).getByText(addedName)).toBeInTheDocument()
    expect(screen.getByText(`Đã thêm ${addedName} vào ly sinh tố.`)).toBeInTheDocument()

    // Chạm nhanh vào một trái trôi nổi nữa cũng ném vào ly được.
    const nextDrifter = screen.getAllByRole('button', { name: /Ném .* vào ly/ })[1]!
    const secondName = nextDrifter
      .getAttribute('aria-label')!
      .replace(/^Ném /, '')
      .replace(/ vào ly$/, '')
    fireEvent.click(nextDrifter)
    expect(within(screen.getByTestId('blend-left-column')).getByText(secondName)).toBeInTheDocument()

    act(() => vi.advanceTimersByTime(60_000))
    expect(screen.getByText(new RegExp(`Hòa Ca.*${addedName}`))).toBeInTheDocument()
  })

  it('pha màu nước cốt theo tỉ lệ số lượng trái cây: 1 Cam + nhiều Việt quất chuyển hẳn sang tím', () => {
    const orange = FRUITS[5]
    const blueberry = FRUITS[4]
    expect(mixSmoothieColors([orange]).base).toBe(orange.color)

    const manyBlueberries = mixSmoothieColors([orange, blueberry, blueberry, blueberry, blueberry, blueberry])
    const r = parseInt(manyBlueberries.base.slice(1, 3), 16)
    const b = parseInt(manyBlueberries.base.slice(5, 7), 16)
    expect(manyBlueberries.base).toBe('#a896bc')
    expect(b).toBeGreaterThan(r)
    expect(
      blendRecipe(
        [orange, blueberry],
        false,
        15,
        [orange, blueberry, blueberry, blueberry].map((fruit, index) => ({
          key: `${fruit.id}-${index}`,
          fruit,
          addedAtHit: index,
        })),
      ).title,
    ).toBe('Hòa Ca Việt quất · Cam')
  })

  it('đặt tên ly sinh tố và lời nhắn theo tổ hợp trái cây và nhịp dầm', () => {
    expect(blendRecipe([FRUITS[0]], false, 5)).toMatchObject({
      title: 'Dâu Hồng Dịu Dàng',
      intensity: 'Khuấy nhẹ bình yên',
    })
    expect(blendRecipe([FRUITS[0], FRUITS[2]], true, 15)).toMatchObject({
      title: 'Hòa Ca Dâu · Xoài',
      intensity: 'Sánh mịn vừa vặn',
    })
    expect(blendRecipe(FRUITS, false, 35)).toMatchObject({
      title: 'Biển Sáu Mùa Ngọt Lành',
      intensity: 'Đánh bật sảng khoái',
    })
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
