import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'

import { capturePointer } from '@/components/useTrayDrag'

/** Giữ chừng này (ms) thì bong bóng đầy. */
export const HOLD_MS = 900

/** Đồng hồ của thao tác giữ. Test thay `now` để không phải chờ thật. */
export const holdClock = { now: () => performance.now() }

type Options = {
  disabled: boolean
  /** Thả tay khi bong bóng đã đầy, hoặc kích hoạt bằng bàn phím / trình đọc màn hình. */
  onFull: () => void
  /** Thả tay quá sớm: bong bóng vỡ. */
  onShort: () => void
}

/**
 * Nút "giữ để thổi": giữ chuột hoặc ngón tay thì bong bóng phồng dần (`progress` 0..1), đủ
 * `HOLD_MS` rồi thả thì bong bóng bay lên. Enter, Space và trình đọc màn hình kích hoạt nút bằng
 * một cú "click" không có con trỏ (`detail = 0`), coi như giữ đủ.
 */
export function useHold({ disabled, onFull, onShort }: Options) {
  const [progress, setProgress] = useState(0)
  const start = useRef<number | null>(null)
  const frame = useRef(0)
  // Thả tay xong trình duyệt còn bắn một "click" vào chính nút này. Nếu nút vừa đổi sang bước
  // khác (đủ 3 bong bóng thì thành "Rắc dinh dưỡng"), cú click đó không được tính.
  const swallow = useRef(false)

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const tick = () => {
    if (start.current === null) return
    const value = Math.min(1, (holdClock.now() - start.current) / HOLD_MS)
    setProgress(value)
    if (value < 1) frame.current = requestAnimationFrame(tick)
  }

  const stop = () => {
    start.current = null
    cancelAnimationFrame(frame.current)
    setProgress(0)
  }

  return {
    progress,
    /** Đúng với cú click trình duyệt bắn ra ngay sau khi thả tay khỏi nút giữ. */
    swallowClick: () => swallow.current,
    handlers: {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (disabled || event.button !== 0) return
        capturePointer(event)
        start.current = holdClock.now()
        setProgress(0)
        frame.current = requestAnimationFrame(tick)
      },
      onPointerUp() {
        if (start.current === null) return
        const full = holdClock.now() - start.current >= HOLD_MS
        stop()
        swallow.current = true
        window.setTimeout(() => {
          swallow.current = false
        })
        if (full) onFull()
        else onShort()
      },
      onPointerCancel: stop,
      onClick(event: MouseEvent<HTMLButtonElement>) {
        if (!disabled && event.detail === 0) onFull()
      },
      // Giữ lâu trên điện thoại không mở menu chọn chữ.
      onContextMenu(event: MouseEvent<HTMLButtonElement>) {
        event.preventDefault()
      },
    },
  }
}
