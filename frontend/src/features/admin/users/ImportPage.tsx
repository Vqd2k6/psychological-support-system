import { useMutation } from '@tanstack/react-query'
import { Download, FileUp, UserPlus } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { FormError, FormSuccess } from '@/components/FormAlert'
import { PageTitle } from '@/components/PageTitle'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { api, newIdempotencyKey } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { csvBlob, saveBlob } from '@/lib/download'
import { formatDateTime } from '@/lib/format'

import { useRefreshAdmin, type UserImport } from '../queries'

/** Đúng thứ tự cột backend đọc (backend/app/modules/workforce/import_file.py `COLUMNS`). */
const IMPORT_COLUMNS = [
  'full_name',
  'email',
  'phone_number',
  'personal_email',
  'department_code',
  'role',
  'primary_psychologist_email',
  'backup_psychologist_email',
  'manager_scope_codes',
] as const

/** API báo lỗi theo tên trường (`departmentCode`); Quản trị sửa tệp theo tên cột (`department_code`). */
function columnOf(field: string): string {
  return field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)
}

const MAX_BYTES = 10 * 1024 * 1024

const COLUMN_HELP: [string, string][] = [
  ['full_name', 'Họ tên. Bắt buộc.'],
  ['email', 'Email công ty, nhận mã mời. Bắt buộc, không trùng.'],
  ['phone_number', 'Số điện thoại. Không bắt buộc.'],
  ['personal_email', 'Email riêng. Không bắt buộc.'],
  ['department_code', 'Mã phòng ban (xem trang Phòng ban). Bắt buộc với nhân viên.'],
  ['role', 'EMPLOYEE, PSYCHOLOGIST, MANAGER hoặc ADMIN.'],
  ['primary_psychologist_email', 'Email Tâm lý viên chính. Bắt buộc với nhân viên.'],
  ['backup_psychologist_email', 'Email Tâm lý viên dự phòng, khác người chính. Bắt buộc với nhân viên.'],
  ['manager_scope_codes', 'Chỉ cho Quản lý: COMPANY, hoặc mã Khối/Phòng ban cách nhau bằng dấu chấm phẩy.'],
]

function ErrorTable({ upload }: { upload: UserImport }) {
  return (
    <table className="w-full border-collapse text-left text-sm">
      <caption className="mb-2 text-left font-semibold">
        {upload.errors.length} lỗi trong {upload.totalRows} dòng
      </caption>
      <thead>
        <tr className="border-b text-muted-foreground">
          <th scope="col" className="py-2 pr-3 font-medium">
            Dòng
          </th>
          <th scope="col" className="py-2 pr-3 font-medium">
            Cột
          </th>
          <th scope="col" className="py-2 font-medium">
            Lỗi
          </th>
        </tr>
      </thead>
      <tbody>
        {upload.errors.map((error, index) => (
          <tr key={`${error.row ?? 0}-${error.field ?? ''}-${index}`} className="border-b">
            <td className="py-2 pr-3 tabular-nums">{error.row ?? '—'}</td>
            <td className="py-2 pr-3">{error.field ? columnOf(error.field) : '—'}</td>
            <td className="py-2">{error.message}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** SCR-ADM-02: import nhân sự từ CSV/XLSX: tải tệp mẫu, tải lên để kiểm từng dòng, rồi xác nhận. */
export function ImportPage() {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [upload, setUpload] = useState<UserImport | null>(null)
  const refresh = useRefreshAdmin()

  const send = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return unwrap(
        await api.POST('/admin/user-imports', {
          params: { header: { 'Idempotency-Key': newIdempotencyKey() } },
          body: { file: '' },
          bodySerializer: () => form,
        }),
      ).data
    },
    onSuccess: (result) => setUpload(result),
  })
  const commit = useMutation({
    mutationFn: async (importId: string) =>
      unwrap(await api.POST('/admin/user-imports/{id}/commit', { params: { path: { id: importId } } })).data,
    onSuccess: async (result) => {
      setUpload(result)
      toast.success(`Đã tạo ${result.validRows} tài khoản và gửi mã mời.`)
      await refresh()
    },
  })
  const expired =
    upload?.status === 'EXPIRED' || (commit.error instanceof ApiError && commit.error.code === 'ERR-ADM-005')

  function reset() {
    setUpload(null)
    send.reset()
    commit.reset()
    if (input.current) input.current.value = ''
  }

  return (
    <div className="grid gap-4">
      <Link to="/admin/users" className="w-fit text-primary underline underline-offset-4">
        ← Danh sách nhân sự
      </Link>
      <PageTitle>Import nhân sự</PageTitle>

      <Panel title="1. Tải tệp mẫu">
        <p>Điền mỗi người một dòng, giữ nguyên dòng tiêu đề. Nhận CSV (UTF-8) hoặc XLSX, tối đa 500 dòng, 10 MB.</p>
        <Button
          variant="outline"
          className="w-fit"
          onClick={() => saveBlob(csvBlob([IMPORT_COLUMNS]), 'workwell-mau-import-nhan-su.csv')}
        >
          <Download aria-hidden />
          Tải tệp mẫu CSV
        </Button>
        <details>
          <summary className="min-h-11 cursor-pointer content-center font-medium">Ý nghĩa từng cột</summary>
          <dl className="grid gap-2 text-sm sm:grid-cols-[16rem_1fr]">
            {COLUMN_HELP.map(([column, help]) => (
              <div key={column} className="contents">
                <dt className="font-mono">{column}</dt>
                <dd>{help}</dd>
              </div>
            ))}
          </dl>
        </details>
      </Panel>

      <Panel title="2. Tải lên để kiểm tra">
        <form
          noValidate
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            const file = input.current?.files?.[0]
            if (!file) return setProblem('Hãy chọn một tệp.')
            if (!/\.(csv|xlsx)$/i.test(file.name)) return setProblem('Chỉ nhận tệp CSV hoặc XLSX.')
            if (file.size > MAX_BYTES) return setProblem('Tệp lớn hơn 10 MB.')
            setProblem(null)
            setUpload(null)
            commit.reset()
            send.mutate(file)
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor={id}>Tệp nhân sự</Label>
            <input
              ref={input}
              id={id}
              type="file"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="min-h-11 text-sm file:mr-3 file:min-h-11 file:rounded-md file:border file:bg-background file:px-3"
              aria-invalid={problem ? true : undefined}
              onChange={() => setProblem(null)}
            />
          </div>
          {problem ? <FormError>{problem}</FormError> : null}
          {send.isError ? <FormError>{errorMessage(send.error)}</FormError> : null}
          <Button type="submit" className="w-fit" disabled={send.isPending}>
            <FileUp aria-hidden />
            {send.isPending ? 'Đang kiểm tra…' : 'Kiểm tra tệp'}
          </Button>
        </form>
      </Panel>

      {upload ? (
        <Panel title="3. Kết quả">
          {upload.status === 'INVALID' ? (
            <>
              <FormError>
                Tệp {upload.fileName} có lỗi. Sửa các dòng dưới đây rồi tải lên lại; chưa tài khoản nào được tạo.
              </FormError>
              <ErrorTable upload={upload} />
            </>
          ) : upload.status === 'COMMITTED' ? (
            <>
              <FormSuccess>
                Đã tạo {upload.validRows} tài khoản lúc {upload.committedAt ? formatDateTime(upload.committedAt) : ''}.
                Mỗi người nhận mã mời qua email.
              </FormSuccess>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <Link to="/admin/users?status=PENDING">Xem tài khoản chờ kích hoạt</Link>
                </Button>
                <Button variant="outline" onClick={reset}>
                  Import tệp khác
                </Button>
              </div>
            </>
          ) : expired ? (
            <>
              <FormError>Kết quả kiểm tra đã hết hạn. Hãy tải tệp lên lần nữa.</FormError>
              <Button variant="outline" className="w-fit" onClick={reset}>
                Tải lên lại
              </Button>
            </>
          ) : (
            <>
              <p>
                <strong>
                  {upload.validRows}/{upload.totalRows}
                </strong>{' '}
                dòng hợp lệ trong {upload.fileName}. Kết quả giữ đến {formatDateTime(upload.expiresAt)}.
              </p>
              {commit.isError ? <FormError>{errorMessage(commit.error)}</FormError> : null}
              <Button className="w-fit" disabled={commit.isPending} onClick={() => commit.mutate(upload.id)}>
                <UserPlus aria-hidden />
                Tạo {upload.validRows} tài khoản
              </Button>
            </>
          )}
        </Panel>
      ) : null}
    </div>
  )
}
