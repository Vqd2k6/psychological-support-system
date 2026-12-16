import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import * as download from '@/lib/download'
import { json, mockApi, profile, renderRoute } from '@/test/utils'

import { bubbleLayout, MIN_BUBBLE_SIZE } from './energy'
import { blendIntensity, blendRecipe, FRUITS, mixSmoothieColors, targetMashHits } from './fruits'

const me = () => json(200, { data: profile() })
const plays = () => new Response(null, { status: 204 })

function game(path: string) {
  const api = mockApi({ 'GET /me': me, 'POST /games/plays': plays })
  return { ...api, ...renderRoute(`/employee/games/${path}`) }
}

const played = (calls: Request[]) => calls.filter((call) => new URL(call.url).pathname.endsWith('/games/plays'))

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Sinh tố cảm xúc', () => {
  it('bỏ đếm giây, dùng mục tiêu dầm (min 10) rồi rót ra ly kèm lời chúc tươi mát', async () => {
    const { calls, user } = game('blend-your-mood')
    const start = await screen.findByRole('button', { name: 'START' })
    expect(start).toBeDisabled()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    const progress = screen.getByRole('progressbar', { name: '0 / 10 lần dầm' })
    expect(progress).toHaveAttribute('max', '10')
    expect(progress).toHaveAttribute('value', '0')

    await user.click(screen.getByRole('checkbox', { name: /Dâu/ }))
    const mood = screen.getByRole('textbox', { name: 'Cảm xúc gắn với Dâu' })
    expect(mood).toHaveAttribute('maxLength', '50')
    await user.type(mood, 'hơi lo')
    expect(start).toBeEnabled()
    expect(screen.getByRole('progressbar', { name: '0 / 10 lần dầm' })).toBeInTheDocument()

    // Thêm trái cây thứ 2 tăng mục tiêu +4 (10 -> 14), bỏ chọn lại về 10.
    await user.click(screen.getByRole('checkbox', { name: /Xoài/ }))
    expect(screen.getByRole('progressbar', { name: '0 / 14 lần dầm' })).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /Xoài/ }))
    expect(screen.getByRole('progressbar', { name: '0 / 10 lần dầm' })).toBeInTheDocument()

    expect(screen.getByTestId('blend-left-column')).toHaveClass('md:w-[48%]')
    expect(screen.getByTestId('blend-stage')).toHaveClass('max-w-sm')
    expect(screen.getByTestId('blend-scene')).toHaveAttribute('data-stage', 'choosing')

    fireEvent.click(start)
    expect(screen.getByTestId('blend-left-column')).toHaveClass('md:w-52')
    expect(screen.getByTestId('blend-stage')).toHaveClass('max-w-xl')
    expect(screen.getByTestId('blend-scene')).toHaveAttribute('data-stage', 'running')
    expect(screen.getByTestId('blend-splash')).toBeInTheDocument()
    expect(screen.getByTestId('floating-fruits')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: '1 / 10 lần dầm' })).toBeInTheDocument()

    for (let i = 0; i < 8; i++) fireEvent.click(screen.getByRole('button', { name: 'Dầm tiếp' }))
    expect(screen.getByRole('status')).toHaveTextContent('9/10 lần dầm · Đánh bật sảng khoái')
    expect(screen.getByTestId('blend-scene')).toHaveAttribute('data-stage', 'running')

    // Nhịp thứ 10 hoàn thành mục tiêu và tự rót ra ly ngay.
    fireEvent.click(screen.getByRole('button', { name: 'Dầm tiếp' }))

    expect(screen.getByRole('heading', { name: 'Ly sinh tố của bạn' })).toBeInTheDocument()
    expect(screen.getByTestId('blend-scene')).toHaveAttribute('data-stage', 'done')
    expect(screen.getByTestId('blend-scene')).toHaveAttribute('data-level', '90')
    expect(screen.getByTestId('blend-pour-stream')).toBeInTheDocument()
    expect(screen.getByTestId('blend-left-column')).toHaveClass('md:w-[44%]')
    expect(screen.queryByTestId('blend-splash')).not.toBeInTheDocument()
    expect(screen.queryByTestId('floating-fruits')).not.toBeInTheDocument()
    expect(screen.getByText('Dâu Hồng Dịu Dàng')).toBeInTheDocument()
    expect(screen.getByText(/10 lần dầm · Đánh bật sảng khoái/)).toBeInTheDocument()
    expect(screen.getByTestId('blend-wish')).toHaveTextContent('Lời chúc tươi mát')
    expect(screen.getByTestId('blend-wish')).toHaveTextContent(/Chúc bạn một ngụm dâu mát rượi/)
    expect(screen.getByText(/Những cảm xúc bạn vừa gọi tên/)).toBeInTheDocument()
    expect(screen.getByText(/Dâu · hơi lo/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Làm ly khác' }))
    expect(screen.getByRole('button', { name: 'START' })).toBeDisabled()
    expect(screen.getByRole('progressbar', { name: '0 / 10 lần dầm' })).toBeInTheDocument()
    expect(played(calls)).toHaveLength(1)
    expect(await played(calls)[0]!.json()).toEqual({ game: 'BLEND_YOUR_MOOD' })
  })

  it('kéo hoặc chạm hoa quả trôi nổi ném vào ly làm đổi màu và tăng mục tiêu +4 mỗi trái', async () => {
    const { user } = game('blend-your-mood')
    await user.click(await screen.findByRole('checkbox', { name: /Dâu/ }))
    await user.click(screen.getByRole('checkbox', { name: /Xoài/ }))
    expect(screen.getByRole('progressbar', { name: '0 / 14 lần dầm' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'START' }))
    expect(screen.getByRole('progressbar', { name: '1 / 14 lần dầm' })).toBeInTheDocument()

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

    const expectedOrder = FRUITS.filter((f) => ['strawberry', 'mango', addedFruit.id].includes(f.id))
      .map((f) => f.id)
      .join(',')
    expect(screen.getByTestId('blend-scene')).toHaveAttribute('data-fruits', expectedOrder)
    expect(screen.getByTestId('blend-scene').getAttribute('data-color')).not.toBe(beforeColor)
    expect(within(screen.getByTestId('blend-left-column')).getByText(addedName)).toBeInTheDocument()
    expect(screen.getByText(`Đã thêm ${addedName} vào ly sinh tố. Mục tiêu tăng thành 18 lần dầm.`)).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: '1 / 18 lần dầm' })).toBeInTheDocument()

    // Chạm nhanh vào một trái trôi nổi nữa cũng ném vào ly và tăng mục tiêu thêm +4 (thành 22).
    const nextDrifter = screen.getAllByRole('button', { name: /Ném .* vào ly/ })[1]!
    const secondName = nextDrifter
      .getAttribute('aria-label')!
      .replace(/^Ném /, '')
      .replace(/ vào ly$/, '')
    fireEvent.click(nextDrifter)
    expect(within(screen.getByTestId('blend-left-column')).getByText(secondName)).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: '1 / 22 lần dầm' })).toBeInTheDocument()

    for (let i = 0; i < 21; i++) fireEvent.click(screen.getByRole('button', { name: 'Dầm tiếp' }))
    expect(screen.getByRole('heading', { name: 'Ly sinh tố của bạn' })).toBeInTheDocument()
    expect(screen.getByText('Ly San Hô Đa Sắc')).toBeInTheDocument()
    expect(screen.getByText(/22 lần dầm · Đánh bật sảng khoái/)).toBeInTheDocument()
    expect(screen.getByTestId('blend-wish')).toHaveTextContent('Lời chúc tươi mát')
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

  it('tính mục tiêu dầm (min 10, +4 mỗi trái), tên ly sinh tố và lời chúc tươi mát', () => {
    expect(targetMashHits(0)).toBe(10)
    expect(targetMashHits(1)).toBe(10)
    expect(targetMashHits(2)).toBe(14)
    expect(targetMashHits(6)).toBe(30)

    expect(blendIntensity(2, 10)).toBe('Khuấy nhẹ bình yên')
    expect(blendIntensity(6, 10)).toBe('Sánh mịn vừa vặn')
    expect(blendIntensity(10, 10)).toBe('Đánh bật sảng khoái')

    expect(blendRecipe([FRUITS[0]], false, 3)).toMatchObject({
      title: 'Dâu Hồng Dịu Dàng',
      intensity: 'Khuấy nhẹ bình yên',
      refreshingWish: expect.stringContaining('dâu mát rượi'),
    })
    expect(blendRecipe([FRUITS[0], FRUITS[2]], true, 8)).toMatchObject({
      title: 'Hòa Ca Dâu · Xoài',
      intensity: 'Sánh mịn vừa vặn',
    })
    expect(blendRecipe(FRUITS, false, 30)).toMatchObject({
      title: 'Biển Sáu Mùa Ngọt Lành',
      intensity: 'Đánh bật sảng khoái',
      refreshingWish: expect.stringContaining('sáu sắc mát lành'),
    })
  })
})

describe('Bản đồ năng lượng', () => {
  it('thêm, sửa, xóa bong bóng không giới hạn vượt quá 12 cái với ngoài to hơn trong', async () => {
    const { user } = game('energy-map')
    const input = await screen.findByRole('textbox', { name: 'Điều bạn yêu thích, trân trọng' })
    expect(input).toHaveAttribute('maxLength', '24')
    expect(screen.getByText('Đã có 0 bong bóng.')).toBeInTheDocument()
    const blow = screen.getByRole('button', { name: '+ Thổi bong bóng' })

    for (let i = 1; i <= 12; i++) {
      fireEvent.change(input, { target: { value: `điều ${i}` } })
      fireEvent.click(blow)
    }
    expect(screen.getByText('Đã có 12 bong bóng.')).toBeInTheDocument()
    const outer1At12 = parseFloat(screen.getByRole('button', { name: 'Chỉnh điều 1' }).style.width)
    const inner12At12 = parseFloat(screen.getByRole('button', { name: 'Chỉnh điều 12' }).style.width)
    expect(outer1At12).toBeGreaterThan(inner12At12)
    expect(inner12At12).toBeGreaterThanOrEqual(MIN_BUBBLE_SIZE)

    // Thêm vượt 12 bong bóng không bị khóa, vẫn giữ quy luật ngoài to hơn trong.
    for (let i = 13; i <= 15; i++) {
      fireEvent.change(input, { target: { value: `điều ${i}` } })
      expect(blow).toBeEnabled()
      fireEvent.click(blow)
    }
    expect(screen.getAllByRole('button', { name: /^Chỉnh / })).toHaveLength(15)
    expect(screen.getByText('Đã có 15 bong bóng.')).toBeInTheDocument()
    const width1At15 = parseFloat(screen.getByRole('button', { name: 'Chỉnh điều 1' }).style.width)
    const width15At15 = parseFloat(screen.getByRole('button', { name: 'Chỉnh điều 15' }).style.width)
    expect(width1At15).toBeGreaterThan(width15At15)
    expect(width15At15).toBeGreaterThanOrEqual(MIN_BUBBLE_SIZE)

    await user.click(screen.getByRole('button', { name: 'Chỉnh điều 1' }))
    await user.clear(input)
    await user.type(input, 'Trà sữa')
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    await user.click(screen.getByRole('button', { name: 'Chỉnh Trà sữa' }))
    await user.click(screen.getByRole('button', { name: 'Xóa bong bóng' }))
    expect(screen.getAllByRole('button', { name: /^Chỉnh / })).toHaveLength(14)
    expect(screen.getByText('Đã có 14 bong bóng.')).toBeInTheDocument()
    const meanAt14 =
      screen
        .getAllByRole('button', { name: /^Chỉnh / })
        .reduce((sum, button) => sum + parseFloat(button.style.width), 0) / 14
    expect(meanAt14).toBeGreaterThan(width15At15)
  })

  it('thêm từ gợi ý kể cả khi đã vượt 12 bong bóng và lưu ảnh PNG đúng tên', async () => {
    const context = new Proxy(
      { measureText: () => ({ width: 1 }) },
      { get: (target, key) => (key in target ? target[key as 'measureText'] : () => {}), set: () => true },
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['png'])))
    const save = vi.spyOn(download, 'saveBlob').mockImplementation(() => {})
    const { user } = game('energy-map')

    const input = await screen.findByRole('textbox', { name: 'Điều bạn yêu thích, trân trọng' })
    const blow = screen.getByRole('button', { name: '+ Thổi bong bóng' })
    for (let i = 1; i <= 14; i++) {
      fireEvent.change(input, { target: { value: `mục ${i}` } })
      fireEvent.click(blow)
    }

    await user.click(screen.getByRole('button', { name: 'Gợi ý ngẫu nhiên' }))
    await user.click(screen.getByRole('button', { name: 'Trà sữa' }))
    expect(screen.getByRole('button', { name: 'Chỉnh Trà sữa' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Chỉnh / })).toHaveLength(15)

    await user.click(screen.getByRole('button', { name: 'Lưu bản đồ' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(Blob), 'ban-do-nang-luong.png'))
    await user.click(screen.getByRole('button', { name: 'Làm lại' }))
    expect(screen.queryByRole('button', { name: /^Chỉnh / })).not.toBeInTheDocument()
  })

  it('xếp bong bóng không đè nhau, ngoài to hơn trong và giữ cỡ sàn tối thiểu ở mật độ cao', () => {
    for (const total of [6, 12, 20, 31, 40, 80]) {
      const circles = Array.from({ length: total }, (_, index) => bubbleLayout(index, total))
      circles.forEach((a, i) => {
        circles.slice(i + 1).forEach((b) => {
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual((a.size + b.size) / 2 - 1e-6)
        })
        // Không tràn khỏi bản đồ và không đè nhân vật ở giữa (rộng 24%).
        expect(Math.hypot(a.x - 50, a.y - 50) + a.size / 2).toBeLessThanOrEqual(50)
        expect(Math.hypot(a.x - 50, a.y - 50) - a.size / 2).toBeGreaterThanOrEqual(12)
      })
      const byDist = [...circles].sort((a, b) => Math.hypot(a.x - 50, a.y - 50) - Math.hypot(b.x - 50, b.y - 50))
      const half = Math.floor(byDist.length / 2)
      const innerAvg = byDist.slice(0, half).reduce((sum, c) => sum + c.size, 0) / half
      const outerAvg = byDist.slice(-half).reduce((sum, c) => sum + c.size, 0) / half
      expect(outerAvg).toBeGreaterThan(innerAvg)
    }

    const avgSize = (total: number) =>
      Array.from({ length: total }, (_, i) => bubbleLayout(i, total)).reduce((sum, c) => sum + c.size, 0) / total
    expect(avgSize(25)).toBeLessThan(avgSize(12))
    expect(avgSize(40)).toBeLessThan(avgSize(25))
    expect(avgSize(80)).toBeLessThan(avgSize(40))

    // Khi quá dày đặc (170 bong bóng), giữ cỡ sàn tối thiểu 6%, không đè nhau và vẫn nằm trong vành khuyên bản đồ.
    const dense = Array.from({ length: 170 }, (_, index) => bubbleLayout(index, 170))
    dense.forEach((circle, i) => {
      expect(circle.size).toBeGreaterThanOrEqual(MIN_BUBBLE_SIZE)
      dense.slice(i + 1).forEach((other) => {
        expect(Math.hypot(circle.x - other.x, circle.y - other.y)).toBeGreaterThanOrEqual(
          (circle.size + other.size) / 2 - 1e-6,
        )
      })
      expect(Math.hypot(circle.x - 50, circle.y - 50) + circle.size / 2).toBeLessThanOrEqual(50)
      expect(Math.hypot(circle.x - 50, circle.y - 50) - circle.size / 2).toBeGreaterThanOrEqual(12)
    })
  })
})
