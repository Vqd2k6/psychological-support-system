import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { applyStoredTheme, setTheme, useTheme } from './theme'

describe('Sáng/tối', () => {
  it('chọn tay thì ghi data-theme, nhớ lựa chọn và báo cho component', () => {
    const { result } = renderHook(() => useTheme())

    act(() => setTheme('dark'))

    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('ww-theme')).toBe('dark')
    expect(result.current).toBe('dark')
  })

  it('chưa chọn thì để CSS theo hệ điều hành', () => {
    applyStoredTheme()
    expect(document.documentElement.dataset.theme).toBeUndefined()

    localStorage.setItem('ww-theme', 'light')
    applyStoredTheme()
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
