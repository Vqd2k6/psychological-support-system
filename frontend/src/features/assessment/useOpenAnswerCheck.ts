import { useRef, useState } from 'react'

import type { SosBlock } from '@/features/support/SosPanel'
import { api } from '@/lib/api/client'
import { ApiError, unwrap } from '@/lib/api/errors'

export type Position = 1 | 2

const BUSY_NOTICE =
  'Hệ thống đang bận nên chưa kiểm tra được câu trả lời. Bạn cứ làm tiếp, câu trả lời sẽ được kiểm tra lại khi nộp bài.'
const OFFLINE_NOTICE =
  'Chưa kiểm tra được câu trả lời lúc này. Bạn cứ làm tiếp, câu trả lời sẽ được kiểm tra lại khi nộp bài.'

/**
 * Kiểm câu mở khi nhân viên rời ô nhập (D40): `PUT /assessments/open-answers/{position}`.
 * Không dính Nhóm 1 thì backend không lưu gì; dính thì backend giữ nháp mã hóa và chạy SOS ngay.
 *
 * Chỉ gọi khi có chữ và chữ đã đổi so với lần kiểm trước, vì mỗi lần gọi tính vào hạn mức chung với chat.
 * Lỗi (429, mất mạng) không chặn nhân viên làm tiếp: lúc nộp bài backend lọc lại cả hai câu.
 */
export function useOpenAnswerCheck(onSos: (block: SosBlock | undefined) => void) {
  const checked = useRef<Record<Position, string | null>>({ 1: null, 2: null })
  const inflight = useRef(new Map<string, Promise<boolean>>())
  const [notice, setNotice] = useState<string | null>(null)

  /** Trả `true` nếu câu này kích hoạt SOS. */
  function check(position: Position, raw: string): Promise<boolean> {
    const answer = raw.trim()
    if (!answer || checked.current[position] === answer) return Promise.resolve(false)
    const key = `${position}:${answer}`
    const running = inflight.current.get(key)
    if (running) return running

    const promise = (async () => {
      try {
        const result = unwrap(
          await api.PUT('/assessments/open-answers/{position}', { params: { path: { position } }, body: { answer } }),
        ).data
        checked.current[position] = answer
        setNotice(null)
        if (result.sosTriggered) onSos(result.sos)
        return result.sosTriggered
      } catch (error) {
        setNotice(error instanceof ApiError && error.status === 429 ? BUSY_NOTICE : OFFLINE_NOTICE)
        return false
      } finally {
        inflight.current.delete(key)
      }
    })()
    inflight.current.set(key, promise)
    return promise
  }

  return { check, notice }
}
