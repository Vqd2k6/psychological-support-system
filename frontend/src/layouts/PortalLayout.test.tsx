import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { admin, page } from '@/test/fixtures/admin'
import { json, mockApi, profile, renderRoute } from '@/test/utils'

const employee = () => json(200, { data: profile() })
const adminConfig = { 'GET /me': admin, 'GET /admin/banned-keywords': () => page([]) }

function sidebar() {
  return document.getElementById('portal-sidebar') as HTMLElement
}

describe('Khung cổng: header một hàng, thanh bên trái', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('thanh bên có đủ mục của cổng và đánh dấu trang đang mở', async () => {
    mockApi(adminConfig)
    renderRoute('/admin/config')

    await screen.findByRole('button', { name: 'Thu gọn thanh điều hướng' })
    const current = within(sidebar()).getByRole('link', { name: 'Cấu hình' })
    expect(current).toHaveAttribute('aria-current', 'page')
    expect(within(sidebar()).getAllByRole('link')).toHaveLength(7)
    expect(within(sidebar()).getByRole('link', { name: 'Nhân sự' })).not.toHaveAttribute('aria-current')
  })

  it('thu gọn thanh bên chỉ còn icon, nhớ lựa chọn khi mở lại', async () => {
    mockApi(adminConfig)
    const { user } = renderRoute('/admin/config')

    const toggle = await screen.findByRole('button', { name: 'Thu gọn thanh điều hướng' })
    // Nút nằm ở đầu thanh bên, không còn trên Header.
    expect(sidebar()).toContainElement(toggle)
    expect(
      within(screen.getByRole('banner')).queryByRole('button', { name: /thanh điều hướng/ }),
    ).not.toBeInTheDocument()
    // Đang mở rộng: nhãn đã hiện nên không có tooltip.
    within(sidebar()).getByRole('link', { name: 'Nhân sự' }).focus()
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(toggle).toHaveAttribute('aria-controls', 'portal-sidebar')
    expect(sidebar()).toHaveAttribute('data-collapsed', 'false')

    await user.click(toggle)
    const reopen = screen.getByRole('button', { name: 'Mở rộng thanh điều hướng' })
    expect(reopen).toHaveAttribute('aria-expanded', 'false')
    expect(sidebar()).toHaveAttribute('data-collapsed', 'true')
    expect(localStorage.getItem('ww-sidebar')).toBe('collapsed')
    // Nhãn vẫn còn cho trình đọc màn hình; rê chuột hoặc Tab vào icon thì hiện tooltip tên tính năng.
    const link = within(sidebar()).getByRole('link', { name: 'Nhân sự' })
    // Tooltip bọc link nhưng lớp của link vẫn là ô vuông 44 px (không bị gộp hỏng).
    expect(link).toHaveClass('h-11', 'w-11')
    link.focus()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Nhân sự')
    await user.hover(reopen)
    await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Mở rộng thanh điều hướng'))

    cleanup()
    mockApi(adminConfig)
    renderRoute('/admin/config')
    expect(await screen.findByRole('button', { name: 'Mở rộng thanh điều hướng' })).toBeInTheDocument()
    expect(sidebar()).toHaveAttribute('data-collapsed', 'true')
  })

  it('trên điện thoại, cổng không có thanh dưới mở ngăn kéo điều hướng và đóng khi chọn mục', async () => {
    mockApi(adminConfig)
    const { user, router } = renderRoute('/admin/config')

    await user.click(await screen.findByRole('button', { name: 'Mở menu điều hướng' }))
    const drawer = await screen.findByRole('dialog', { name: 'Điều hướng' })
    await user.click(within(drawer).getByRole('link', { name: 'Nhân sự' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/users'))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Điều hướng' })).not.toBeInTheDocument())
  })

  it('cổng Nhân viên dùng thanh dưới thay cho ngăn kéo, Trang chủ không còn thẻ Tâm lý viên', async () => {
    mockApi({ 'GET /me': employee })
    renderRoute('/employee')

    expect(await screen.findByRole('heading', { name: /Chào Nguyễn An/ })).toBeInTheDocument()
    expect(within(sidebar()).getByRole('link', { name: 'Trang chủ' })).toHaveAttribute('aria-current', 'page')
    expect(within(sidebar()).getAllByRole('link')).toHaveLength(5)
    // "Trò chuyện" là bài tự đánh giá; chat AI đang ẩn.
    expect(within(sidebar()).getByRole('link', { name: 'Trò chuyện' })).toHaveAttribute('href', '/employee/assessment')
    expect(screen.queryByRole('link', { name: 'Trợ lý AI' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mở menu điều hướng' })).not.toBeInTheDocument()
    expect(screen.queryByText('Tâm lý viên của bạn')).not.toBeInTheDocument()
  })

  it('bật lại chat AI thì có thêm mục "Trợ lý AI", không trùng tên với "Trò chuyện"', async () => {
    vi.stubEnv('VITE_AI_CHAT', '1')
    mockApi({ 'GET /me': employee })
    renderRoute('/employee')

    await screen.findByRole('heading', { name: /Chào Nguyễn An/ })
    expect(within(sidebar()).getAllByRole('link')).toHaveLength(6)
    expect(within(sidebar()).getByRole('link', { name: 'Trợ lý AI' })).toHaveAttribute('href', '/employee/chat')
    expect(within(sidebar()).getByRole('link', { name: 'Trò chuyện' })).toHaveAttribute('href', '/employee/assessment')
  })
})
