import { useSyncExternalStore } from 'react'

/** Tắt hiệu ứng chuyển động (đung đưa, bong bóng, lắc...) ngay cả khi hệ điều hành chưa bật "giảm chuyển động". */
const STORAGE_KEY = 'ww-motion'
const REDUCE_QUERY = '(prefers-reduced-motion: reduce)'

const listeners = new Set<() => void>()

function storedReduce(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'reduce'
  } catch {
    return false
  }
}

/** Đúng khi cần giảm chuyển động: người dùng chọn trong Cài đặt, hoặc hệ điều hành yêu cầu. */
export function motionReduced(): boolean {
  return storedReduce() || Boolean(window.matchMedia?.(REDUCE_QUERY).matches)
}

/** Gọi trước khi render để hiệu ứng không chạy thoáng qua lúc mở trang. */
export function applyStoredMotion(): void {
  if (storedReduce()) document.documentElement.dataset.motion = 'reduce'
  else delete document.documentElement.dataset.motion
}

/** Bật hoặc tắt lựa chọn riêng của người dùng. Thiết lập của hệ điều hành vẫn được tôn trọng. */
export function setReduceMotion(reduce: boolean): void {
  try {
    if (reduce) localStorage.setItem(STORAGE_KEY, 'reduce')
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Trình duyệt chặn lưu trữ: vẫn đổi được trong lần mở này.
  }
  if (reduce) document.documentElement.dataset.motion = 'reduce'
  else delete document.documentElement.dataset.motion
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const media = window.matchMedia?.(REDUCE_QUERY)
  media?.addEventListener('change', listener)
  return () => {
    listeners.delete(listener)
    media?.removeEventListener('change', listener)
  }
}

/** Lựa chọn riêng trong Cài đặt (không tính hệ điều hành), để hiện trạng thái công tắc. */
export function useReduceMotionChoice(): boolean {
  return useSyncExternalStore(subscribe, storedReduce, () => false)
}

/** Có cần giảm chuyển động không, tính cả hệ điều hành. Dùng cho hiệu ứng viết bằng JavaScript. */
export function useMotionReduced(): boolean {
  return useSyncExternalStore(subscribe, motionReduced, () => false)
}
