import { useMutation, useQuery } from '@tanstack/react-query'
import { CircleAlert, Search, UserRoundCog } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { SelectField } from '@/components/FormField'
import { PageTitle } from '@/components/PageTitle'
import { Pagination } from '@/components/Pagination'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ERASURE_STATUS_LABEL } from '@/features/psychologist/labels'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'
import { formLevelError, useKeyFor, without } from '@/lib/forms'

import { AddButton, FormDialog } from './FormDialog'
import {
  erasuresQuery,
  PAGE_SIZE,
  psychologistsQuery,
  useRefreshAdmin,
  usersQuery,
  type AdminErasureRequest,
  type ErasureStatus,
} from './queries'

const STATUSES: ErasureStatus[] = ['RECEIVED', 'IN_PROGRESS', 'COMPLETED', 'PARTIALLY_RETAINED']
const OPEN_STATUSES: ErasureStatus[] = ['RECEIVED', 'IN_PROGRESS']
/** Đủ để chọn sau một lần tìm; tìm cụ thể hơn nếu không thấy người cần. */
const SEARCH_LIMIT = 10

/** Tạo yêu cầu: chỉ tìm nhân viên đã khóa tài khoản (đã nghỉ việc), rồi giao cho một Tâm lý viên. */
function CreateDialog() {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [draft, setDraft] = useState('')
  const [userId, setUserId] = useState('')
  const [psychologistId, setPsychologistId] = useState('')
  const [problems, setProblems] = useState<Record<string, string>>({})
  const people = useQuery({
    ...usersQuery({ role: 'EMPLOYEE', status: 'DEACTIVATED', limit: SEARCH_LIMIT, ...(q ? { q } : {}) }),
    enabled: open,
  })
  const psychologists = useQuery({ ...psychologistsQuery, enabled: open })
  const idempotency = useKeyFor()
  const refresh = useRefreshAdmin()

  const create = useMutation({
    mutationFn: async () => {
      const body = { userId, assignedPsychologistId: psychologistId }
      return unwrap(
        await api.POST('/admin/erasure-requests', {
          params: { header: { 'Idempotency-Key': idempotency.keyFor(body) } },
          body,
        }),
      )
    },
    onSuccess: async () => {
      idempotency.reset()
      setOpen(false)
      toast.success('Đã tạo yêu cầu và báo cho Tâm lý viên thực hiện.')
      await refresh()
    },
  })

  const fieldErrors = create.error instanceof ApiError ? create.error.fieldErrors() : {}
  const found = people.data?.data ?? []
  // Một form không lồng được trong form khác, nên ô tìm kiếm tự xử lý Enter.
  const search = () => {
    setQ(draft.trim())
    setUserId('')
  }

  return (
    <FormDialog
      trigger={<AddButton>Tạo yêu cầu</AddButton>}
      title="Tạo yêu cầu xóa sớm"
      description="Chỉ tìm thấy nhân viên đã khóa tài khoản. Bạn không xem được hồ sơ của họ; Tâm lý viên được giao sẽ thực hiện."
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setQ('')
        setDraft('')
        setUserId('')
        setPsychologistId('')
        setProblems({})
        create.reset()
      }}
      pending={create.isPending}
      submitLabel="Tạo yêu cầu"
      error={formLevelError(create.error, ['userId', 'assignedPsychologistId'])}
      onSubmit={() => {
        const next: Record<string, string> = {}
        if (!userId) next.userId = 'Hãy chọn nhân viên.'
        if (!psychologistId) next.assignedPsychologistId = 'Hãy chọn Tâm lý viên thực hiện.'
        setProblems(next)
        if (Object.keys(next).length === 0) create.mutate()
      }}
    >
      <div role="search" className="flex gap-2">
        <Input
          aria-label="Tìm nhân viên đã khóa"
          placeholder="Tên hoặc email"
          value={draft}
          maxLength={100}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            search()
          }}
        />
        <Button type="button" variant="outline" onClick={search}>
          <Search aria-hidden />
          Tìm
        </Button>
      </div>
      <fieldset
        className="grid gap-2"
        aria-invalid={(problems.userId ?? fieldErrors.userId) ? true : undefined}
        aria-describedby="erasure-user-error"
      >
        <legend className="mb-1 text-sm font-medium">Nhân viên</legend>
        {people.isPending ? (
          <p role="status" className="text-sm text-muted-foreground">
            Đang tìm…
          </p>
        ) : people.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage(people.error)}
          </p>
        ) : found.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {q ? `Không có nhân viên đã khóa nào khớp “${q}”.` : 'Chưa có nhân viên nào bị khóa tài khoản.'}
          </p>
        ) : (
          found.map((person) => (
            <label
              key={person.id}
              className="grid min-h-11 grid-cols-[auto_1fr] gap-x-3 rounded-lg border p-3 has-checked:border-primary"
            >
              <input
                type="radio"
                name="erasure-user"
                className="row-span-2 mt-1 size-5"
                checked={userId === person.id}
                onChange={() => {
                  setUserId(person.id)
                  setProblems((current) => without(current, 'userId'))
                  const primary = person.primaryPsychologist?.id
                  if (!psychologistId && primary && psychologists.data?.some((item) => item.id === primary)) {
                    setPsychologistId(primary)
                  }
                }}
              />
              <span className="font-medium">{person.fullName}</span>
              <span className="text-sm text-muted-foreground">
                {person.email}
                {person.department ? ` · ${person.department.name}` : ''}
                {person.deactivatedAt ? ` · khóa lúc ${formatDateTime(person.deactivatedAt)}` : ''}
              </span>
            </label>
          ))
        )}
        {found.length === SEARCH_LIMIT ? (
          <p className="text-sm text-muted-foreground">Chỉ hiện {SEARCH_LIMIT} người đầu. Hãy tìm cụ thể hơn.</p>
        ) : null}
        <p id="erasure-user-error" className="text-sm text-destructive">
          {problems.userId ?? fieldErrors.userId}
        </p>
      </fieldset>
      <SelectField
        label="Tâm lý viên thực hiện"
        value={psychologistId}
        hint="Gợi ý sẵn Tâm lý viên chính của người này nếu họ còn làm việc."
        error={problems.assignedPsychologistId ?? fieldErrors.assignedPsychologistId}
        onChange={(event) => {
          setPsychologistId(event.target.value)
          setProblems((current) => without(current, 'assignedPsychologistId'))
        }}
      >
        <option value="">Chọn Tâm lý viên</option>
        {(psychologists.data ?? []).map((item) => (
          <option key={item.id} value={item.id} disabled={item.isAbsent}>
            {item.fullName}
            {item.isAbsent ? ' (vắng mặt)' : ''}
          </option>
        ))}
      </SelectField>
    </FormDialog>
  )
}

/** Đổi người thực hiện khi Tâm lý viên được giao vắng hoặc nghỉ. Không đổi hạn xử lý. */
function ReassignDialog({ item }: { item: AdminErasureRequest }) {
  const [open, setOpen] = useState(false)
  const [psychologistId, setPsychologistId] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const psychologists = useQuery({ ...psychologistsQuery, enabled: open })
  const refresh = useRefreshAdmin()

  const reassign = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.PATCH('/admin/erasure-requests/{id}', {
          params: { path: { id: item.id } },
          body: { assignedPsychologistId: psychologistId },
        }),
      ),
    onSuccess: async () => {
      setOpen(false)
      toast.success('Đã đổi người thực hiện.')
      await refresh()
    },
    // Yêu cầu đã xong trong lúc mở hộp thoại: dòng này sẽ không còn nút đổi người, nên đóng hộp thoại,
    // báo bằng toast rồi tải lại để thấy trạng thái mới.
    onError: async (error) => {
      if (!(error instanceof ApiError) || error.code !== 'ERR-ERA-001') return
      setOpen(false)
      toast.error(error.message)
      await refresh()
    },
  })

  const fieldErrors = reassign.error instanceof ApiError ? reassign.error.fieldErrors() : {}

  return (
    <FormDialog
      trigger={
        <Button
          variant="outline"
          size="sm"
          className="min-h-11"
          aria-label={`Đổi người thực hiện cho ${item.user.fullName}`}
        >
          <UserRoundCog aria-hidden />
          Đổi người thực hiện
        </Button>
      }
      title={`Đổi người thực hiện: ${item.user.fullName}`}
      description={`Hạn xử lý giữ nguyên (${formatDateTime(item.dueAt)}).`}
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setPsychologistId('')
        setProblem(null)
        reassign.reset()
      }}
      pending={reassign.isPending}
      submitLabel="Lưu"
      error={formLevelError(reassign.error, ['assignedPsychologistId'])}
      onSubmit={() => {
        if (!psychologistId) return setProblem('Hãy chọn Tâm lý viên.')
        reassign.mutate()
      }}
    >
      <SelectField
        label="Tâm lý viên mới"
        value={psychologistId}
        error={problem ?? fieldErrors.assignedPsychologistId}
        onChange={(event) => {
          setPsychologistId(event.target.value)
          setProblem(null)
        }}
      >
        <option value="">Chọn Tâm lý viên</option>
        {(psychologists.data ?? [])
          .filter((psychologist) => psychologist.id !== item.assignedPsychologist?.id)
          .map((psychologist) => (
            <option key={psychologist.id} value={psychologist.id} disabled={psychologist.isAbsent}>
              {psychologist.fullName}
              {psychologist.isAbsent ? ' (vắng mặt)' : ''}
            </option>
          ))}
      </SelectField>
    </FormDialog>
  )
}

function Row({ item }: { item: AdminErasureRequest }) {
  const open = OPEN_STATUSES.includes(item.status)
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-card p-4">
      <span className="grid gap-1">
        <span className="font-semibold">{item.user.fullName}</span>
        <span className="text-sm">
          {ERASURE_STATUS_LABEL[item.status]}
          {open && item.overdue ? (
            <span className="ms-2 inline-flex items-center gap-1 font-medium text-destructive">
              <CircleAlert aria-hidden className="size-4" />
              Quá hạn
            </span>
          ) : null}
        </span>
        <span className="text-sm text-muted-foreground">
          Nhận lúc {formatDateTime(item.requestedAt)} ·{' '}
          {item.completedAt ? `Xong lúc ${formatDateTime(item.completedAt)}` : `Hạn ${formatDateTime(item.dueAt)}`}
        </span>
        <span className="text-sm">Người thực hiện: {item.assignedPsychologist?.fullName ?? 'Chưa có'}</span>
      </span>
      {open ? <ReassignDialog item={item} /> : null}
    </li>
  )
}

/** SCR-ADM-04: yêu cầu xóa sớm dữ liệu tâm lý của người đã nghỉ việc. Quản trị không mở được hồ sơ nào ở đây. */
export function ErasureRequestsPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('status') as ErasureStatus | null
  const status = raw && STATUSES.includes(raw) ? raw : 'ALL'
  const page = Math.max(1, Number(params.get('page')) || 1)
  const list = useQuery(erasuresQuery(status, page))
  const go = (next: { status?: ErasureStatus | 'ALL'; page?: number }) => {
    const target = next.status ?? status
    setParams({
      ...(target === 'ALL' ? {} : { status: target }),
      ...((next.page ?? 1) > 1 ? { page: String(next.page) } : {}),
    })
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>Yêu cầu xóa sớm</PageTitle>
        <CreateDialog />
      </div>
      <p className="text-muted-foreground">
        Người đã nghỉ việc có thể yêu cầu xóa sớm dữ liệu tâm lý. Bạn ghi nhận yêu cầu và giao cho một Tâm lý viên; hạn
        xử lý tính từ lúc tạo, theo thông số “Hạn xử lý yêu cầu xóa sớm”.
      </p>
      <SelectField
        label="Trạng thái"
        className="max-w-xs"
        value={status}
        onChange={(event) => go({ status: event.target.value as ErasureStatus | 'ALL' })}
      >
        <option value="ALL">Tất cả</option>
        {STATUSES.map((value) => (
          <option key={value} value={value}>
            {ERASURE_STATUS_LABEL[value]}
          </option>
        ))}
      </SelectField>
      {list.isPending ? (
        <p role="status" className="text-muted-foreground">
          Đang tải…
        </p>
      ) : list.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(list.error)}
        </p>
      ) : list.data.data.length === 0 ? (
        <p className="text-muted-foreground">Chưa có yêu cầu nào.</p>
      ) : (
        <>
          <ul className="grid gap-2">
            {list.data.data.map((item) => (
              <Row key={item.id} item={item} />
            ))}
          </ul>
          <Pagination
            page={page}
            limit={PAGE_SIZE}
            total={list.data.meta.total}
            onPage={(value) => go({ page: value })}
            label="Trang yêu cầu xóa sớm"
          />
        </>
      )}
    </div>
  )
}
