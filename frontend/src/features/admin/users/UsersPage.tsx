import { useQuery } from '@tanstack/react-query'
import { FileUp, Search, UserPlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'

import { SelectField } from '@/components/FormField'
import { PageTitle } from '@/components/PageTitle'
import { Pagination } from '@/components/Pagination'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'
import { ROLE_LABEL, ROLES } from '@/lib/roles'

import { isLoginLocked, USER_STATUS_LABEL } from '../labels'
import {
  activeDepartmentsQuery,
  PAGE_SIZE,
  psychologistsQuery,
  usersQuery,
  type AdminUser,
  type UserFilters,
  type UserRole,
  type UserStatus,
} from '../queries'
import { HandoverDialog } from './HandoverDialog'

const STATUSES: UserStatus[] = ['PENDING', 'ACTIVE', 'DEACTIVATED']

function readFilters(params: URLSearchParams): UserFilters {
  const role = params.get('role') as UserRole | null
  const status = params.get('status') as UserStatus | null
  return {
    page: Math.max(1, Number(params.get('page')) || 1),
    limit: PAGE_SIZE,
    ...(params.get('q') ? { q: params.get('q') ?? '' } : {}),
    ...(role && ROLES.includes(role) ? { role } : {}),
    ...(status && STATUSES.includes(status) ? { status } : {}),
    ...(params.get('departmentId') ? { departmentId: params.get('departmentId') ?? '' } : {}),
    ...(params.get('psychologistId') ? { psychologistId: params.get('psychologistId') ?? '' } : {}),
  }
}

function Flags({ user }: { user: AdminUser }) {
  const locked = isLoginLocked(user.lockedUntil)
  return (
    <span className="flex flex-wrap gap-1">
      <span
        className={
          user.status === 'ACTIVE'
            ? 'text-primary'
            : user.status === 'DEACTIVATED'
              ? 'text-muted-foreground line-through decoration-1'
              : 'text-foreground'
        }
      >
        {USER_STATUS_LABEL[user.status]}
      </span>
      {user.isAbsent ? <span className="rounded-full border border-sos px-2 text-sm text-sos">Vắng mặt</span> : null}
      {locked && user.lockedUntil ? (
        <span className="rounded-full border px-2 text-sm">
          Tạm khóa đăng nhập đến {formatDateTime(user.lockedUntil)}
        </span>
      ) : null}
    </span>
  )
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <td className="align-top max-md:flex max-md:gap-2 md:px-3 md:py-3">
      <span className="text-muted-foreground md:hidden">{label}:</span>
      {children}
    </td>
  )
}

/** SCR-ADM-02: danh sách nhân sự, lọc theo vai trò, trạng thái, phòng ban, Tâm lý viên phụ trách. */
export function UsersPage() {
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const list = useQuery(usersQuery(filters))
  const departments = useQuery(activeDepartmentsQuery)
  const psychologists = useQuery(psychologistsQuery)
  const [selected, setSelected] = useState<string[]>([])
  const selectable = Boolean(filters.psychologistId)

  function update(next: Record<string, string>) {
    const merged = Object.fromEntries(
      Object.entries({ ...Object.fromEntries(params), ...next, page: next.page ?? '' }).filter(([, value]) => value),
    )
    setSelected([])
    setParams(merged)
  }

  const rows = list.data?.data ?? []
  const employees = rows.filter((user) => user.role === 'EMPLOYEE')

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>Nhân sự</PageTitle>
        <div className="flex flex-wrap gap-2">
          <HandoverDialog
            key={filters.psychologistId ?? ''}
            fromId={filters.psychologistId ?? ''}
            employeeIds={selected}
            onDone={() => setSelected([])}
          />
          <Button asChild variant="outline">
            <Link to="/admin/users/import">
              <FileUp aria-hidden />
              Import
            </Link>
          </Button>
          <Button asChild>
            <Link to="/admin/users/new">
              <UserPlus aria-hidden />
              Tạo tài khoản
            </Link>
          </Button>
        </div>
      </div>

      <form
        role="search"
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          update({ q: String(new FormData(event.currentTarget).get('q') ?? '').trim() })
        }}
      >
        <Input
          key={filters.q ?? ''}
          name="q"
          aria-label="Tìm theo tên hoặc email"
          placeholder="Tìm theo tên hoặc email"
          defaultValue={filters.q ?? ''}
          maxLength={100}
        />
        <Button type="submit" variant="outline">
          <Search aria-hidden />
          Tìm
        </Button>
      </form>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField
          label="Vai trò"
          value={filters.role ?? ''}
          onChange={(event) => update({ role: event.target.value })}
        >
          <option value="">Tất cả</option>
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {ROLE_LABEL[role]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Trạng thái"
          value={filters.status ?? ''}
          onChange={(event) => update({ status: event.target.value })}
        >
          <option value="">Tất cả</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {USER_STATUS_LABEL[status]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Phòng ban"
          value={filters.departmentId ?? ''}
          onChange={(event) => update({ departmentId: event.target.value })}
        >
          <option value="">Tất cả</option>
          {(departments.data?.data ?? []).map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Tâm lý viên phụ trách"
          value={filters.psychologistId ?? ''}
          hint={selectable ? 'Chọn nhân viên trong bảng để chuyển giao một phần.' : undefined}
          onChange={(event) => update({ psychologistId: event.target.value })}
        >
          <option value="">Tất cả</option>
          {(psychologists.data ?? []).map((person) => (
            <option key={person.id} value={person.id}>
              {person.fullName}
            </option>
          ))}
        </SelectField>
      </div>

      {list.isPending ? (
        <p role="status" className="text-muted-foreground">
          Đang tải…
        </p>
      ) : list.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(list.error)}
        </p>
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground">Không có tài khoản nào khớp bộ lọc.</p>
      ) : (
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Danh sách nhân sự, {list.data.meta.total} người</caption>
          <thead className="max-md:sr-only">
            <tr className="border-b text-sm text-muted-foreground">
              {selectable ? (
                <th scope="col" className="px-3 py-2">
                  <input
                    type="checkbox"
                    className="size-5"
                    aria-label="Chọn tất cả nhân viên trong trang"
                    checked={employees.length > 0 && employees.every((user) => selected.includes(user.id))}
                    onChange={(event) => setSelected(event.target.checked ? employees.map((user) => user.id) : [])}
                  />
                </th>
              ) : null}
              <th scope="col" className="px-3 py-2 font-medium">
                Họ tên
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Vai trò
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Phòng ban
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Trạng thái
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Tâm lý viên
              </th>
            </tr>
          </thead>
          <tbody className="max-md:grid max-md:gap-2">
            {rows.map((user) => (
              <tr
                key={user.id}
                className="max-md:grid max-md:gap-1 max-md:rounded-xl max-md:border max-md:bg-card max-md:p-3 md:border-b"
              >
                {selectable ? (
                  <td className="align-top md:px-3 md:py-3">
                    {user.role === 'EMPLOYEE' ? (
                      <input
                        type="checkbox"
                        className="size-5"
                        aria-label={`Chọn ${user.fullName}`}
                        checked={selected.includes(user.id)}
                        onChange={(event) =>
                          setSelected((current) =>
                            event.target.checked ? [...current, user.id] : current.filter((id) => id !== user.id),
                          )
                        }
                      />
                    ) : null}
                  </td>
                ) : null}
                <td className="align-top md:px-3 md:py-3">
                  <Link
                    to={`/admin/users/${user.id}`}
                    className="font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    {user.fullName}
                  </Link>
                  <span className="block text-sm break-all text-muted-foreground">{user.email}</span>
                </td>
                <Cell label="Vai trò">{ROLE_LABEL[user.role]}</Cell>
                <Cell label="Phòng ban">{user.department?.name ?? '—'}</Cell>
                <Cell label="Trạng thái">
                  <Flags user={user} />
                </Cell>
                <Cell label="Tâm lý viên">
                  {user.role === 'EMPLOYEE' ? (
                    <span className="text-sm">
                      Chính: {user.primaryPsychologist?.fullName ?? '—'}
                      <br />
                      Dự phòng: {user.backupPsychologist?.fullName ?? '—'}
                    </span>
                  ) : (
                    '—'
                  )}
                </Cell>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pagination
        page={filters.page ?? 1}
        limit={PAGE_SIZE}
        total={list.data?.meta.total ?? 0}
        onPage={(page) => update({ page: String(page) })}
        label="Trang danh sách nhân sự"
      />
    </div>
  )
}
