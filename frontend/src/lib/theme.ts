import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

/** Lựa chọn sáng/tối và giảm chuyển động (src/lib/motion.ts) là hai dữ liệu duy nhất giao diện lưu trong trình duyệt. */
const STORAGE_KEY = 'ww-theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'

const listeners = new Set<() => void>()

function stored(): Theme | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

function system(): Theme {
  return window.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light'
}

export function currentTheme(): Theme {
  return stored() ?? system()
}

/** Gọi trước khi render để không nháy màu khi người dùng đã chọn tay. */
export function applyStoredTheme(): void {
  const theme = stored()
  if (theme) document.documentElement.dataset.theme = theme
  else delete document.documentElement.dataset.theme
}

export function setTheme(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Trình duyệt chặn lưu trữ: vẫn đổi được trong lần mở này.
  }
  document.documentElement.dataset.theme = theme
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const media = window.matchMedia?.(DARK_QUERY)
  media?.addEventListener('change', listener)
  return () => {
    listeners.delete(listener)
    media?.removeEventListener('change', listener)
  }
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, currentTheme, () => 'light')
}
