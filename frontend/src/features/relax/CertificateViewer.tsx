import { Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { formatDate } from '@/lib/format'

import { activityTitle, type Certificate } from './activities'
import { CERTIFICATE_SIZE, downloadCertificate, renderCertificate } from './certificate'

type Preview = { certificate: Certificate; blob: Blob; url: string } | { certificate: Certificate; failed: true }

/** Ảnh chứng chỉ vẽ ngay trên trình duyệt, cùng ảnh với bản tải về. */
function useCertificateImage(certificate: Certificate | null): Preview | null {
  const [preview, setPreview] = useState<Preview | null>(null)

  useEffect(() => {
    if (!certificate) return
    let url: string | null = null
    let cancelled = false
    renderCertificate(certificate)
      .then((blob) => {
        if (cancelled) return
        url = URL.createObjectURL(blob)
        setPreview({ certificate, blob, url })
      })
      .catch(() => {
        if (!cancelled) setPreview({ certificate, failed: true })
      })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [certificate])

  // Kết quả của chứng chỉ trước còn trong state khi vừa đổi sang chứng chỉ khác: chưa hiện.
  return preview && certificate && preview.certificate.id === certificate.id ? preview : null
}

/**
 * Xem chứng chỉ ngay trên web (FR-RLX-02), không cần tải về. `celebrate` đổi tiêu đề thành lời chúc mừng,
 * dùng khi vừa hoàn thành bài thư giãn.
 */
export function CertificateViewer({
  certificate,
  celebrate = false,
  onClose,
}: {
  certificate: Certificate | null
  celebrate?: boolean
  onClose: () => void
}) {
  const preview = useCertificateImage(certificate)
  const title = certificate ? activityTitle(certificate.activityType) : ''
  const date = certificate ? formatDate(certificate.completedDate) : ''

  return (
    <Dialog open={certificate !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogTitle className="font-display text-xl">
          {celebrate ? `Chúc mừng! Bạn đã hoàn thành bài ${title}` : `Chứng chỉ: ${title}`}
        </DialogTitle>
        <DialogDescription>
          {celebrate ? 'Đây là chứng chỉ của bạn. ' : ''}Hoàn thành ngày {date}.
        </DialogDescription>

        <div
          className="grid w-full place-items-center overflow-hidden rounded-paper border bg-[#fff8e7]"
          style={{ aspectRatio: `${CERTIFICATE_SIZE.width} / ${CERTIFICATE_SIZE.height}` }}
        >
          {preview && 'url' in preview ? (
            <img
              src={preview.url}
              alt={`Chứng chỉ Seahorses: hoàn thành bài ${title}, ngày ${date}.`}
              width={CERTIFICATE_SIZE.width}
              height={CERTIFICATE_SIZE.height}
              className="size-full object-contain"
            />
          ) : preview ? (
            <FormError>Không vẽ được chứng chỉ trên trình duyệt này.</FormError>
          ) : (
            <p role="status" className="text-sm text-[#405b5f]">
              Đang vẽ chứng chỉ…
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
              if (!certificate || !preview || !('blob' in preview)) return
              downloadCertificate(certificate, preview.blob).catch(() =>
                toast.error('Không tạo được ảnh trên trình duyệt này.'),
              )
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
