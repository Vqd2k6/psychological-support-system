import { cn } from 'cn'
import type { ReactNode } from 'react'

type Props = {
  /** Tin của nhân viên: nằm bên phải. */
  mine: boolean
  /** Người gửi ghi trên đầu bong bóng. */
  author: string
  /** Tin dính từ khóa Nhóm 1: viền đỏ để Tâm lý viên thấy ngay. */
  flagged?: boolean
  children: ReactNode
}

/** Một bong bóng tin nhắn, dùng chung cho màn chat của nhân viên và màn đọc của Tâm lý viên. */
export function MessageBubble({ mine, author, flagged = false, children }: Props) {
  return (
    <div
      className={cn(
        'w-fit max-w-[90%] rounded-2xl px-4 py-3 whitespace-pre-wrap [overflow-wrap:anywhere]',
        // Bong bóng giấy: mép dày phía dưới như thẻ giấy cắt của Seahorses.
        'shadow-[0_2px_0_0_var(--border)]',
        mine ? 'ml-auto bg-secondary text-secondary-foreground' : 'bg-muted text-foreground',
        flagged && 'border-2 border-sos',
      )}
    >
      <span className="mb-1 block text-xs text-muted-foreground">
        {author}
        {flagged ? <span className="font-semibold text-sos"> · Khớp từ khóa nguy hiểm</span> : null}
      </span>
      {children}
    </div>
  )
}
