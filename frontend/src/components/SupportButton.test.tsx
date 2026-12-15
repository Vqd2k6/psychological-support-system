import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'

import { SupportButton } from '@/components/SupportButton'

describe('SupportButton', () => {
  it('giữ tên "Hỗ trợ ngay" cho trình đọc màn hình kể cả khi màn hẹp chỉ hiện "Hỗ trợ"', () => {
    render(
      <MemoryRouter>
        <SupportButton />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Hỗ trợ ngay' })).toHaveAttribute('href', '/support')
  })
})
