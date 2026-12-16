import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { TextareaField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { api, newIdempotencyKey } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'

import { SafetyDialog } from './Dialogs'
import { formError, isSafetyStop } from './errors'
import { labelOf, MAX_TEXT, type MyFlower } from './flowers'
import { gardenKeys } from './queries'
import { ReefFlower } from './ReefArt'
import type { Pending } from './ReefMap'

function MessageForm({
  pending,
  onCancel,
  onPlanted,
}: {
  pending: Pending
  onCancel: () => void
  onPlanted: (flower: MyFlower) => void
}) {
  const [text, setText] = useState('')
  const [safety, setSafety] = useState(false)
  const queryClient = useQueryClient()
  const plant = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/games/secret-garden/flowers', {
          params: { header: { 'Idempotency-Key': newIdempotencyKey() } },
          body: { flowerType: pending.type, content: text.trim(), x: pending.x, y: pending.y },
        }),
      ).data,
    onSuccess: async (flower) => {
      toast.success('Bông hoa của bạn đã được gieo xuống vườn.')
      onPlanted(flower)
      await queryClient.invalidateQueries({ queryKey: gardenKeys.all })
    },
    onError: (error) => {
      if (isSafetyStop(error)) setSafety(true)
    },
  })

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (text.trim()) plant.mutate()
      }}
    >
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
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Hủy
        </Button>
        <Button type="submit" disabled={plant.isPending || !text.trim()}>
          Gieo xuống vườn
        </Button>
      </DialogFooter>
      <SafetyDialog open={safety} onOpenChange={setSafety} />
    </form>
  )
}

/** Viết lời nhắn cho bông vừa thả xuống rạn. Hủy thì bông rời chỗ đó. */
export function PlantDialog({
  pending,
  onCancel,
  onPlanted,
}: {
  pending: Pending | null
  onCancel: () => void
  onPlanted: (flower: MyFlower) => void
}) {
  return (
    <Dialog open={pending !== null} onOpenChange={(open) => (open ? undefined : onCancel())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        {pending ? (
          <>
            <DialogHeader className="flex-row items-center gap-3 text-left">
              <ReefFlower type={pending.type} className="w-14 shrink-0" />
              <div className="grid gap-1.5">
                <DialogTitle>Lời nhắn cho bông {labelOf(pending.type)}</DialogTitle>
                <DialogDescription>
                  Bông hoa sẽ nở ở chỗ bạn vừa chọn trên rạn. Không ai biết đó là bạn.
                </DialogDescription>
              </div>
            </DialogHeader>
            <MessageForm
              key={`${pending.type}-${pending.x}-${pending.y}`}
              pending={pending}
              onCancel={onCancel}
              onPlanted={onPlanted}
            />
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
