import { Check, Download } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'

import { DecorPanel, StickerLayer } from './Decoration'
import type { Decor, Tape } from './decor'
import { POSTCARD, renderPostcard, savePostcard, type PostcardPhotos } from './postcard'

export type PostcardBase = { photos: PostcardPhotos; message: string }

type Background = { base: PostcardBase; url: string } | { base: PostcardBase; failed: true }

/**
 * Nền của khung trang trí: bưu thiếp thật (ảnh, lá thư, băng keo) chưa có sticker. Vẽ lại khi đổi băng
 * keo; giữ ảnh cũ tới khi ảnh mới xong để khung không chớp. `base` giữ nguyên suốt lúc cửa sổ mở.
 */
function usePostcardBackground(base: PostcardBase | null, tape: Tape): Background | null {
  const [background, setBackground] = useState<Background | null>(null)
  const current = useRef<string | null>(null)

  useEffect(() => {
    if (!base) return
    let cancelled = false
    renderPostcard(base.photos, base.message, { tape, stickers: [] })
      .then((blob) => {
        if (cancelled) return
        const old = current.current
        current.current = URL.createObjectURL(blob)
        setBackground({ base, url: current.current })
        if (old) URL.revokeObjectURL(old)
      })
      .catch(() => {
        if (!cancelled) setBackground({ base, failed: true })
      })
    return () => {
      cancelled = true
    }
  }, [base, tape])

  // Đóng cửa sổ hoặc rời trang: thu hồi ảnh nền.
  useEffect(() => {
    if (!base) return
    return () => {
      if (current.current) URL.revokeObjectURL(current.current)
      current.current = null
    }
  }, [base])

  // Ảnh của lần mở trước còn trong state (đã thu hồi): chưa hiện.
  return background && background.base === base ? background : null
}

/**
 * Cửa sổ trang trí (FR-GAME-01 bước 3): bên trái là đúng tấm bưu thiếp sẽ tải về, bên phải là khay
 * sticker và băng keo. Vị trí sticker tính theo bưu thiếp, nên thấy sao thì PNG ra vậy.
 */
export function DecorEditor({
  base,
  decor,
  onChange,
  onClose,
}: {
  base: PostcardBase | null
  decor: Decor
  onChange: (decor: Decor) => void
  onClose: () => void
}) {
  const stage = useRef<HTMLDivElement>(null)
  const background = usePostcardBackground(base, decor.tape)
  const [saving, setSaving] = useState(false)

  async function download() {
    if (!base) return
    setSaving(true)
    try {
      await savePostcard(base.photos, base.message, decor)
      toast.success('Đã lưu bưu thiếp dear-little-me.png.')
    } catch {
      toast.error('Không tạo được ảnh trên trình duyệt này.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={base !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-5xl">
        <DialogTitle className="font-display text-xl">Trang trí bưu thiếp</DialogTitle>
        <DialogDescription>
          Kéo sticker từ khay vào thiệp, hoặc bấm để thêm. Thấy sao thì bưu thiếp tải về y vậy.
        </DialogDescription>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div
            ref={stage}
            data-testid="dlm-stage"
            className="relative mx-auto w-full max-w-[min(100%,calc((100dvh-16rem)*10/11))] overflow-hidden rounded-paper border bg-[#f8e8c8] shadow-paper select-none"
            style={{ aspectRatio: `${POSTCARD.width} / ${POSTCARD.height}` }}
          >
            {background && 'url' in background ? (
              <img
                src={background.url}
                alt="Bưu thiếp đang trang trí"
                width={POSTCARD.width}
                height={POSTCARD.height}
                draggable={false}
                className="size-full object-contain"
              />
            ) : background ? (
              <div className="grid size-full place-items-center p-4">
                <FormError>Không vẽ được bưu thiếp trên trình duyệt này.</FormError>
              </div>
            ) : (
              <p role="status" className="grid size-full place-items-center text-sm text-[#405b5f]">
                Đang vẽ bưu thiếp…
              </p>
            )}
            <StickerLayer decor={decor} stage={stage} onChange={onChange} />
          </div>

          <DecorPanel decor={decor} dropTarget={stage} onChange={onChange} />
        </div>

        <DialogFooter>
          <Button variant="outline" className="min-h-11" disabled={saving} onClick={() => void download()}>
            <Download aria-hidden />
            Tải về PNG
          </Button>
          <Button className="min-h-11" onClick={onClose}>
            <Check aria-hidden />
            Xong
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
