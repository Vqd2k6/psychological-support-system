import { useMutation, useQuery } from '@tanstack/react-query'
import { Pencil, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { FormField, SelectField } from '@/components/FormField'
import { PageTitle } from '@/components/PageTitle'
import { Pagination } from '@/components/Pagination'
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
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { formLevelError, useKeyFor, without } from '@/lib/forms'

import {
  activeGroupsQuery,
  departmentsQuery,
  groupsQuery,
  PAGE_SIZE,
  useRefreshAdmin,
  type Department,
  type DepartmentGroup,
} from './queries'

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{0,39}$/
type Kind = 'department' | 'group'
type Unit = { kind: 'department'; item: Department } | { kind: 'group'; item: DepartmentGroup }
type Values = { code: string; name: string; groupId: string; isActive: boolean }

const WORD: Record<Kind, string> = { department: 'phòng ban', group: 'khối' }

function codeProblem(code: string): string | null {
  if (!code) return 'Hãy nhập mã.'
  return CODE_PATTERN.test(code) ? null : 'Mã chỉ gồm chữ in hoa, số và dấu gạch ngang, tối đa 40 ký tự.'
}

/** Tạo hoặc sửa một phòng ban/khối. Sửa thì chỉ gửi trường đã đổi. */
function UnitDialog({ kind, unit }: { kind: Kind; unit?: Unit }) {
  const [open, setOpen] = useState(false)
  const initial: Values = {
    code: unit?.item.code ?? '',
    name: unit?.item.name ?? '',
    groupId: unit?.kind === 'department' ? (unit.item.group?.id ?? '') : '',
    isActive: unit?.item.isActive ?? true,
  }
  const [values, setValues] = useState(initial)
  const [problems, setProblems] = useState<Record<string, string>>({})
  const groups = useQuery({ ...activeGroupsQuery, enabled: open && kind === 'department' })
  const idempotency = useKeyFor()
  const refresh = useRefreshAdmin()

  const save = useMutation({
    mutationFn: async () => {
      const groupId = values.groupId || null
      if (unit?.kind === 'department') {
        const body = {
          ...(values.code !== initial.code ? { code: values.code } : {}),
          ...(values.name !== initial.name ? { name: values.name } : {}),
          ...(values.groupId !== initial.groupId ? { groupId } : {}),
          ...(values.isActive !== initial.isActive ? { isActive: values.isActive } : {}),
        }
        return unwrap(await api.PATCH('/admin/departments/{id}', { params: { path: { id: unit.item.id } }, body }))
      }
      if (unit?.kind === 'group') {
        const body = {
          ...(values.code !== initial.code ? { code: values.code } : {}),
          ...(values.name !== initial.name ? { name: values.name } : {}),
          ...(values.isActive !== initial.isActive ? { isActive: values.isActive } : {}),
        }
        return unwrap(
          await api.PATCH('/admin/department-groups/{id}', { params: { path: { id: unit.item.id } }, body }),
        )
      }
      if (kind === 'department') {
        const body = { code: values.code, name: values.name, groupId }
        return unwrap(
          await api.POST('/admin/departments', {
            params: { header: { 'Idempotency-Key': idempotency.keyFor(body) } },
            body,
          }),
        )
      }
      const body = { code: values.code, name: values.name }
      return unwrap(
        await api.POST('/admin/department-groups', {
          params: { header: { 'Idempotency-Key': idempotency.keyFor(body) } },
          body,
        }),
      )
    },
    onSuccess: async () => {
      idempotency.reset()
      setOpen(false)
      toast.success(unit ? `Đã lưu ${WORD[kind]}.` : `Đã tạo ${WORD[kind]}.`)
      await refresh()
    },
  })

  const error = save.error instanceof ApiError ? save.error : null
  const fieldErrors = error?.fieldErrors() ?? {}
  const codeError = problems.code ?? (error?.code === 'ERR-ADM-007' ? error.message : fieldErrors.code)
  const formError = error?.code === 'ERR-ADM-007' ? null : formLevelError(save.error, ['code', 'name', 'groupId'])

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setValues(initial)
        setProblems({})
        save.reset()
      }}
    >
      <DialogTrigger asChild>
        {unit ? (
          <Button variant="outline" size="sm" className="min-h-11" aria-label={`Sửa ${unit.item.name}`}>
            <Pencil aria-hidden />
            Sửa
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden />
            Thêm {WORD[kind]}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{unit ? `Sửa ${WORD[kind]} ${unit.item.name}` : `Thêm ${WORD[kind]}`}</DialogTitle>
          <DialogDescription>Mã dùng trong tệp import nhân sự và phạm vi xem của Quản lý.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            const found: Record<string, string> = {}
            const code = codeProblem(values.code)
            if (code) found.code = code
            if (!values.name.trim()) found.name = 'Hãy nhập tên.'
            setProblems(found)
            if (Object.keys(found).length === 0) save.mutate()
          }}
        >
          <FormField
            label="Mã"
            value={values.code}
            maxLength={40}
            autoCapitalize="characters"
            hint="Ví dụ: KT, NHAN-SU"
            error={codeError}
            onChange={(event) => {
              setValues({ ...values, code: event.target.value.toUpperCase() })
              setProblems((current) => without(current, 'code'))
            }}
          />
          <FormField
            label="Tên"
            value={values.name}
            maxLength={120}
            required
            error={problems.name ?? fieldErrors.name}
            onChange={(event) => setValues({ ...values, name: event.target.value })}
          />
          {kind === 'department' ? (
            <SelectField
              label="Thuộc khối"
              value={values.groupId}
              error={fieldErrors.groupId}
              onChange={(event) => setValues({ ...values, groupId: event.target.value })}
            >
              <option value="">Không thuộc khối nào</option>
              {(groups.data?.data ?? []).map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name} ({group.code})
                </option>
              ))}
            </SelectField>
          ) : null}
          {unit ? (
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="size-5"
                checked={values.isActive}
                onChange={(event) => setValues({ ...values, isActive: event.target.checked })}
              />
              Đang hoạt động
            </label>
          ) : null}
          {unit && initial.isActive && !values.isActive ? (
            <p className="text-sm text-muted-foreground">
              Ngừng hoạt động thì không chọn được {WORD[kind]} này cho tài khoản mới. Cần chuyển hết nhân sự
              {kind === 'group' ? ' và phòng ban' : ''} sang nơi khác trước.
            </p>
          ) : null}
          {formError ? <FormError>{formError}</FormError> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Để sau
              </Button>
            </DialogClose>
            <Button type="submit" disabled={save.isPending}>
              {unit ? 'Lưu' : 'Tạo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Status({ active }: { active: boolean }) {
  return active ? (
    <span className="text-primary">Đang hoạt động</span>
  ) : (
    <span className="text-muted-foreground">Ngừng hoạt động</span>
  )
}

function SearchBox({ value, onSearch, label }: { value: string; onSearch: (q: string) => void; label: string }) {
  return (
    <form
      role="search"
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        onSearch(String(new FormData(event.currentTarget).get('q') ?? '').trim())
      }}
    >
      <Input name="q" aria-label={label} placeholder="Tìm theo mã hoặc tên" defaultValue={value} maxLength={100} />
      <Button type="submit" variant="outline">
        <Search aria-hidden />
        Tìm
      </Button>
    </form>
  )
}

function DepartmentList({ q, page, onPage }: { q: string; page: number; onPage: (page: number) => void }) {
  const list = useQuery(departmentsQuery({ page, ...(q ? { q } : {}) }))
  if (list.isPending) return <p role="status">Đang tải…</p>
  if (list.isError)
    return (
      <p role="alert" className="text-destructive">
        {errorMessage(list.error)}
      </p>
    )
  if (list.data.data.length === 0) return <p className="text-muted-foreground">Chưa có phòng ban nào.</p>
  return (
    <>
      <ul className="grid gap-2 md:grid-cols-2">
        {list.data.data.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4">
            <span className="grid gap-1">
              <span className="font-semibold">
                {item.name} <span className="font-normal text-muted-foreground">· {item.code}</span>
              </span>
              <span className="text-sm text-muted-foreground">
                {item.group ? `Khối ${item.group.name}` : 'Không thuộc khối'} · {item.activeUserCount} nhân sự đang hoạt
                động
              </span>
              <span className="text-sm">
                <Status active={item.isActive} />
              </span>
            </span>
            <UnitDialog kind="department" unit={{ kind: 'department', item }} />
          </li>
        ))}
      </ul>
      <Pagination page={page} limit={PAGE_SIZE} total={list.data.meta.total} onPage={onPage} label="Trang phòng ban" />
    </>
  )
}

function GroupList({ q, page, onPage }: { q: string; page: number; onPage: (page: number) => void }) {
  const list = useQuery(groupsQuery({ page, ...(q ? { q } : {}) }))
  if (list.isPending) return <p role="status">Đang tải…</p>
  if (list.isError)
    return (
      <p role="alert" className="text-destructive">
        {errorMessage(list.error)}
      </p>
    )
  if (list.data.data.length === 0) return <p className="text-muted-foreground">Chưa có khối nào.</p>
  return (
    <>
      <ul className="grid gap-2 md:grid-cols-2">
        {list.data.data.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4">
            <span className="grid gap-1">
              <span className="font-semibold">
                {item.name} <span className="font-normal text-muted-foreground">· {item.code}</span>
              </span>
              <span className="text-sm text-muted-foreground">{item.departmentCount} phòng ban</span>
              <span className="text-sm">
                <Status active={item.isActive} />
              </span>
            </span>
            <UnitDialog kind="group" unit={{ kind: 'group', item }} />
          </li>
        ))}
      </ul>
      <Pagination page={page} limit={PAGE_SIZE} total={list.data.meta.total} onPage={onPage} label="Trang khối" />
    </>
  )
}

/** SCR-ADM-03: phòng ban và khối. Phạm vi xem của Quản lý gán ở trang nhân sự của từng người. */
export function DepartmentsPage() {
  const [params, setParams] = useSearchParams()
  const tab: Kind = params.get('tab') === 'groups' ? 'group' : 'department'
  const q = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const go = (next: { tab?: Kind; q?: string; page?: number }) => {
    const target = next.tab ?? tab
    setParams({
      ...(target === 'group' ? { tab: 'groups' } : {}),
      ...((next.q ?? (next.tab ? '' : q)) ? { q: next.q ?? q } : {}),
      ...((next.page ?? 1) > 1 ? { page: String(next.page) } : {}),
    })
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>Phòng ban & Khối</PageTitle>
        <UnitDialog key={tab} kind={tab} />
      </div>
      <Tabs value={tab} onValueChange={(value) => go({ tab: value as Kind })}>
        <TabsList>
          <TabsTrigger value="department">Phòng ban</TabsTrigger>
          <TabsTrigger value="group">Khối</TabsTrigger>
        </TabsList>
        <TabsContent value="department" className="grid gap-3">
          <SearchBox value={q} label="Tìm phòng ban" onSearch={(value) => go({ q: value })} />
          <DepartmentList q={q} page={page} onPage={(value) => go({ page: value })} />
        </TabsContent>
        <TabsContent value="group" className="grid gap-3">
          <SearchBox value={q} label="Tìm khối" onSearch={(value) => go({ q: value })} />
          <GroupList q={q} page={page} onPage={(value) => go({ page: value })} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
