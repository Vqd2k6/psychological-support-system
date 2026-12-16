import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { SosBlock } from '@/features/support/SosPanel'
import { api, newIdempotencyKey } from '@/lib/api/client'
import { toApiError } from '@/lib/api/errors'
import type { components } from '@/lib/api/schema'
import { readSse } from '@/lib/api/sse'

import { chatKeys, type ChatSessionDetail } from './queries'

type Schemas = components['schemas']
export type ReplyFailure = Schemas['SseReplyFailed']
export type SosResult = Schemas['SseSosConfirmationResult']['state']

/** Tin nhân viên gửi đi, cùng khóa `Idempotency-Key` của nó (gửi lại cùng khóa là cách thử lại). */
export interface Outgoing {
  key: string
  content: string
}

export interface LiveChat {
  sessionId: string | null
  /** Tin vừa gửi, chưa có trong dữ liệu tải từ server. */
  outgoing: Outgoing | null
  /** Câu trả lời đang hiện dần; `null` khi không có. */
  reply: string | null
  /** Khối SOS của lần gửi này (FR-EMP-04); còn tới khi nhân viên bấm "Tiếp tục khi bạn thấy an toàn". */
  sos: { block: SosBlock; result: SosResult | null } | null
  /** `reply_failed`: AI lỗi hoặc bị nhà cung cấp chặn; "Thử lại" gửi lại đúng tin này. */
  failure: { outgoing: Outgoing; info: ReplyFailure } | null
  /** Id các tin đã có trước lần gửi, để nhận ra tin mới khi dữ liệu tải lại về. */
  knownIds: ReadonlySet<string>
  streaming: boolean
}

export type SendResult = { ok: true } | { ok: false; error: unknown }

export const IDLE_CHAT: LiveChat = {
  sessionId: null,
  outgoing: null,
  reply: null,
  sos: null,
  failure: null,
  knownIds: new Set(),
  streaming: false,
}

/**
 * Gửi tin và đọc luồng SSE của `POST /chat/sessions/{id}/messages`.
 *
 * Backend chạy việc trả lời và xác nhận SOS ở nền, tách khỏi kết nối: rời trang hay đứt mạng
 * thì câu trả lời vẫn được lưu và ca SOS vẫn chạy. Vì vậy khi luồng kết thúc (bằng cách nào cũng vậy)
 * hook chỉ cần tải lại phiên; nếu backend còn bận thì `sessionQuery` tự hỏi lại.
 */
export function useChatStream(sessionId: string | undefined) {
  const queryClient = useQueryClient()
  const [live, setLive] = useState<LiveChat>(IDLE_CHAT)
  const owner = useRef<{ sessionId: string; controller: AbortController } | null>(null)

  // Đổi sang phiên khác: ngắt luồng cũ. Phiên vừa tạo (chưa có id -> có id) thì giữ nguyên.
  useEffect(() => {
    if (owner.current && owner.current.sessionId !== sessionId) {
      owner.current.controller.abort()
      owner.current = null
    }
  }, [sessionId])

  useEffect(() => {
    const current = owner
    return () => current.current?.controller.abort()
  }, [])

  const send = useCallback(
    async (targetId: string, content: string, retryOf?: Outgoing): Promise<SendResult> => {
      owner.current?.controller.abort()
      const controller = new AbortController()
      owner.current = { sessionId: targetId, controller }
      const update = (change: (previous: LiveChat) => LiveChat) => {
        if (owner.current?.controller === controller) setLive(change)
      }

      const outgoing = retryOf ?? { key: newIdempotencyKey(), content }
      const detail = queryClient.getQueryData<ChatSessionDetail>(chatKeys.session(targetId))
      const previousFailure = live.sessionId === targetId ? live.failure : null
      setLive({
        ...IDLE_CHAT,
        sessionId: targetId,
        // Thử lại thì tin đã nằm trong phiên, không vẽ thêm bong bóng.
        outgoing: retryOf ? null : outgoing,
        reply: '',
        knownIds: new Set(detail?.messages.map((message) => message.id)),
        streaming: true,
      })

      let body: ReadableStream<Uint8Array>
      try {
        const result = await api.POST('/chat/sessions/{id}/messages', {
          params: { path: { id: targetId }, header: { 'Idempotency-Key': outgoing.key } },
          body: { content: outgoing.content },
          parseAs: 'stream',
          signal: controller.signal,
        })
        if (!result.response.ok || !result.data) {
          update(() => ({ ...IDLE_CHAT, sessionId: targetId, failure: previousFailure }))
          return { ok: false, error: toApiError(result.error, result.response) }
        }
        body = result.data
      } catch (error) {
        update(() => ({ ...IDLE_CHAT, sessionId: targetId, failure: previousFailure }))
        return { ok: false, error }
      }

      void (async () => {
        try {
          for await (const { event, data } of readSse(body)) {
            if (event === 'message_delta') {
              const { delta } = data as Schemas['SseMessageDelta']
              update((previous) => ({ ...previous, reply: (previous.reply ?? '') + delta }))
            } else if (event === 'sos_triggered') {
              const block = data as Schemas['SseSosTriggered']
              update((previous) => ({ ...previous, reply: null, sos: { block, result: null } }))
            } else if (event === 'sos_confirmation_result') {
              const { state } = data as Schemas['SseSosConfirmationResult']
              update((previous) => (previous.sos ? { ...previous, sos: { ...previous.sos, result: state } } : previous))
            } else if (event === 'reply_failed') {
              const info = data as ReplyFailure
              update((previous) => ({ ...previous, reply: null, failure: { outgoing, info } }))
            }
            // `message_done`: không cần làm gì riêng, phần tải lại bên dưới lấy câu trả lời đã lưu.
          }
        } catch {
          // Đứt mạng hoặc bị hủy giữa chừng: câu trả lời vẫn được lưu ở server, tải lại bên dưới.
        }
        if (owner.current?.controller !== controller) return
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: chatKeys.session(targetId) }),
          queryClient.invalidateQueries({ queryKey: chatKeys.sessions }),
        ])
        update((previous) => ({ ...previous, outgoing: null, reply: null, streaming: false }))
      })()

      return { ok: true }
    },
    [queryClient, live.sessionId, live.failure],
  )

  const retry = useCallback(async (): Promise<SendResult | null> => {
    if (!live.failure || !live.sessionId) return null
    return send(live.sessionId, live.failure.outgoing.content, live.failure.outgoing)
  }, [live.failure, live.sessionId, send])

  const acknowledgeSos = useCallback(() => setLive((previous) => ({ ...previous, sos: null })), [])

  return { live: live.sessionId === (sessionId ?? null) ? live : IDLE_CHAT, send, retry, acknowledgeSos }
}
