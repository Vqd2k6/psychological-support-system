import { useMutation } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import { fileNameFrom, saveBlob } from '@/lib/download'

import type { Filters } from './queries'

type Format = 'PDF' | 'CSV'

/** SCR-MGR-02: tải báo cáo ẩn danh đúng phạm vi và kỳ đang xem. Backend áp cùng quy tắc che số và ghi nhật ký. */
export function ExportDialog({
  filters,
  summary,
  restricted,
}: {
  filters: Filters
  summary: string
  /** Lưu ý khi kỳ đang xem chỉ có số sử dụng; `null` khi xem đủ. */
  restricted: string | null
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [format, setFormat] = useState<Format>('PDF')
  const download = useMutation({
    mutationFn: async () => {
      const { scopeId, ...rest } = filters
      const result = await api.POST('/manager/dashboard-exports', {
        body: { format, ...rest, ...(scopeId ? { scopeId } : {}) },
        parseAs: 'blob',
      })
      const blob = unwrap(result) as unknown as Blob
      const fallback = `workwell-dashboard-${filters.from}_${filters.to}.${format.toLowerCase()}`
      saveBlob(blob, fileNameFrom(result.response, fallback))
    },
    onSuccess: () => {
      setOpen(false)
      toast.success('Đã tải báo cáo.')
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        download.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Download aria-hidden />
          Xuất báo cáo
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Xuất báo cáo ẩn danh</DialogTitle>
          <DialogDescription>
            {summary}. Số liệu che giống hệt trên màn hình; mỗi lần xuất được ghi nhật ký.
          </DialogDescription>
        </DialogHeader>
        {restricted ? <p className="text-sm">{restricted} Tệp của kỳ này chỉ có số sử dụng.</p> : null}
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">Định dạng</legend>
          <RadioGroup value={format} onValueChange={(value) => setFormat(value as Format)} className="flex gap-6">
            {(['PDF', 'CSV'] as const).map((value) => (
              <div key={value} className="flex min-h-11 items-center gap-2">
                <RadioGroupItem id={`${id}-${value}`} value={value} />
                <Label htmlFor={`${id}-${value}`}>{value}</Label>
              </div>
            ))}
          </RadioGroup>
        </fieldset>
        {download.isError ? <FormError>{errorMessage(download.error)}</FormError> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Để sau</Button>
          </DialogClose>
          <Button disabled={download.isPending} onClick={() => download.mutate()}>
            <Download aria-hidden />
            Tải {format}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
