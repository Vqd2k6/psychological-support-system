import { useMutation, useQuery } from '@tanstack/react-query'
import { Phone } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { FormField } from '@/components/FormField'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { formLevelError, useKeyFor } from '@/lib/forms'

import { ActiveLabel, AddButton, EditButton, FormDialog } from '../FormDialog'
import { hotlinesQuery, useRefreshAdmin, type SosHotline } from '../queries'
import { changedFields, sortOrderProblem } from './ordering'

type Values = { label: string; phone: string; hoursNote: string; infoUrl: string; sortOrder: string; isActive: boolean }

function urlProblem(raw: string): string | null {
  if (!raw.trim()) return null
  try {
    const url = new URL(raw.trim())
    return url.protocol === 'https:' || url.protocol === 'http:' ? null : 'Đường dẫn phải bắt đầu bằng https://'
  } catch {
    return 'Đường dẫn không hợp lệ. Ví dụ: https://duongdaynong.vn'
  }
}

/** Thêm hoặc sửa một đường dây nóng hiện ở khối SOS của nhân viên. */
function HotlineDialog({ hotline, nextOrder }: { hotline?: SosHotline; nextOrder: number }) {
  const initial: Values = {
    label: hotline?.label ?? '',
    phone: hotline?.phone ?? '',
    hoursNote: hotline?.hoursNote ?? '',
    infoUrl: hotline?.infoUrl ?? '',
    sortOrder: String(hotline?.sortOrder ?? nextOrder),
    isActive: hotline?.isActive ?? true,
  }
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState(initial)
  const [problems, setProblems] = useState<Record<string, string>>({})
  const idempotency = useKeyFor()
  const refresh = useRefreshAdmin()

  const save = useMutation({
    mutationFn: async () => {
      const full = {
        label: values.label.trim(),
        phone: values.phone.trim(),
        hoursNote: values.hoursNote.trim() || null,
        infoUrl: values.infoUrl.trim() || null,
        sortOrder: Number(values.sortOrder),
      }
      if (hotline) {
        const body = changedFields({ ...full, isActive: values.isActive }, hotline)
        return unwrap(await api.PATCH('/admin/sos-hotlines/{id}', { params: { path: { id: hotline.id } }, body }))
      }
      return unwrap(
        await api.POST('/admin/sos-hotlines', {
          params: { header: { 'Idempotency-Key': idempotency.keyFor(full) } },
          body: full,
        }),
      )
    },
    onSuccess: async () => {
      idempotency.reset()
      setOpen(false)
      toast.success(hotline ? 'Đã lưu đường dây nóng.' : 'Đã thêm đường dây nóng.')
      await refresh()
    },
  })

  const fieldErrors = save.error instanceof ApiError ? save.error.fieldErrors() : {}
  const fields = ['label', 'phone', 'hoursNote', 'infoUrl', 'sortOrder']

  return (
    <FormDialog
      trigger={hotline ? <EditButton name={hotline.label} /> : <AddButton>Thêm đường dây nóng</AddButton>}
      title={hotline ? `Sửa ${hotline.label}` : 'Thêm đường dây nóng'}
      description="Hiện ở khối SOS cho nhân viên đang gặp nguy cơ. Phải luôn còn ít nhất một đường dây đang bật."
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setValues(initial)
        setProblems({})
        save.reset()
      }}
      pending={save.isPending}
      submitLabel={hotline ? 'Lưu' : 'Thêm'}
      error={formLevelError(save.error, fields)}
      onSubmit={() => {
        const found: Record<string, string> = {}
        if (!values.label.trim()) found.label = 'Hãy nhập tên.'
        if (!values.phone.trim()) found.phone = 'Hãy nhập số điện thoại.'
        const url = urlProblem(values.infoUrl)
        if (url) found.infoUrl = url
        const order = sortOrderProblem(values.sortOrder)
        if (order) found.sortOrder = order
        setProblems(found)
        if (Object.keys(found).length === 0) save.mutate()
      }}
    >
      <FormField
        label="Tên"
        value={values.label}
        maxLength={120}
        hint="Ví dụ: Gọi cấp cứu y tế 115"
        error={problems.label ?? fieldErrors.label}
        onChange={(event) => setValues({ ...values, label: event.target.value })}
      />
      <FormField
        label="Số điện thoại"
        type="tel"
        inputMode="tel"
        value={values.phone}
        maxLength={40}
        error={problems.phone ?? fieldErrors.phone}
        onChange={(event) => setValues({ ...values, phone: event.target.value })}
      />
      <FormField
        label="Giờ hoạt động (không bắt buộc)"
        value={values.hoursNote}
        maxLength={200}
        hint="Ví dụ: 24/7, hoặc 13:00–20:30, Thứ Tư đến Chủ Nhật"
        error={problems.hoursNote ?? fieldErrors.hoursNote}
        onChange={(event) => setValues({ ...values, hoursNote: event.target.value })}
      />
      <FormField
        label="Trang thông tin (không bắt buộc)"
        type="url"
        inputMode="url"
        value={values.infoUrl}
        maxLength={255}
        error={problems.infoUrl ?? fieldErrors.infoUrl}
        onChange={(event) => setValues({ ...values, infoUrl: event.target.value })}
      />
      <FormField
        label="Thứ tự"
        type="number"
        inputMode="numeric"
        min={0}
        max={10000}
        className="max-w-32"
        value={values.sortOrder}
        hint="Số nhỏ hiện trước."
        error={problems.sortOrder ?? fieldErrors.sortOrder}
        onChange={(event) => setValues({ ...values, sortOrder: event.target.value })}
      />
      {hotline ? (
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            className="size-5"
            checked={values.isActive}
            onChange={(event) => setValues({ ...values, isActive: event.target.checked })}
          />
          Đang bật
        </label>
      ) : null}
    </FormDialog>
  )
}

/** Đường dây nóng SOS, theo thứ tự hiển thị. */
export function HotlinesTab() {
  const list = useQuery(hotlinesQuery)
  if (list.isPending)
    return (
      <p role="status" className="text-muted-foreground">
        Đang tải…
      </p>
    )
  if (list.isError)
    return (
      <p role="alert" className="text-destructive">
        {errorMessage(list.error)}
      </p>
    )
  const nextOrder = Math.max(0, ...list.data.map((item) => item.sortOrder + 1))

  return (
    <div className="grid gap-3">
      <div className="flex justify-end">
        <HotlineDialog nextOrder={nextOrder} />
      </div>
      {list.data.length === 0 ? (
        <p className="text-muted-foreground">Chưa có đường dây nóng nào.</p>
      ) : (
        <ol className="grid gap-2 md:grid-cols-2">
          {list.data.map((hotline) => (
            <li key={hotline.id} className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4">
              <span className="grid gap-1">
                <span className="font-semibold">{hotline.label}</span>
                <span className="flex items-center gap-1">
                  <Phone aria-hidden className="size-4" />
                  {hotline.phone}
                </span>
                <span className="text-sm text-muted-foreground">
                  {hotline.hoursNote ? `${hotline.hoursNote} · ` : ''}thứ tự {hotline.sortOrder} ·{' '}
                  <ActiveLabel active={hotline.isActive} />
                </span>
                {hotline.infoUrl ? (
                  <a
                    href={hotline.infoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-fit text-sm text-primary underline underline-offset-4"
                  >
                    Trang thông tin
                  </a>
                ) : null}
              </span>
              <HotlineDialog hotline={hotline} nextOrder={nextOrder} />
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
