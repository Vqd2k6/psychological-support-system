import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Heart, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { TextareaField } from '@/components/FormField'
import { Loading } from '@/components/RouteStatus'
import { Button } from '@/components/ui/button'
import { api, newIdempotencyKey } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import { cn } from 'cn'

import { ReportDialog, SafetyDialog } from './Dialogs'
import { formError, isSafetyStop } from './errors'
import { labelOf, MAX_TEXT, type PickedFlower } from './flowers'
import { gardenKeys } from './queries'
import { ReefFlower } from './ReefArt'

type Round = { count: number; after: string | undefined }

function ReplyForm({ flower, onSent }: { flower: PickedFlower; onSent: () => void }) {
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

/** Hái ngẫu nhiên một bông hoa của đồng nghiệp: thả tim, gửi lời đáp, hái bông khác, báo cáo. */
export function PickView({ canReport }: { canReport: boolean }) {
  const [round, setRound] = useState<Round>({ count: 0, after: undefined })
  const [replying, setReplying] = useState(false)
  const queryClient = useQueryClient()
  // Ngoài nhóm `garden`: làm mới số liệu sau khi đáp hay báo cáo không được đổi bông đang xem.
  const key = ['garden-pick', round.count] as const
  const { data: flower, error } = useQuery({
    queryKey: key,
    queryFn: async () =>
      unwrap(
        await api.GET('/games/secret-garden/flowers/random', {
          params: { query: round.after ? { after: round.after } : {} },
        }),
      ).data,
    staleTime: Infinity,
    gcTime: 0,
  })
  const heart = useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }) => {
      const options = { params: { path: { id } } }
      const path = '/games/secret-garden/flowers/{id}/heart' as const
      return unwrap(on ? await api.PUT(path, options) : await api.DELETE(path, options)).data
    },
    onSuccess: (data) => queryClient.setQueryData(key, (old: PickedFlower | undefined) => old && { ...old, ...data }),
  })

  function next() {
    setReplying(false)
    heart.reset()
    setRound({ count: round.count + 1, after: flower?.id })
  }

  if (error) return <FormError>{errorMessage(error)}</FormError>
  if (!flower) return <Loading />

  return (
    <article className="paper grid gap-4 p-5" aria-label="Bông hoa vừa hái">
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
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {!flower.isSeed ? (
          <Button
            variant="outline"
            className="min-h-11"
            aria-pressed={flower.likedByMe}
            disabled={heart.isPending}
            onClick={() => heart.mutate({ id: flower.id, on: !flower.likedByMe })}
          >
            <Heart aria-hidden className={cn(flower.likedByMe && 'fill-sos text-sos')} />
            {flower.likedByMe ? 'Bỏ tim' : 'Thả tim'} · {flower.heartCount}
          </Button>
        ) : null}
        {!flower.isSeed && !flower.repliedByMe ? (
          <Button
            variant="outline"
            className="min-h-11"
            aria-expanded={replying}
            onClick={() => setReplying(!replying)}
          >
            Viết lời đáp
          </Button>
        ) : null}
        {flower.repliedByMe ? <span className="text-sm text-muted-foreground">Bạn đã gửi lời đáp</span> : null}
        <Button className="min-h-11" onClick={next}>
          <RefreshCw aria-hidden />
          Hái bông khác
        </Button>
        {!flower.isSeed ? (
          <ReportDialog target="FLOWER" targetId={flower.id} canReport={canReport} onReported={next} />
        ) : null}
      </div>
      {heart.error ? <FormError>{errorMessage(heart.error)}</FormError> : null}
      {replying && !flower.isSeed && !flower.repliedByMe ? (
        <ReplyForm
          flower={flower}
          onSent={() => {
            setReplying(false)
            queryClient.setQueryData(key, (old: PickedFlower | undefined) => old && { ...old, repliedByMe: true })
          }}
        />
      ) : null}
    </article>
  )
}
