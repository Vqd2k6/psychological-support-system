import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DemoAiNotice, DemoNotice } from '@/components/DemoNotice'

describe('DemoNotice', () => {
  it('nhắc chỉ dùng thông tin giả trên máy demo', () => {
    render(<DemoNotice shown />)
    expect(screen.getByRole('note')).toHaveTextContent('chỉ dùng thông tin giả')
  })

  it('không hiện ở bản build thường', () => {
    const { container } = render(<DemoNotice />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('DemoAiNotice', () => {
  it('nói rõ Google có thể lưu và đọc nội dung', () => {
    render(<DemoAiNotice shown />)
    expect(screen.getByRole('note')).toHaveTextContent('Google có thể lưu và đọc nội dung')
  })

  it('không hiện khi build không bật cờ', () => {
    const { container } = render(<DemoAiNotice />)
    expect(container).toBeEmptyDOMElement()
  })
})
