import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Heart } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { TextareaField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import { api, newIdempotencyKey } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import { cn } from 'cn'

import { ReportDialog, SafetyDialog } from './Dialogs'
import { formError, isSafetyStop } from './errors'
import { labelOf, MAX_TEXT, type FlowerType } from './flowers'
import { gardenKeys } from './queries'
import { ReefFlower } from './ReefArt'

/** Những gì thẻ cần: bông vừa hái (GardenFlower) hoặc bông trong giỏ (MyPick). */
export type CardFlower = {
  id: string
  flowerType: FlowerType
  content: string
  heartCount: number
  likedByMe: boolean
  repliedByMe: boolean
  isSeed?: boolean
  sampleReply?: string | null
}

function ReplyForm({ flower, onSent }: { flower: CardFlower; onSent: () => void }) {
  const [text, setText] = useState('')
  const [safety, setSafety] = useState(false)
  const queryClient = useQueryClient()
  const reply = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/games/secret-garden/flowers/{id}/replies', {
          params: { path: { id: flower.id }, header: { 'Idempotency-Key': newIdempotencyKey() } },
          body: { content: text.trim() },
        }),
      ),
    onSuccess: async () => {
      setText('')
      toast.success('Lời đáp đã bay tới người trồng hoa.')
      onSent()
      await queryClient.invalidateQueries({ queryKey: gardenKeys.stats })
      await queryClient.invalidateQueries({ queryKey: gardenKeys.inbox })
    },
    onError: (error) => {
      if (isSafetyStop(error)) setSafety(true)
    },
  })

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (text.trim()) reply.mutate()
      }}
    >
      <TextareaField
        label="Lời đáp ẩn danh"
        value={text}
        maxLength={MAX_TEXT}
        rows={3}
        required
        onChange={(event) => setText(event.target.value)}
        hint={`${text.length}/${MAX_TEXT} ký tự. Mỗi bông hoa chỉ gửi được một lời đáp.`}
      />
      {formError(reply.error) ? <FormError>{formError(reply.error)}</FormError> : null}
      <Button type="submit" className="min-h-11 w-fit" disabled={reply.isPending || !text.trim()}>
        Gửi lời đáp
      </Button>
      <SafetyDialog open={safety} onOpenChange={setSafety} />
    </form>
  )
}

/** Một bông hoa đã hái: lời nhắn, thả tim, gửi lời đáp, báo cáo. Hoa mầm chỉ để đọc. */
export function FlowerCard({
  flower: initial,
  canReport,
  onReported,
  className,
}: {
  flower: CardFlower
  canReport: boolean
  onReported: () => void
  className?: string
}) {
  const [flower, setFlower] = useState(initial)
  const [replying, setReplying] = useState(false)
  const queryClient = useQueryClient()
  const heart = useMutation({
    mutationFn: async (on: boolean) => {
      const options = { params: { path: { id: flower.id } } }
      const path = '/games/secret-garden/flowers/{id}/heart' as const
      return unwrap(on ? await api.PUT(path, options) : await api.DELETE(path, options)).data
    },
    onSuccess: async (data) => {
      setFlower((old) => ({ ...old, ...data }))
      await queryClient.invalidateQueries({ queryKey: gardenKeys.picks })
    },
  })

  return (
    <article className={cn('grid gap-4', className)} aria-label={`Bông ${labelOf(flower.flowerType)}`}>
      <div className="flex items-start gap-4">
        <ReefFlower type={flower.flowerType} className="w-20 shrink-0 sm:w-24" />
        <div className="grid gap-1">
          <p className="text-sm font-semibold text-muted-foreground">{labelOf(flower.flowerType)}</p>
          <p className="text-lg leading-relaxed whitespace-pre-line">{flower.content}</p>
        </div>
      </div>
      {flower.isSeed ? (
        <p className="rounded-lg bg-secondary p-3 text-sm text-secondary-foreground">
          Hoa mầm của khu vườn · Lời đáp mẫu: “{flower.sampleReply}”
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            className="min-h-11"
            aria-pressed={flower.likedByMe}
            disabled={heart.isPending}
            onClick={() => heart.mutate(!flower.likedByMe)}
          >
            <Heart aria-hidden className={cn(flower.likedByMe && 'fill-sos text-sos')} />
            {flower.likedByMe ? 'Bỏ tim' : 'Thả tim'} · {flower.heartCount}
          </Button>
          {flower.repliedByMe ? (
            <span className="text-sm text-muted-foreground">Bạn đã gửi lời đáp</span>
          ) : (
            <Button
              variant="outline"
              className="min-h-11"
              aria-expanded={replying}
              onClick={() => setReplying(!replying)}
            >
              Viết lời đáp
            </Button>
          )}
          <ReportDialog target="FLOWER" targetId={flower.id} canReport={canReport} onReported={onReported} />
        </div>
      )}
      {heart.error ? <FormError>{errorMessage(heart.error)}</FormError> : null}
      {replying && !flower.isSeed && !flower.repliedByMe ? (
        <ReplyForm
          flower={flower}
          onSent={() => {
            setReplying(false)
            setFlower((old) => ({ ...old, repliedByMe: true }))
            void queryClient.invalidateQueries({ queryKey: gardenKeys.picks })
          }}
        />
      ) : null}
    </article>
  )
}
