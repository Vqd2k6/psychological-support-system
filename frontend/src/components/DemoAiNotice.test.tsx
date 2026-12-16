import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DemoAiNotice } from '@/components/DemoAiNotice'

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
