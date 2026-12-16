import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SeaFireworks } from './SeaFireworks'

const layer = (container: HTMLElement) => container.firstElementChild as HTMLElement

afterEach(() => {
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate
})

describe('Pháo hoa cá ngựa', () => {
  it('bắn icon giấy cắt và kim tuyến, không nhận chuột, trình đọc màn hình bỏ qua, xong thì báo', () => {
    vi.useFakeTimers()
    const cancel = vi.fn<() => void>()
    HTMLElement.prototype.animate = vi.fn<HTMLElement['animate']>(() => ({ cancel }) as unknown as Animation)
    const onDone = vi.fn<() => void>()
    const { container, unmount } = render(<SeaFireworks onDone={onDone} />)

    expect(layer(container)).toHaveAttribute('aria-hidden', 'true')
    expect(layer(container)).toHaveClass('pointer-events-none')
    expect(layer(container).querySelectorAll('img').length).toBeGreaterThan(40)
    expect(layer(container).querySelectorAll('svg').length).toBeGreaterThan(10)
    expect(onDone).not.toHaveBeenCalled()
    vi.advanceTimersByTime(4000)
    expect(onDone).toHaveBeenCalledOnce()

    unmount()
    expect(cancel).toHaveBeenCalled()
  })

  it('không bắn khi người dùng chọn giảm chuyển động', () => {
    localStorage.setItem('ww-motion', 'reduce')
    HTMLElement.prototype.animate = vi.fn<HTMLElement['animate']>()
    const onDone = vi.fn<() => void>()
    const { container } = render(<SeaFireworks onDone={onDone} />)

    expect(layer(container).childElementCount).toBe(0)
    expect(HTMLElement.prototype.animate).not.toHaveBeenCalled()
    expect(onDone).toHaveBeenCalledOnce()
  })
})
