import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Eye, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FormError } from '@/components/FormAlert'
import { PageTitle } from '@/components/PageTitle'
import { SeaFireworks } from '@/components/SeaFireworks'
import { Pagination } from '@/components/Pagination'
import { Loading } from '@/components/RouteStatus'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import { formatDate } from '@/lib/format'

import { activityMeta, activityTitle, type Certificate } from './activities'
import { downloadCertificate } from './certificate'
import { CertificateViewer } from './CertificateViewer'
import { CERTIFICATE_PAGE_SIZE, certificateKeys, certificatesQuery } from './queries'

/** Trang bài thư giãn chuyển sang đây kèm chứng chỉ vừa nhận, để chúc mừng và mở xem ngay. */
export type CertificatesState = { celebrate?: Certificate }

function download(certificate: Certificate) {
  downloadCertificate(certificate).catch(() => toast.error('Không tạo được ảnh trên trình duyệt này.'))
}

/** SCR-EMP-05: chứng chỉ thư giãn của mình, xem ngay trên web hoặc tải về. */
export function CertificatesPage() {
  const location = useLocation()
  const navigate = useNavigate()
  // Đọc một lần khi mở trang: tải lại trang hay quay lại sau đó không chúc mừng lần nữa.
  const [celebrated] = useState(() => (location.state as CertificatesState | null)?.celebrate ?? null)
  const [viewing, setViewing] = useState<Certificate | null>(celebrated)
  const [fireworks, setFireworks] = useState(celebrated !== null)
  const [page, setPage] = useState(1)
  const queryClient = useQueryClient()
  const { data, error } = useQuery(certificatesQuery(page))
  const remove = useMutation({
    mutationFn: async () => unwrap(await api.DELETE('/relax/certificates')),
    onSuccess: async () => {
      setPage(1)
      await queryClient.invalidateQueries({ queryKey: certificateKeys.all })
      toast.success('Đã xóa chứng chỉ.')
    },
  })

  function closeViewer() {
    setViewing(null)
    // Bỏ state khỏi lịch sử để tải lại trang không bắn pháo hoa lần nữa.
    if (celebrated) void navigate('.', { replace: true, state: null })
  }

  return (
    <div className="grid gap-4">
      <PageTitle>Chứng chỉ của mình</PageTitle>
      {fireworks ? <SeaFireworks onDone={() => setFireworks(false)} /> : null}
      <CertificateViewer
        certificate={viewing}
        celebrate={viewing !== null && viewing.id === celebrated?.id}
        onClose={closeViewer}
      />
      {error ? <FormError>{errorMessage(error)}</FormError> : null}
      {!data && !error ? <Loading /> : null}

      {data && data.data.length === 0 ? (
        <div className="paper grid gap-2 p-4">
          <p className="text-muted-foreground">Chưa có chứng chỉ nào.</p>
          <Button asChild className="w-fit">
            <Link to="/employee/relax">Làm một bài thư giãn</Link>
          </Button>
        </div>
      ) : null}

      {data && data.data.length > 0 ? (
        <>
          <ul className="grid gap-2">
            {data.data.map((certificate) => {
              const meta = activityMeta(certificate.activityType)
              const title = activityTitle(certificate.activityType)
              return (
                <li key={certificate.id} className="paper flex flex-wrap items-center justify-between gap-3 p-4">
                  <span className="grid gap-0.5">
                    <span className="font-display text-lg font-bold text-heading">{meta?.badge ?? title}</span>
                    {meta ? <span className="text-sm font-medium">{title}</span> : null}
                    <span className="text-sm text-muted-foreground">
                      Hoàn thành ngày {formatDate(certificate.completedDate)}
                    </span>
                    {meta?.wish ? <span className="text-sm text-muted-foreground">{meta.wish}</span> : null}
                  </span>
                  <span className="flex flex-wrap gap-2">
                    <Button onClick={() => setViewing(certificate)}>
                      <Eye aria-hidden />
                      Xem chứng chỉ
                    </Button>
                    <Button variant="outline" onClick={() => download(certificate)}>
                      <Download aria-hidden />
                      Tải chứng chỉ PNG
                    </Button>
                  </span>
                </li>
              )
            })}
          </ul>
          <Pagination
            label="Trang danh sách chứng chỉ"
            page={page}
            limit={CERTIFICATE_PAGE_SIZE}
            total={data.meta.total}
            onPage={setPage}
          />
          <ConfirmDialog
            trigger={
              <Button variant="outline" className="w-fit">
                <Trash2 aria-hidden />
                Xóa chứng chỉ
              </Button>
            }
            title="Xóa chứng chỉ"
            description="Toàn bộ lịch sử chứng chỉ của bạn sẽ bị xóa và không lấy lại được."
            confirmLabel="Xóa tất cả"
            destructive
            pending={remove.isPending}
            error={remove.error ? errorMessage(remove.error) : null}
            onReset={() => remove.reset()}
            onConfirm={() => remove.mutateAsync()}
          />
        </>
      ) : null}
    </div>
  )
}
