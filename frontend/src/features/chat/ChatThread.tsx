import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'

import { MessageBubble } from './MessageBubble'
import type { ChatMessage } from './queries'
import type { LiveChat } from './useChatStream'

function Bubble({ mine, children }: { mine: boolean; children: ReactNode }) {
  return (
    <MessageBubble mine={mine} author={mine ? 'Bạn' : 'Trợ lý Seahorses'}>
      {children}
    </MessageBubble>
  )
}

type Props = {
  messages: ChatMessage[]
  live: LiveChat
  /** Ẩn dòng nhắc hỗ trợ dưới tin dính Nhóm 1 khi khối SOS đầy đủ đang hiện. */
  hideSosNotes: boolean
  /** Vẽ trước tin nhắn, ví dụ các câu gợi ý mở đầu. */
  before?: ReactNode
  /**
   * Vẽ sau tin nhắn, trong cùng vùng cuộn: khối SOS, lỗi AI, báo đủ lượt. Để trong vùng cuộn thì
   * khung chat cao cố định cũng không cắt mất số đường dây nóng trên màn hình thấp.
   */
  children?: ReactNode
}

/**
 * Vùng hội thoại. Tin đã lưu nằm trong `role="log"` nên trình đọc màn hình đọc khi có tin mới;
 * chữ AI đang hiện dần nằm ngoài vùng đó để không bị đọc từng mẩu.
 */
export function ChatThread({ messages, live, hideSosNotes, before, children }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  // Tin mới tải về (không có trước lần gửi) thay chỗ cho bản đang hiện tạm, tránh hiện hai lần.
  const fresh = messages.filter((message) => !live.knownIds.has(message.id))
  const outgoing = live.outgoing && !fresh.some((message) => message.sender === 'EMPLOYEE') ? live.outgoing : null
  const reply = live.reply !== null && !fresh.some((message) => message.sender === 'AI') ? live.reply : null

  // Cuộn xuống cuối khi nội dung đổi (tin mới, chữ AI hiện thêm), không cuộn khi chỉ vẽ lại.
  const contentKey = `${messages.length}:${outgoing?.key ?? ''}:${reply?.length ?? -1}`
  useEffect(() => {
    const element = scroller.current
    if (element && contentKey) element.scrollTop = element.scrollHeight
  }, [contentKey])

  return (
    <div
      ref={scroller}
      role="region"
      aria-label="Nội dung cuộc trò chuyện"
      tabIndex={0}
      className="max-h-[60dvh] min-h-40 overflow-y-auto px-4 py-3 md:max-h-none md:min-h-0 md:flex-1"
    >
      {before}
      <div role="log" aria-label="Tin nhắn" className="grid gap-3">
        {messages.map((message) => (
          <div key={message.id} className="grid gap-1">
            <Bubble mine={message.sender === 'EMPLOYEE'}>{message.content}</Bubble>
            {message.triggeredSos && !hideSosNotes ? (
              <p className="ml-auto max-w-[90%] text-sm">
                Bạn có thể gọi hỗ trợ trực tiếp bất cứ lúc nào:{' '}
                <Link to="/support" className="font-semibold text-sos underline underline-offset-4">
                  Hỗ trợ khẩn cấp
                </Link>
              </p>
            ) : null}
          </div>
        ))}
      </div>
      {outgoing ? (
        <div className="mt-3">
          <Bubble mine>{outgoing.content}</Bubble>
        </div>
      ) : null}
      {reply !== null ? (
        <div className="mt-3" aria-busy="true">
          <Bubble mine={false}>
            {reply || <span className="text-muted-foreground">Trợ lý đang soạn câu trả lời…</span>}
          </Bubble>
        </div>
      ) : null}
      {children}
    </div>
  )
}
