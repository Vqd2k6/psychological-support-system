import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FormError } from '@/components/FormAlert'
import { PageTitle } from '@/components/PageTitle'
import { Pagination } from '@/components/Pagination'
import { Loading } from '@/components/RouteStatus'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import { formatDate } from '@/lib/format'

import { activityTitle, type Certificate } from './activities'
import { downloadCertificate } from './certificate'
import { CERTIFICATE_PAGE_SIZE, certificateKeys, certificatesQuery } from './queries'

function download(certificate: Certificate) {
  downloadCertificate(certificate).catch(() => toast.error('Không tạo được ảnh trên trình duyệt này.'))
}

/** SCR-EMP-05: chứng chỉ thư giãn của mình. */
export function CertificatesPage() {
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

  return (
    <div className="grid gap-4">
      <PageTitle>Chứng chỉ của mình</PageTitle>
      {error ? <FormError>{errorMessage(error)}</FormError> : null}
      {!data && !error ? <Loading /> : null}

      {data && data.data.length === 0 ? (
        <div className="grid gap-2 rounded-xl border bg-card p-4">
          <p className="text-muted-foreground">Chưa có chứng chỉ nào.</p>
          <Button asChild className="w-fit">
            <Link to="/employee/relax">Làm một bài thư giãn</Link>
          </Button>
        </div>
      ) : null}

      {data && data.data.length > 0 ? (
        <>
          <ul className="grid gap-2">
            {data.data.map((certificate) => (
              <li
                key={certificate.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4"
              >
                <span className="grid">
                  <span className="font-semibold">{activityTitle(certificate.activityType)}</span>
                  <span className="text-sm text-muted-foreground">
                    Hoàn thành ngày {formatDate(certificate.completedDate)}
                  </span>
                </span>
                <Button variant="outline" onClick={() => download(certificate)}>
                  <Download aria-hidden />
                  Tải chứng chỉ PNG
                </Button>
              </li>
            ))}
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
