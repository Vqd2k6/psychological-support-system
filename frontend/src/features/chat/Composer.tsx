import { SendHorizontal } from 'lucide-react'
import { useId, type ReactNode, type Ref } from 'react'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

/** Giới hạn của backend (`SendChatMessageRequest.content`). */
export const MAX_MESSAGE_LENGTH = 2000

type Props = {
  value: string
  onChange: (value: string) => void
  onSend: () => void
  /** Khóa cả ô nhập (đang hiện khối SOS). */
  locked: boolean
  /** Cho phép bấm gửi (không bận, không phải chờ). */
  canSend: boolean
  /** Dòng trạng thái dưới ô nhập: đang trả lời, đếm ngược, tạm khóa. */
  status?: ReactNode
  textareaRef?: Ref<HTMLTextAreaElement>
}

/** Ô nhập tin. Enter xuống dòng, Ctrl/⌘ + Enter gửi. */
export function Composer({ value, onChange, onSend, locked, canSend, status, textareaRef }: Props) {
  const id = useId()
  const hintId = `${id}-hint`
  const sendable = canSend && !locked && value.trim() !== ''

  return (
    <form
      className="grid shrink-0 gap-2 border-t px-4 pt-2.5 pb-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (sendable) onSend()
      }}
    >
      <Label htmlFor={id}>Bạn muốn kể điều gì?</Label>
      <div className="flex items-end gap-3">
        <Textarea
          id={id}
          ref={textareaRef}
          value={value}
          disabled={locked}
          maxLength={MAX_MESSAGE_LENGTH}
          aria-describedby={hintId}
          className="max-h-36 min-h-14 bg-card"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              if (sendable) onSend()
            }
          }}
        />
        <Button type="submit" size="lg" disabled={!sendable}>
          <SendHorizontal aria-hidden />
          Gửi
        </Button>
      </div>
      <div id={hintId} className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
        <span role="status">{status}</span>
        <span>
          {value.length}/{MAX_MESSAGE_LENGTH} ký tự · Ctrl + Enter để gửi
        </span>
      </div>
    </form>
  )
}
