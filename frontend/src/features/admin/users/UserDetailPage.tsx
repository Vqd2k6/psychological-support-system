import { useMutation, useQuery } from '@tanstack/react-query'
import { KeyRound, Lock, LockOpen, RotateCcw, Save, Send, UserX } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FormError } from '@/components/FormAlert'
import { FormField } from '@/components/FormField'
import { PageTitle } from '@/components/PageTitle'
import { Panel } from '@/components/Panel'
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
import { api, newIdempotencyKey } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { emailProblem, phoneProblem } from '@/lib/contact'
import { formatDateTime } from '@/lib/format'
import { formLevelError } from '@/lib/forms'
import { ROLE_LABEL } from '@/lib/roles'

import { isLoginLocked, USER_STATUS_LABEL } from '../labels'
import { userQuery, useRefreshAdmin, type AdminUser, type ManagerScopeInput } from '../queries'
import { assignmentBody, assignmentProblems, scopeInputs, scopeLabel, type Assignment } from './assignment'
import { AssignmentFields, ScopePicker } from './AssignmentFields'

function assignmentOf(user: AdminUser): Assignment {
  return {
    departmentId: user.department?.id ?? '',
    primaryPsychologistId: user.primaryPsychologist?.id ?? '',
    backupPsychologistId: user.backupPsychologist?.id ?? '',
    managerScopes: scopeInputs(user.managerScopes),
  }
}

const EDIT_FIELDS = [
  'fullName',
  'phoneNumber',
  'personalEmail',
  'departmentId',
  'primaryPsychologistId',
  'backupPsychologistId',
]

/** Sửa thông tin và phân công. Chỉ gửi trường đã đổi. */
function EditForm({ user }: { user: AdminUser }) {
  const refresh = useRefreshAdmin()
  const initial = {
    fullName: user.fullName,
    phoneNumber: user.phoneNumber ?? '',
    personalEmail: user.personalEmail ?? '',
    ...assignmentOf(user),
  }
  const [values, setValues] = useState(initial)
  const [problems, setProblems] = useState<Record<string, string>>({})
  const save = useMutation({
    mutationFn: async () => {
      const changed = (key: keyof typeof initial) => values[key] !== initial[key]
      const body = {
        ...(changed('fullName') ? { fullName: values.fullName.trim() } : {}),
        ...(changed('phoneNumber') ? { phoneNumber: values.phoneNumber.trim() || null } : {}),
        ...(changed('personalEmail') ? { personalEmail: values.personalEmail.trim() || null } : {}),
        ...(user.role === 'EMPLOYEE' && changed('departmentId') ? { departmentId: values.departmentId } : {}),
        ...(user.role === 'EMPLOYEE' && changed('primaryPsychologistId')
          ? { primaryPsychologistId: values.primaryPsychologistId }
          : {}),
        ...(user.role === 'EMPLOYEE' && changed('backupPsychologistId')
          ? { backupPsychologistId: values.backupPsychologistId }
          : {}),
      }
      if (Object.keys(body).length === 0) return null
      return unwrap(await api.PATCH('/admin/users/{id}', { params: { path: { id: user.id } }, body }))
    },
    onSuccess: async (result) => {
      toast.success(result ? 'Đã lưu thay đổi.' : 'Không có gì thay đổi.')
      await refresh()
    },
  })
  const fieldErrors = save.error instanceof ApiError ? save.error.fieldErrors() : {}
  const errors = { ...fieldErrors, ...problems }
  const formError = formLevelError(save.error, EDIT_FIELDS)
  const { fullName, phoneNumber, personalEmail, ...assignment } = values

  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const found = user.role === 'EMPLOYEE' ? assignmentProblems('EMPLOYEE', assignment) : {}
        if (!fullName.trim()) found.fullName = 'Hãy nhập họ tên.'
        const phoneError = phoneProblem(phoneNumber)
        if (phoneError) found.phoneNumber = phoneError
        const emailError = emailProblem(personalEmail)
        if (emailError) found.personalEmail = emailError
        setProblems(found)
        if (Object.keys(found).length === 0) save.mutate()
      }}
    >
      <FormField
        label="Họ tên"
        value={fullName}
        maxLength={150}
        error={errors.fullName}
        onChange={(event) => setValues({ ...values, fullName: event.target.value })}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField
          label="Số điện thoại"
          type="tel"
          value={phoneNumber}
          maxLength={30}
          error={errors.phoneNumber}
          onChange={(event) => setValues({ ...values, phoneNumber: event.target.value })}
        />
        <FormField
          label="Email riêng"
          type="email"
          value={personalEmail}
          maxLength={255}
          error={errors.personalEmail}
          onChange={(event) => setValues({ ...values, personalEmail: event.target.value })}
        />
      </div>
      {user.role === 'EMPLOYEE' ? (
        <AssignmentFields
          userRole="EMPLOYEE"
          value={assignment}
          errors={errors}
          onChange={(next) => {
            setValues({ ...values, ...next })
            setProblems({})
          }}
        />
      ) : null}
      {formError ? <FormError>{formError}</FormError> : null}
      <Button type="submit" className="w-fit" disabled={save.isPending}>
        <Save aria-hidden />
        Lưu thay đổi
      </Button>
    </form>
  )
}

function ScopesForm({ user }: { user: AdminUser }) {
  const refresh = useRefreshAdmin()
  const [scopes, setScopes] = useState<ManagerScopeInput[]>(scopeInputs(user.managerScopes))
  const [problem, setProblem] = useState<string | undefined>()
  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.PUT('/admin/users/{id}/manager-scopes', { params: { path: { id: user.id } }, body: { scopes } }),
      ),
    onSuccess: async () => {
      toast.success('Đã lưu phạm vi xem.')
      await refresh()
    },
  })
  const fieldErrors = save.error instanceof ApiError ? save.error.fieldErrors() : {}
  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (scopes.length === 0) return setProblem('Hãy chọn ít nhất một phạm vi xem.')
        setProblem(undefined)
        save.mutate()
      }}
    >
      <p className="text-sm text-muted-foreground">
        Hiện tại: {user.managerScopes.length > 0 ? user.managerScopes.map(scopeLabel).join(', ') : 'chưa có'}
      </p>
      <ScopePicker value={scopes} onChange={setScopes} error={problem ?? fieldErrors.scopes} />
      {formLevelError(save.error, ['scopes']) ? <FormError>{formLevelError(save.error, ['scopes'])}</FormError> : null}
      <Button type="submit" className="w-fit" disabled={save.isPending}>
        <Save aria-hidden />
        Lưu phạm vi
      </Button>
    </form>
  )
}

function AbsentToggle({ user }: { user: AdminUser }) {
  const refresh = useRefreshAdmin()
  const toggle = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.PATCH('/admin/users/{id}', { params: { path: { id: user.id } }, body: { isAbsent: !user.isAbsent } }),
      ),
    onSuccess: async () => {
      toast.success(user.isAbsent ? 'Đã bỏ đánh dấu vắng mặt.' : 'Đã đánh dấu vắng mặt.')
      await refresh()
    },
  })
  return (
    <div className="grid gap-2">
      <p>
        {user.isAbsent
          ? 'Đang vắng mặt: ca SOS mới chuyển thẳng sang Tâm lý viên còn lại.'
          : 'Đánh dấu khi người này nghỉ phép hoặc không liên lạc được, để ca SOS chuyển sang Tâm lý viên còn lại.'}
      </p>
      <p className="text-sm text-muted-foreground">
        Đánh dấu vắng mặt không cho Tâm lý viên khác xem hồ sơ. Muốn vậy, hãy mở “Nhân viên đang phụ trách” rồi chuyển
        giao.
      </p>
      {toggle.isError ? <FormError>{errorMessage(toggle.error)}</FormError> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          variant={user.isAbsent ? 'outline' : 'default'}
          disabled={toggle.isPending}
          onClick={() => toggle.mutate()}
        >
          {user.isAbsent ? 'Bỏ đánh dấu vắng mặt' : 'Đánh dấu vắng mặt'}
        </Button>
        <Button asChild variant="outline">
          <Link to={`/admin/users?psychologistId=${user.id}`}>Nhân viên đang phụ trách</Link>
        </Button>
      </div>
    </div>
  )
}

function ReactivateDialog({ user }: { user: AdminUser }) {
  const refresh = useRefreshAdmin()
  const [open, setOpen] = useState(false)
  const [assignment, setAssignment] = useState(assignmentOf(user))
  const [problems, setProblems] = useState<Record<string, string>>({})
  const reactivate = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/admin/users/{id}/reactivate', {
          params: { path: { id: user.id } },
          body: assignmentBody(user.role, assignment),
        }),
      ),
    onSuccess: async () => {
      setOpen(false)
      toast.success('Đã mở lại tài khoản và gửi mã mời mới.')
      await refresh()
    },
  })
  const fieldErrors = reactivate.error instanceof ApiError ? reactivate.error.fieldErrors() : {}
  const formError = formLevelError(reactivate.error, [
    'departmentId',
    'primaryPsychologistId',
    'backupPsychologistId',
    'managerScopes',
  ])
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setAssignment(assignmentOf(user))
        setProblems({})
        reactivate.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <RotateCcw aria-hidden />
          Mở lại tài khoản
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mở lại tài khoản {user.fullName}?</DialogTitle>
          <DialogDescription>
            Người này sẽ nhận mã mời mới để đăng nhập lại. Kiểm tra lại phân công trước khi mở.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            const found = assignmentProblems(user.role, assignment)
            setProblems(found)
            if (Object.keys(found).length === 0) reactivate.mutate()
          }}
        >
          <AssignmentFields
            userRole={user.role}
            value={assignment}
            errors={{ ...fieldErrors, ...problems }}
            onChange={(next) => {
              setAssignment(next)
              setProblems({})
            }}
          />
          {formError ? <FormError>{formError}</FormError> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Để sau
              </Button>
            </DialogClose>
            <Button type="submit" disabled={reactivate.isPending}>
              Mở lại
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AccountActions({ user }: { user: AdminUser }) {
  const refresh = useRefreshAdmin()
  const locked = isLoginLocked(user.lockedUntil)
  const deactivate = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST('/admin/users/{id}/deactivate', { params: { path: { id: user.id } } })),
    onSuccess: async () => {
      toast.success('Đã khóa tài khoản.')
      await refresh()
    },
  })
  const unlock = useMutation({
    mutationFn: async () => unwrap(await api.POST('/admin/users/{id}/unlock', { params: { path: { id: user.id } } })),
    onSuccess: async () => {
      toast.success('Đã gỡ khóa đăng nhập.')
      await refresh()
    },
  })
  const invite = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/admin/users/{id}/invitations', {
          params: { path: { id: user.id }, header: { 'Idempotency-Key': newIdempotencyKey() } },
        }),
      ).data,
    onSuccess: async (invitation) => {
      toast.success(`Đã gửi mã mời mới, hiệu lực đến ${formatDateTime(invitation.expiresAt)}.`)
      await refresh()
    },
  })
  const needsHandover = deactivate.error instanceof ApiError && deactivate.error.code === 'ERR-AUTH-006'

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {user.status === 'PENDING' ? (
          <Button variant="outline" disabled={invite.isPending} onClick={() => invite.mutate()}>
            <Send aria-hidden />
            Cấp lại mã mời
          </Button>
        ) : null}
        {locked ? (
          <Button variant="outline" disabled={unlock.isPending} onClick={() => unlock.mutate()}>
            <LockOpen aria-hidden />
            Gỡ khóa đăng nhập
          </Button>
        ) : null}
        {user.status === 'DEACTIVATED' ? (
          <ReactivateDialog user={user} />
        ) : (
          <ConfirmDialog
            trigger={
              <Button variant="destructive">
                <UserX aria-hidden />
                Khóa tài khoản
              </Button>
            }
            title={`Khóa tài khoản ${user.fullName}?`}
            description="Dùng khi người này nghỉ việc. Tài khoản không đăng nhập được nữa; dữ liệu được giữ và xóa theo chính sách lưu trữ."
            confirmDescription="Có thể mở lại sau, nhưng người này phải kích hoạt lại bằng mã mời mới."
            confirmLabel="Khóa tài khoản"
            destructive
            pending={deactivate.isPending}
            onConfirm={() => deactivate.mutateAsync()}
            onReset={() => deactivate.reset()}
            error={
              deactivate.isError ? (
                <>
                  {errorMessage(deactivate.error)}
                  {needsHandover ? (
                    <>
                      {' '}
                      <Link
                        to={`/admin/users?psychologistId=${user.id}`}
                        className="font-semibold underline underline-offset-4"
                      >
                        Mở danh sách nhân viên để chuyển giao
                      </Link>
                    </>
                  ) : null}
                </>
              ) : null
            }
          />
        )}
      </div>
      {invite.isError ? <FormError>{errorMessage(invite.error)}</FormError> : null}
      {unlock.isError ? <FormError>{errorMessage(unlock.error)}</FormError> : null}
    </div>
  )
}

/** SCR-ADM-02: chi tiết một tài khoản. Không hiện người này có hồ sơ tâm lý hay không. */
export function UserDetailPage() {
  const { id = '' } = useParams()
  const query = useQuery(userQuery(id))

  if (query.isPending) return <p role="status">Đang tải…</p>
  if (query.isError) {
    return (
      <p role="alert" className="text-destructive">
        {errorMessage(query.error)}
      </p>
    )
  }
  const user = query.data
  const locked = isLoginLocked(user.lockedUntil)

  return (
    <div key={user.id} className="grid gap-4">
      <Link to="/admin/users" className="w-fit text-primary underline underline-offset-4">
        ← Danh sách nhân sự
      </Link>
      <div className="grid gap-1">
        <PageTitle>{user.fullName}</PageTitle>
        <p className="break-all text-muted-foreground">
          {user.email} · {ROLE_LABEL[user.role]} · {USER_STATUS_LABEL[user.status]}
          {user.department ? ` · ${user.department.name}` : ''}
        </p>
        <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
          {user.status === 'PENDING' && user.inviteExpiresAt ? (
            <span className="flex items-center gap-1">
              <KeyRound aria-hidden className="size-4" />
              Mã mời hết hạn {formatDateTime(user.inviteExpiresAt)}
            </span>
          ) : null}
          {locked && user.lockedUntil ? (
            <span className="flex items-center gap-1">
              <Lock aria-hidden className="size-4" />
              Tạm khóa đăng nhập đến {formatDateTime(user.lockedUntil)}
            </span>
          ) : null}
          {user.deactivatedAt ? <span>Khóa lúc {formatDateTime(user.deactivatedAt)}</span> : null}
        </p>
      </div>
      {user.status === 'DEACTIVATED' ? null : (
        <Panel title="Thông tin và phân công">
          <EditForm key={user.updatedAt} user={user} />
        </Panel>
      )}
      {user.role === 'MANAGER' && user.status !== 'DEACTIVATED' ? (
        <Panel title="Phạm vi xem dashboard">
          <ScopesForm key={user.updatedAt} user={user} />
        </Panel>
      ) : null}
      {user.role === 'PSYCHOLOGIST' && user.status === 'ACTIVE' ? (
        <Panel title="Vắng mặt">
          <AbsentToggle user={user} />
        </Panel>
      ) : null}
      <Panel title="Tài khoản">
        <AccountActions user={user} />
      </Panel>
    </div>
  )
}
