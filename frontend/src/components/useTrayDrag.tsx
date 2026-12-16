import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Kéo quá chừng này (px) mới tính là kéo món đồ ra khỏi khay, ít hơn là bấm. */
const DRAG_START = 6

type Options = {
  /** Cỡ bóng mờ đi theo con trỏ, tính lúc bắt đầu kéo (px). */
  size: () => number
  /** Con trỏ đang ở đâu trong lúc kéo, ví dụ để tự cuộn khung khi tới mép. */
  onMove?: (clientX: number, clientY: number) => void
  /** Thả ra sau khi đã kéo. */
  onDrop: (clientX: number, clientY: number) => void
  /** Bấm (chuột, chạm, Enter hoặc Space) mà không kéo. */
  onClick: () => void
}

/** Giữ con trỏ cho nút để vẫn nhận sự kiện khi kéo ra ngoài. jsdom không có con trỏ thật nên bỏ qua. */
export function capturePointer(event: PointerEvent<HTMLElement>) {
  try {
    event.currentTarget.setPointerCapture(event.pointerId)
  } catch {
    // Không giữ được thì vẫn kéo được trong phạm vi nút.
  }
}

/**
 * Kéo một món từ khay thả vào khung, hoặc bấm để thêm. Trả các handler gắn vào nút trong khay và
 * `ghost(content)`: bóng mờ đi theo con trỏ, vẽ ra `document.body` trong lúc kéo.
 */
export function useTrayDrag({ size, onMove, onDrop, onClick }: Options) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const dragged = useRef(false)
  const [ghost, setGhost] = useState<{ x: number; y: number; size: number } | null>(null)

  const stop = () => {
    start.current = null
    setGhost(null)
  }

  const handlers = {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0) return
      start.current = { x: event.clientX, y: event.clientY }
      dragged.current = false
      capturePointer(event)
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (!start.current) return
      const distance = Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y)
      if (!dragged.current && distance < DRAG_START) return
      dragged.current = true
      setGhost((old) => ({ x: event.clientX, y: event.clientY, size: old?.size ?? size() }))
      onMove?.(event.clientX, event.clientY)
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      if (start.current && dragged.current) onDrop(event.clientX, event.clientY)
      stop()
    },
    onPointerCancel() {
      dragged.current = false
      stop()
    },
    onClick() {
      // Vừa kéo xong thì không tính là bấm.
      if (dragged.current) {
        dragged.current = false
        return
      }
      onClick()
    },
  }

  const render = (content: ReactNode) =>
    ghost
      ? createPortal(
          <div
            aria-hidden
            className="pointer-events-none fixed z-[100] opacity-90"
            style={{
              left: ghost.x,
              top: ghost.y,
              width: ghost.size,
              height: ghost.size,
              transform: 'translate(-50%, -50%) rotate(-8deg)',
            }}
          >
            {content}
          </div>,
          document.body,
        )
      : null

  return { handlers, ghost: render, dragging: ghost !== null }
}
