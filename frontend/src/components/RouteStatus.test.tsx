import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'

import { RouteError } from '@/components/RouteStatus'

function renderFailingRoute(error: Error) {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        errorElement: <RouteError />,
        lazy: () => Promise.reject(error),
      },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
}

describe('RouteError', () => {
  it('báo có bản mới khi tab cũ không tải được mã của trang', async () => {
    renderFailingRoute(new TypeError('Failed to fetch dynamically imported module: /assets/ChatPage-old.js'))
    expect(await screen.findByRole('heading', { name: 'Seahorses vừa được cập nhật' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tải lại trang' })).toBeInTheDocument()
  })

  it('giữ câu báo chung cho lỗi khác, không lộ chi tiết kỹ thuật', async () => {
    renderFailingRoute(new Error('sql: connection refused'))
    expect(await screen.findByRole('heading', { name: 'Đã có lỗi xảy ra' })).toBeInTheDocument()
    expect(screen.queryByText(/sql/)).not.toBeInTheDocument()
  })
})
