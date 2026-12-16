import { Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'

import type { Decor } from './decor'
import { POSTCARD, renderPostcard, savePostcard, type PostcardPhotos } from './postcard'

export type PostcardDraft = { photos: PostcardPhotos; message: string; decor: Decor }

type Preview = { draft: PostcardDraft; blob: Blob; url: string } | { draft: PostcardDraft; failed: true }

/** Vẽ bưu thiếp ngay trên trình duyệt, cùng ảnh với bản tải về. */
function usePostcardImage(draft: PostcardDraft | null): Preview | null {
  const [preview, setPreview] = useState<Preview | null>(null)

  useEffect(() => {
    if (!draft) return
    let url: string | null = null
    let cancelled = false
    renderPostcard(draft.photos, draft.message, draft.decor)
      .then((blob) => {
        if (cancelled) return
        url = URL.createObjectURL(blob)
        setPreview({ draft, blob, url })
      })
      .catch(() => {
        if (!cancelled) setPreview({ draft, failed: true })
      })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [draft])

  // Ảnh của lần xem trước còn trong state khi vừa mở lại: chưa hiện.
  return preview && preview.draft === draft ? preview : null
}

/** Xem trước bưu thiếp PNG (FR-GAME-01 bước 4): bố cục bưu thiếp khác album trên màn hình hẹp. */
export function PostcardPreview({ draft, onClose }: { draft: PostcardDraft | null; onClose: () => void }) {
  const preview = usePostcardImage(draft)

  return (
    <Dialog open={draft !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogTitle className="font-display text-xl">Xem trước bưu thiếp</DialogTitle>
        <DialogDescription>Đây là ảnh sẽ được lưu khi bạn tải về.</DialogDescription>

        <div
          className="mx-auto grid w-full max-w-[min(100%,calc((100dvh-14rem)*10/11))] place-items-center overflow-hidden rounded-paper border bg-[#f8e8c8]"
          style={{ aspectRatio: `${POSTCARD.width} / ${POSTCARD.height}` }}
        >
          {preview && 'url' in preview ? (
            <img
              src={preview.url}
              alt="Bưu thiếp Dear Little Me: 2 khung ảnh, lời nhắn và trang trí."
              width={POSTCARD.width}
              height={POSTCARD.height}
              className="size-full object-contain"
            />
          ) : preview ? (
            <FormError>Không vẽ được bưu thiếp trên trình duyệt này.</FormError>
          ) : (
            <p role="status" className="text-sm text-[#405b5f]">
              Đang vẽ bưu thiếp…
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Đóng
          </Button>
          <Button
            disabled={!preview || !('url' in preview)}
            onClick={() => {
              if (!draft || !preview || !('blob' in preview)) return
              savePostcard(draft.photos, draft.message, draft.decor, preview.blob)
                .then(() => toast.success('Đã lưu bưu thiếp dear-little-me.png.'))
                .catch(() => toast.error('Không tạo được ảnh trên trình duyệt này.'))
            }}
          >
            <Download aria-hidden />
            Tải về PNG
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
