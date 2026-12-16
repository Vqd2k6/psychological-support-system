import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SEA_ICONS } from '@/components/seaIcons'
import * as download from '@/lib/download'
import { json, mockApi, profile, renderRoute } from '@/test/utils'

import * as images from '@/lib/image'

const PAGE = '/employee/games/dear-little-me'
const DLM = '/games/dear-little-me'
const IMAGE = '00000000-0000-4000-8000-00000000d1a1'

function quota(overrides: Record<string, unknown> = {}) {
  return {
    limit: 3,
    used: 0,
    remaining: 3,
    consentRequired: false,
    consentVersion: 'v1',
    aiEnabled: true,
    ...overrides,
  }
}

type Handler = (request: Request) => Response | Promise<Response>

function base(extra: Record<string, Handler>, current: () => ReturnType<typeof quota> = () => quota()) {
  return mockApi({
    'GET /me': () => json(200, { data: profile() }),
    'POST /games/plays': () => new Response(null, { status: 204 }),
    [`GET ${DLM}/quota`]: () => json(200, { data: current() }),
    ...extra,
  })
}

/** Ba bước của một lần tạo ảnh: tạo, tải về, xóa trên máy chủ. */
function generation(remaining: { value: number }) {
  return {
    [`POST ${DLM}/images`]: () => {
      remaining.value -= 1
      return json(201, {
        data: {
          imageId: IMAGE,
          imageUrl: `/api/v1${DLM}/images/${IMAGE}?exp=1800000000&sig=abc`,
          expiresAt: '2026-12-15T03:15:00Z',
          remainingQuota: remaining.value,
        },
      })
    },
    [`GET ${DLM}/images/${IMAGE}`]: () =>
      new Response(new Uint8Array([137, 80, 78, 71]), { status: 200, headers: { 'Content-Type': 'image/png' } }),
    [`DELETE ${DLM}/images/${IMAGE}`]: () => new Response(null, { status: 204 }),
  }
}

const photo = () => new File(['png'], 'toi.png', { type: 'image/png' })
const touched = (calls: Request[], prefix: string) => calls.filter((call) => call.url.includes(prefix))

/**
 * Vitest không đọc được byte của File jsdom khi dựng `Request` từ FormData, nên thay FormData bằng bản
 * ghi lại các phần đã thêm. openapi-fetch vẫn nhận ra nó là FormData và bỏ header Content-Type.
 */
class RecordingForm {
  static sent: [string, unknown][][] = []
  readonly parts: [string, unknown][] = []
  constructor() {
    RecordingForm.sent.push(this.parts)
  }
  append(name: string, value: unknown) {
    this.parts.push([name, value])
  }
}

/** Canvas giả (jsdom không vẽ được), ảnh nạp giả và hàm lưu tệp giả. */
function mockCanvas() {
  const canvases: HTMLCanvasElement[] = []
  const context = new Proxy(
    { measureText: () => ({ width: 1 }) },
    { get: (target, key) => (key in target ? target[key as 'measureText'] : () => {}), set: () => true },
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    canvases.push(this)
    return context as never
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['png'])))
  const load = vi.spyOn(images, 'loadImage').mockResolvedValue({ naturalWidth: 10, naturalHeight: 10 } as never)
  const save = vi.spyOn(download, 'saveBlob').mockImplementation(() => {})
  return { canvases, load, save }
}

const stickers = () => screen.queryAllByRole('button', { name: /^Sticker / })
const names = () => stickers().map((button) => button.getAttribute('aria-label'))

type User = ReturnType<typeof renderRoute>['user']

/** Chọn ảnh hiện tại rồi mở cửa sổ trang trí. */
async function openEditor(user: User) {
  await user.upload(await screen.findByLabelText('Chọn ảnh hiện tại'), photo())
  await user.click(screen.getByRole('button', { name: 'Trang trí' }))
  return screen.findByRole('dialog', { name: 'Trang trí bưu thiếp' })
}

let created = 0
beforeEach(() => {
  created = 0
  RecordingForm.sent = []
  vi.stubGlobal('FormData', RecordingForm)
  // jsdom chưa có hai hàm này.
  URL.createObjectURL = vi.fn<(blob: Blob) => string>(() => `blob:test/${++created}`)
  URL.revokeObjectURL = vi.fn<(url: string) => void>()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Dear Little Me', () => {
  it('không bật AI thì chỉ có tự tải 2 ảnh, và lưu bưu thiếp đúng cỡ', async () => {
    const { calls } = base({}, () => quota({ aiEnabled: false }))
    const { canvases, load, save } = mockCanvas()
    const { user } = renderRoute(PAGE)

    expect(await screen.findByText('Tạo ảnh bằng AI hiện chưa bật. Bạn tự tải 2 ảnh nhé.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tạo ảnh lúc nhỏ bằng AI' })).not.toBeInTheDocument()

    await user.upload(screen.getByLabelText('Chọn ảnh hiện tại'), photo())
    await user.upload(screen.getByLabelText('Tải ảnh ngày bé từ thiết bị'), photo())
    await user.type(screen.getByRole('textbox', { name: 'Lời nhắn' }), 'Em giỏi lắm')
    expect(screen.getByText('11/600 ký tự')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Ảnh lúc nhỏ' })).toHaveAttribute('src', 'blob:test/2')
    expect(screen.getByRole('img', { name: 'Ảnh hiện tại' })).toHaveAttribute('src', 'blob:test/1')

    await user.click(screen.getByRole('button', { name: 'Tải bưu thiếp PNG' }))

    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(Blob), 'dear-little-me.png'))
    // 2 ảnh, rồi icon của bộ trang trí mẫu (sao biển, vỏ sò).
    expect(load.mock.calls.map(([src]) => src)).toEqual(['blob:test/2', 'blob:test/1', SEA_ICONS.star, SEA_ICONS.shell])
    expect(canvases.map((canvas) => [canvas.width, canvas.height])).toEqual([[1000, 1100]])
    // Ảnh tự tải không rời khỏi trình duyệt.
    expect(touched(calls, '/images')).toHaveLength(0)
  })

  it('từ chối đồng thuận thì không gửi ảnh và không lưu đồng ý', async () => {
    const { calls } = base({}, () => quota({ consentRequired: true }))
    const { user } = renderRoute(PAGE)

    await user.upload(await screen.findByLabelText('Chọn ảnh hiện tại'), photo())
    await user.click(screen.getByRole('button', { name: 'Tạo ảnh lúc nhỏ bằng AI' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/không dùng ảnh để huấn luyện AI/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Không đồng ý — tự tải 2 ảnh' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText(/không có ảnh nào được gửi đi/)).toBeInTheDocument()
    expect(touched(calls, '/consent')).toHaveLength(0)
    expect(touched(calls, '/images')).toHaveLength(0)
  })

  it('đồng ý rồi tạo ảnh, đếm lượt và xóa ảnh trên máy chủ ngay khi tải về', async () => {
    const remaining = { value: 3 }
    let consented = false
    const { calls } = base(
      {
        [`PUT ${DLM}/consent`]: () => {
          consented = true
          return new Response(null, { status: 204 })
        },
        ...generation(remaining),
      },
      () => quota({ consentRequired: !consented, remaining: remaining.value, used: 3 - remaining.value }),
    )
    const { user } = renderRoute(PAGE)

    expect(await screen.findByText('Còn 3/3 lượt tạo ảnh AI hôm nay')).toBeInTheDocument()
    await user.upload(screen.getByLabelText('Chọn ảnh hiện tại'), photo())
    await user.click(screen.getByRole('button', { name: 'Tạo ảnh lúc nhỏ bằng AI' }))
    await user.click(await screen.findByRole('button', { name: 'Đồng ý và tiếp tục' }))

    expect(await screen.findByText('Còn 2/3 lượt tạo ảnh AI hôm nay')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('img', { name: 'Ảnh lúc nhỏ' })).toHaveAttribute('src', 'blob:test/2'))

    const consent = touched(calls, '/consent')
    expect(consent).toHaveLength(1)
    expect(await consent[0]!.json()).toEqual({ version: 'v1' })
    const post = touched(calls, '/images').find((call) => call.method === 'POST')!
    expect(post.headers.get('Idempotency-Key')).toBeTruthy()
    expect(RecordingForm.sent).toEqual([[['image', expect.objectContaining({ name: 'toi.png' })]]])
    expect(touched(calls, `/images/${IMAGE}`).map((call) => call.method)).toEqual(['GET', 'DELETE'])
    expect(new URL(touched(calls, `/images/${IMAGE}`)[0]!.url).search).toBe('?exp=1800000000&sig=abc')
    expect(screen.getByRole('button', { name: 'Rút lại đồng ý xử lý ảnh' })).toBeInTheDocument()
  })

  it('hủy giữa chừng thì dừng chờ, không tải ảnh và không báo lỗi', async () => {
    const { calls } = base({
      [`POST ${DLM}/images`]: (request) =>
        new Promise<Response>((_, reject) => {
          request.signal.addEventListener('abort', () => reject(new DOMException('Đã hủy', 'AbortError')))
        }),
    })
    const { user } = renderRoute(PAGE)

    await user.upload(await screen.findByLabelText('Chọn ảnh hiện tại'), photo())
    await user.click(screen.getByRole('button', { name: 'Tạo ảnh lúc nhỏ bằng AI' }))
    expect(await screen.findByRole('progressbar', { name: 'Đang tạo ảnh lúc nhỏ' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hủy' }))

    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('Chưa có ảnh', { selector: 'div' })).toBeInTheDocument()
    expect(touched(calls, `/images/${IMAGE}`)).toHaveLength(0)
  })

  it('chặn tệp không phải ảnh ngay trong trình duyệt', async () => {
    base({})
    renderRoute(PAGE)

    const input = await screen.findByLabelText('Chọn ảnh hiện tại')
    // Hộp chọn tệp đã lọc theo `accept`, nhưng kéo thả hay trình duyệt cũ vẫn có thể đưa tệp khác vào.
    fireEvent.change(input, { target: { files: [new File(['gif'], 'a.gif', { type: 'image/gif' })] } })

    expect(screen.getByText('Chỉ nhận ảnh JPEG, PNG hoặc WebP.')).toBeInTheDocument()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('Làm lại xóa sạch ảnh, lời nhắn, trang trí và thu hồi mọi blob:', async () => {
    const remaining = { value: 3 }
    base(generation(remaining), () => quota({ remaining: remaining.value }))
    mockCanvas()
    const { user } = renderRoute(PAGE)

    await user.upload(await screen.findByLabelText('Chọn ảnh hiện tại'), photo())
    await user.click(screen.getByRole('button', { name: 'Tạo ảnh lúc nhỏ bằng AI' }))
    await waitFor(() => expect(screen.getByRole('img', { name: 'Ảnh lúc nhỏ' })).toBeInTheDocument())
    await user.type(screen.getByRole('textbox', { name: 'Lời nhắn' }), 'Chào em')
    await user.click(screen.getByRole('button', { name: 'Trang trí' }))
    const dialog = await screen.findByRole('dialog', { name: 'Trang trí bưu thiếp' })
    await within(dialog).findByRole('img', { name: 'Bưu thiếp đang trang trí' })
    await user.click(within(dialog).getByRole('button', { name: 'Thêm sticker cá ngựa' }))
    await user.click(within(dialog).getByRole('radio', { name: 'Hồng' }))
    await user.click(within(dialog).getByRole('button', { name: 'Xong' }))

    await user.click(screen.getByRole('button', { name: 'Làm lại' }))

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Lời nhắn' })).toHaveValue('')
    // Chưa có ảnh thì chưa có phần Hoàn thiện.
    expect(screen.queryByRole('heading', { name: 'Hoàn thiện' })).not.toBeInTheDocument()
    // Mọi blob: đã tạo (ảnh, nền bưu thiếp) đều được thu hồi.
    const createdUrls = vi.mocked(URL.createObjectURL).mock.results.map((result) => result.value as string)
    const revoked = vi.mocked(URL.revokeObjectURL).mock.calls.map(([url]) => url)
    expect(new Set(revoked)).toEqual(new Set(createdUrls))

    // Trang trí trở về bộ mẫu.
    const again = await openEditor(user)
    expect(within(again).getByRole('radio', { name: 'Xanh biển' })).toBeChecked()
    expect(names()).toEqual(['Sticker sao biển', 'Sticker vỏ sò'])
  })
})

describe('Dear Little Me: trang trí', () => {
  it('chưa có ảnh thì chưa có phần Hoàn thiện; có 1 ảnh thì hiện đủ 4 nút', async () => {
    base({})
    const { user } = renderRoute(PAGE)

    expect(await screen.findByText('Chọn ít nhất 1 ảnh để trang trí, xem trước và tải bưu thiếp.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Trang trí' })).not.toBeInTheDocument()

    await user.upload(screen.getByLabelText('Chọn ảnh hiện tại'), photo())

    expect(screen.getByRole('heading', { name: 'Hoàn thiện' })).toBeInTheDocument()
    for (const name of ['Trang trí', 'Xem trước bưu thiếp', 'Tải bưu thiếp PNG', 'Làm lại'])
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    expect(screen.getByText('Đang dùng 2 sticker, băng keo Xanh biển.')).toBeInTheDocument()
  })

  it('cửa sổ trang trí hiện đúng bưu thiếp; thêm sticker bằng cách bấm, dời bằng phím mũi tên, gỡ bằng Delete và ×', async () => {
    base({})
    mockCanvas()
    const { user } = renderRoute(PAGE)

    const dialog = await openEditor(user)
    expect(await within(dialog).findByRole('img', { name: 'Bưu thiếp đang trang trí' })).toHaveAttribute(
      'src',
      expect.stringMatching(/^blob:test\//),
    )

    await user.click(within(dialog).getByRole('button', { name: 'Thêm sticker cá ngựa' }))
    const seahorse = within(dialog).getByRole('button', { name: 'Sticker cá ngựa' })
    expect(names()).toHaveLength(3)
    expect(seahorse).toHaveAccessibleDescription(/Kéo sticker vào thiệp hoặc bấm để thêm/)
    const holder = seahorse.parentElement as HTMLElement
    const left = Number.parseFloat(holder.style.left)

    seahorse.focus()
    await user.keyboard('{ArrowRight}')
    expect(Number.parseFloat(holder.style.left)).toBeCloseTo(left + 2)

    await user.keyboard('{Delete}')
    expect(within(dialog).queryByRole('button', { name: 'Sticker cá ngựa' })).not.toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Gỡ sticker vỏ sò' }))
    expect(names()).toEqual(['Sticker sao biển'])

    await user.click(within(dialog).getByRole('button', { name: 'Xong' }))
    expect(screen.getByText('Đang dùng 1 sticker, băng keo Xanh biển.')).toBeInTheDocument()
  })

  it('kéo sticker từ khay thả vào đúng chỗ trên thiệp', async () => {
    base({})
    mockCanvas()
    const { user } = renderRoute(PAGE)

    const dialog = await openEditor(user)
    const stage = within(dialog).getByTestId('dlm-stage')
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 500, 550))
    const tray = within(dialog).getByRole('button', { name: 'Thêm sticker cá ngựa' })

    fireEvent.pointerDown(tray, { button: 0, clientX: 900, clientY: 300 })
    fireEvent.pointerMove(tray, { clientX: 700, clientY: 300 })
    fireEvent.pointerMove(tray, { clientX: 350, clientY: 325 })
    fireEvent.pointerUp(tray, { clientX: 350, clientY: 325 })
    // Trình duyệt bắn thêm click sau khi thả: không được thêm sticker thứ hai.
    fireEvent.click(tray)

    expect(names()).toEqual(['Sticker sao biển', 'Sticker vỏ sò', 'Sticker cá ngựa'])
    const holder = within(dialog).getByRole('button', { name: 'Sticker cá ngựa' }).parentElement as HTMLElement
    expect(holder.style.left).toBe('50%')
    expect(holder.style.top).toBe('50%')

    // Thả ra ngoài thiệp thì không dán.
    fireEvent.pointerDown(tray, { button: 0, clientX: 900, clientY: 300 })
    fireEvent.pointerMove(tray, { clientX: 950, clientY: 300 })
    fireEvent.pointerUp(tray, { clientX: 950, clientY: 300 })
    fireEvent.click(tray)
    expect(names()).toHaveLength(3)
  })

  it('bỏ hết trang trí, rồi trang trí mẫu dán lại bộ mặc định', async () => {
    base({})
    mockCanvas()
    const { user } = renderRoute(PAGE)

    const dialog = await openEditor(user)
    await user.click(within(dialog).getByRole('button', { name: 'Bỏ hết trang trí' }))
    expect(names()).toHaveLength(0)
    expect(within(dialog).getByRole('radio', { name: 'Không dán' })).toBeChecked()
    expect(within(dialog).getByRole('button', { name: 'Bỏ hết trang trí' })).toBeDisabled()

    await user.click(within(dialog).getByRole('button', { name: 'Trang trí mẫu' }))
    expect(names()).toHaveLength(2)
    expect(within(dialog).getByRole('radio', { name: 'Xanh biển' })).toBeChecked()
  })

  it('tối đa 12 sticker', async () => {
    base({})
    mockCanvas()
    const { user } = renderRoute(PAGE)

    const dialog = await openEditor(user)
    const fish = within(dialog).getByRole('button', { name: 'Thêm sticker cá' })
    for (let index = 0; index < 10; index += 1) await user.click(fish)

    expect(names()).toHaveLength(12)
    expect(fish).toBeDisabled()
    expect(within(dialog).getByText(/Đã đủ 12 sticker/)).toBeInTheDocument()
  })

  it('xem trước bưu thiếp rồi tải về từ bản xem trước', async () => {
    base({})
    const { canvases, load, save } = mockCanvas()
    const { user } = renderRoute(PAGE)

    await user.upload(await screen.findByLabelText('Chọn ảnh hiện tại'), photo())
    await user.click(screen.getByRole('button', { name: 'Xem trước bưu thiếp' }))

    const dialog = await screen.findByRole('dialog', { name: 'Xem trước bưu thiếp' })
    const image = await within(dialog).findByRole('img', { name: /Bưu thiếp Dear Little Me/ })
    expect(image).toHaveAttribute('src', expect.stringMatching(/^blob:test\//))
    expect(load.mock.calls.map(([src]) => src)).toEqual(['blob:test/1', SEA_ICONS.star, SEA_ICONS.shell])

    await user.click(within(dialog).getByRole('button', { name: 'Tải về PNG' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(Blob), 'dear-little-me.png'))
    // Tải về dùng lại ảnh đã vẽ để xem trước.
    expect(canvases).toHaveLength(1)

    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith(image.getAttribute('src'))
  })
})
