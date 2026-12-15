import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { TextareaField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import { api, newIdempotencyKey } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'
import { cn } from 'cn'

import { SafetyDialog } from './Dialogs'
import { formError, isSafetyStop } from './errors'
import { FLOWERS, MAX_TEXT, type FlowerType } from './flowers'
import { ReefFlower } from './ReefArt'
import { gardenKeys } from './queries'

type Props = {
  /** Lượt trồng còn lại hôm nay; chưa tải xong thì `undefined`. */
  left: number | undefined
  onPlanted: () => void
}

/** Trồng một bông hoa ẩn danh: chọn loài, viết lời nhắn tối đa 280 ký tự. */
export function PlantForm({ left, onPlanted }: Props) {
  const [kind, setKind] = useState<FlowerType>('DAISY')
  const [text, setText] = useState('')
  const [safety, setSafety] = useState(false)
  const queryClient = useQueryClient()
  const plant = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/games/secret-garden/flowers', {
          params: { header: { 'Idempotency-Key': newIdempotencyKey() } },
          body: { flowerType: kind, content: text.trim() },
        }),
      ),
    onSuccess: async () => {
      setText('')
      toast.success('Bông hoa của bạn đã được gieo xuống vườn.')
      await queryClient.invalidateQueries({ queryKey: gardenKeys.all })
      onPlanted()
    },
    onError: (error) => {
      if (isSafetyStop(error)) setSafety(true)
    },
  })
  const exhausted = left === 0

  return (
    <form
      className="paper grid gap-4 p-4 sm:p-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (text.trim()) plant.mutate()
      }}
    >
      <h2 className="text-lg font-semibold">Trồng bông hoa</h2>
      {exhausted ? (
        <p className="rounded-lg bg-secondary p-3 text-secondary-foreground">
          Hôm nay bạn đã trồng đủ số hoa. Hẹn gặp lại bạn vào ngày mai nhé!
        </p>
      ) : null}
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Chọn một loài hoa biển</legend>
        <div className="flex flex-wrap gap-2">
          {FLOWERS.map((flower) => (
            <button
              key={flower.type}
              type="button"
              aria-pressed={kind === flower.type}
              onClick={() => setKind(flower.type)}
              className={cn(
                'flex min-h-11 items-center gap-1.5 rounded-full border bg-card py-1 pr-4 pl-2 text-sm font-medium',
                kind === flower.type ? 'border-primary bg-secondary text-secondary-foreground' : 'hover:bg-accent',
              )}
            >
              <ReefFlower type={flower.type} className="size-8" />
              {flower.label}
            </button>
          ))}
        </div>
      </fieldset>
      <TextareaField
        label="Lời nhắn ẩn danh"
        value={text}
        maxLength={MAX_TEXT}
        rows={4}
        required
        onChange={(event) => setText(event.target.value)}
        hint={`${text.length}/${MAX_TEXT} ký tự. Không ghi tên, số điện thoại hay email.`}
      />
      {formError(plant.error) ? <FormError>{formError(plant.error)}</FormError> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="min-h-11" disabled={plant.isPending || exhausted || !text.trim()}>
          Gieo xuống vườn
        </Button>
        {left !== undefined ? (
          <span className="text-sm text-muted-foreground">Còn {left} lượt trồng hoa hôm nay</span>
        ) : null}
      </div>
      <SafetyDialog open={safety} onOpenChange={setSafety} />
    </form>
  )
}
