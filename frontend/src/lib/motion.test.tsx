import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { applyStoredMotion, setReduceMotion, useMotionReduced, useReduceMotionChoice } from './motion'

describe('Giảm chuyển động', () => {
  it('bật công tắc thì ghi data-motion, nhớ lựa chọn và báo cho component', () => {
    const choice = renderHook(() => useReduceMotionChoice())
    const reduced = renderHook(() => useMotionReduced())

    act(() => setReduceMotion(true))

    expect(document.documentElement.dataset.motion).toBe('reduce')
    expect(localStorage.getItem('ww-motion')).toBe('reduce')
    expect(choice.result.current).toBe(true)
    expect(reduced.result.current).toBe(true)

    act(() => setReduceMotion(false))

    expect(document.documentElement.dataset.motion).toBeUndefined()
    expect(localStorage.getItem('ww-motion')).toBeNull()
    expect(choice.result.current).toBe(false)
  })

  it('mở trang thì áp lại lựa chọn đã lưu', () => {
    applyStoredMotion()
    expect(document.documentElement.dataset.motion).toBeUndefined()

    localStorage.setItem('ww-motion', 'reduce')
    applyStoredMotion()
    expect(document.documentElement.dataset.motion).toBe('reduce')
  })
})
