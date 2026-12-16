import { Flower2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import { FlowerCard } from './FlowerCard'
import { labelOf, type PickedFlower, type ReefItem } from './flowers'
import { ReefFlower } from './ReefArt'

const LIMIT_REACHED = 'Hôm nay bạn đã hái đủ số hoa. Hẹn gặp lại bạn vào ngày mai nhé!'

/** Hỏi lại trước khi hái: bông hái rồi sẽ rời rạn với mọi người (D51). */
export function PickConfirm({
  target,
  picksLeft,
  onCancel,
  onConfirm,
}: {
  target: ReefItem | null
  picksLeft: number | undefined
  onCancel: () => void
  onConfirm: (flower: ReefItem) => void
}) {
  const exhausted = target !== null && !target.isSeed && picksLeft === 0
  return (
    <Dialog open={target !== null} onOpenChange={(open) => (open ? undefined : onCancel())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        {target ? (
          <>
            <DialogHeader className="flex-row items-center gap-3 text-left">
              <ReefFlower type={target.flowerType} className="w-16 shrink-0" />
              <div className="grid gap-1.5">
                <DialogTitle>Hái bông {labelOf(target.flowerType)}?</DialogTitle>
                <DialogDescription>
                  {target.isSeed
                    ? 'Đây là hoa mầm của khu vườn. Đọc hoa mầm không tốn lượt hái.'
                    : exhausted
                      ? LIMIT_REACHED
                      : `Bông hoa sẽ rời khu vườn và chỉ bạn đọc được lời nhắn. Hôm nay bạn còn ${picksLeft ?? '…'} lượt hái.`}
                </DialogDescription>
              </div>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">{exhausted ? 'Đóng' : 'Để lại'}</Button>
              </DialogClose>
              {exhausted ? null : (
                <Button onClick={() => onConfirm(target)}>
                  <Flower2 aria-hidden />
                  Hái bông này
                </Button>
              )}
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

/** Thẻ lời nhắn vừa hái. Đóng lại thì bông vẫn nằm trong Giỏ hoa để đọc và trả lời sau. */
export function ReadingDialog({
  flower,
  canReport,
  onClose,
}: {
  flower: PickedFlower | null
  canReport: boolean
  onClose: () => void
}) {
  return (
    <Dialog open={flower !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        {flower ? (
          <>
            <DialogHeader>
              <DialogTitle>Bông hoa vừa hái</DialogTitle>
              <DialogDescription>
                {flower.isSeed
                  ? 'Hoa mầm của khu vườn, không tốn lượt hái. Bông hoa đã vào Giỏ hoa của bạn.'
                  : 'Lời nhắn ẩn danh của một đồng nghiệp, chỉ mình bạn đọc được. Bông hoa đã vào Giỏ hoa của bạn.'}
              </DialogDescription>
            </DialogHeader>
            <FlowerCard key={flower.id} flower={flower} canReport={canReport} onReported={onClose} />
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Cất vào giỏ</Button>
              </DialogClose>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
