import { useEffect, useRef, useState } from 'react'

/** Bộ đếm giây tính theo mốc thời gian thực (không lệch khi tab chạy nền). */
export function useElapsedSeconds(durationSeconds: number, onComplete: () => void) {
  const [elapsed, setElapsed] = useState(0)
  const doneRef = useRef(false)
  const onCompleteRef = useRef(onComplete)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  useEffect(() => {
    doneRef.current = false
    const start = Date.now()
    const tick = () => {
      const next = Math.floor(Math.max(0, Date.now() - start) / 1000)
      if (next >= durationSeconds) {
        setElapsed(durationSeconds)
        if (!doneRef.current) {
          doneRef.current = true
          onCompleteRef.current()
        }
        return true
      }
      setElapsed((prev) => (prev === next ? prev : next))
      return false
    }
    const timer = window.setInterval(() => {
      if (tick()) window.clearInterval(timer)
    }, 200)
    return () => window.clearInterval(timer)
  }, [durationSeconds])

  return { elapsed, finished: elapsed >= durationSeconds }
}
