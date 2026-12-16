import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import * as download from '@/lib/download'
import * as images from '@/lib/image'
import { json, mockApi, profile, renderRoute } from '@/test/utils'

import type { Certificate } from './activities'

const me = () => json(200, { data: profile() })
const certificate: Certificate = {
  id: '00000000-0000-4000-8000-0000000000d1',
  activityType: 'BREATH',
  completedDate: '2026-12-15',
  createdAt: '2026-12-15T02:00:00Z',
}
const list = (items: Certificate[]) => () =>
  json(200, { data: items, meta: { page: 1, limit: 10, total: items.length } })

/** jsdom không vẽ canvas và không có URL.createObjectURL: giả lập đủ để chứng chỉ "vẽ" được. */
function mockCanvas() {
  const context = new Proxy(
    { measureText: () => ({ width: 1 }) },
    { get: (target, key) => (key in target ? target[key as 'measureText'] : () => {}), set: () => true },
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['png'])))
  URL.createObjectURL = vi.fn<(object: Blob | MediaSource) => string>(() => 'blob:chung-chi')
  URL.revokeObjectURL = vi.fn<(url: string) => void>()
  return {
    save: vi.spyOn(download, 'saveBlob').mockImplementation(() => {}),
    frame: vi.spyOn(images, 'loadImage').mockResolvedValue({} as never),
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Thư giãn và trò chơi', () => {
  it('hiện ba bài tập và dẫn sang trang Trò chơi', async () => {
    mockApi({ 'GET /me': me })
    renderRoute('/employee/relax')

    expect(await screen.findByRole('link', { name: /Thở chậm/ })).toHaveAttribute('href', '/employee/relax/breath')
    expect(screen.getByRole('link', { name: /Chứng chỉ của mình/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Mở Trò chơi' })).toHaveAttribute('href', '/employee/games')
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

  it('chỉ cho xác nhận khi đếm về 0, rồi chúc mừng và mở ngay chứng chỉ vừa nhận', async () => {
    mockCanvas()
    const { calls } = mockApi({
      'GET /me': me,
      'POST /relax/certificates': () => json(201, { data: certificate }),
      'GET /relax/certificates': list([certificate]),
    })
    const { router } = renderRoute('/employee/relax/breath')
    const start = await screen.findByRole('button', { name: 'Bắt đầu 1 phút' })
    const confirm = screen.getByRole('button', { name: 'Xác nhận hoàn thành' })
    expect(confirm).toBeDisabled()

    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    fireEvent.click(start)
    act(() => vi.advanceTimersByTime(59_000))
    expect(screen.getByRole('timer')).toHaveTextContent('00:01')
    expect(confirm).toBeDisabled()
    act(() => vi.advanceTimersByTime(1000))
    expect(confirm).toBeEnabled()
    vi.useRealTimers()

    fireEvent.click(confirm)
    const dialog = await screen.findByRole('dialog', { name: 'Chúc mừng! Bạn đã hoàn thành bài Thở chậm' })
    expect(router.state.location.pathname).toBe('/employee/certificates')
    expect(
      await within(dialog).findByRole('img', {
        name: 'Chứng chỉ Seahorses: hoàn thành bài Thở chậm, ngày 15/12/2026.',
      }),
    ).toHaveAttribute('src', 'blob:chung-chi')
    expect(screen.getByText('Hoàn thành ngày 15/12/2026')).toBeInTheDocument()

    // Đóng rồi thì bỏ state: tải lại trang không chúc mừng lần nữa.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(router.state.location.state).toBeNull()
    const sent = calls.find((call) => call.method === 'POST')
    expect(sent?.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await sent?.json()).toEqual({ activityType: 'BREATH' })
  })

  it('xóa chữ viết tự do khi dừng và khi rời trang', async () => {
    mockApi({ 'GET /me': me })
    const { router, user } = renderRoute('/employee/relax/writing')
    const paper = await screen.findByRole('textbox', { name: 'Trang giấy của bạn' })
    await user.type(paper, 'hôm nay mệt')
    await user.click(screen.getByRole('button', { name: 'Bắt đầu 1 phút' }))
    await user.click(screen.getByRole('button', { name: 'Dừng hoạt động' }))
    expect(paper).toHaveValue('')

    await user.type(paper, 'một dòng nữa')
    await act(() => router.navigate('/employee/relax'))
    await act(() => router.navigate('/employee/relax/writing'))
    expect(await screen.findByRole('textbox', { name: 'Trang giấy của bạn' })).toHaveValue('')
  })

  it('xem chứng chỉ ngay trên web, tải từ cửa sổ xem dùng lại ảnh đã vẽ', async () => {
    const { save, frame } = mockCanvas()
    mockApi({ 'GET /me': me, 'GET /relax/certificates': list([certificate]) })
    const { user } = renderRoute('/employee/certificates')

    await user.click(await screen.findByRole('button', { name: 'Xem chứng chỉ' }))
    const dialog = await screen.findByRole('dialog', { name: 'Chứng chỉ: Thở chậm' })
    expect(await within(dialog).findByRole('img', { name: /hoàn thành bài Thở chậm, ngày 15\/12\/2026/ })).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: 'Tải về PNG' }))
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.any(Blob), `seahorses-${certificate.id}-2026-12-15.png`),
    )
    expect(frame).toHaveBeenCalledOnce()
  })

  it('tải chứng chỉ PNG đúng tên và xóa sau khi xác nhận', async () => {
    let items = [certificate]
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
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(expect.any(Blob), `seahorses-${certificate.id}-2026-12-15.png`),
    )
    expect(frame).toHaveBeenCalledOnce()

    await user.click(screen.getByRole('button', { name: 'Xóa chứng chỉ' }))
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Xóa tất cả' }))
    expect(await screen.findByText('Chưa có chứng chỉ nào.')).toBeInTheDocument()
  })
})
