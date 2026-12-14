import { useEffect, useState } from 'react'

/** Đếm ngược theo mốc kết thúc, nên tab chạy nền bị chậm cũng không lệch giờ. */
export function useCountdown(seconds: number) {
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [left, setLeft] = useState(seconds)

  useEffect(() => {
    if (endsAt === null) return
    const tick = () => setLeft(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)))
    const timer = setInterval(tick, 250)
    return () => clearInterval(timer)
  }, [endsAt])

  return {
    left,
    running: endsAt !== null && left > 0,
    done: left === 0,
    start() {
      setLeft(seconds)
      setEndsAt(Date.now() + seconds * 1000)
    },
    stop() {
      setEndsAt(null)
      setLeft(seconds)
    },
  }
}

export function formatCountdown(seconds: number): string {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}
