import { useMutation } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { FormField, SelectField } from '@/components/FormField'
import { PageTitle } from '@/components/PageTitle'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { emailProblem, phoneProblem } from '@/lib/contact'
import { api } from '@/lib/api/client'
import { ApiError, unwrap } from '@/lib/api/errors'
import { formLevelError, useKeyFor, without } from '@/lib/forms'
import { ROLE_LABEL, ROLES } from '@/lib/roles'

import { useRefreshAdmin, type UserRole } from '../queries'
import { assignmentBody, assignmentProblems, EMPTY_ASSIGNMENT, type Assignment } from './assignment'
import { AssignmentFields } from './AssignmentFields'

const FIELDS = [
  'fullName',
  'email',
  'role',
  'phoneNumber',
  'personalEmail',
  'departmentId',
  'primaryPsychologistId',
  'backupPsychologistId',
  'managerScopes',
]

const ROLE_HINT: Record<UserRole, string> = {
  EMPLOYEE: 'Chia sẻ ở mục Trò chuyện (tự đánh giá), thư giãn và nhận hỗ trợ từ Tâm lý viên.',
  PSYCHOLOGIST: 'Nhận bài gửi và ca SOS của nhân viên được phân công.',
  MANAGER: 'Chỉ xem dashboard ẩn danh trong phạm vi được gán.',
  ADMIN: 'Quản lý tài khoản và cấu hình; không xem nội dung tâm lý.',
}

/** SCR-ADM-02: tạo một tài khoản. Hệ thống gửi mã mời tới email công ty. */
export function NewUserPage() {
  const navigate = useNavigate()
  const refresh = useRefreshAdmin()
  const idempotency = useKeyFor()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<UserRole>('EMPLOYEE')
  const [phone, setPhone] = useState('')
  const [personalEmail, setPersonalEmail] = useState('')
  const [assignment, setAssignment] = useState<Assignment>(EMPTY_ASSIGNMENT)
  const [problems, setProblems] = useState<Record<string, string>>({})

  const create = useMutation({
    mutationFn: async () => {
      const body = {
        fullName: fullName.trim(),
        email: email.trim(),
        role,
        phoneNumber: phone.trim() || null,
        personalEmail: personalEmail.trim() || null,
        ...assignmentBody(role, assignment),
      }
      return unwrap(
        await api.POST('/admin/users', { params: { header: { 'Idempotency-Key': idempotency.keyFor(body) } }, body }),
      ).data
    },
    onSuccess: async (user) => {
      idempotency.reset()
      toast.success(`Đã tạo tài khoản và gửi mã mời tới ${user.email}.`)
      await refresh()
      await navigate(`/admin/users/${user.id}`)
    },
  })
  const error = create.error instanceof ApiError ? create.error : null
  const fieldErrors = error?.fieldErrors() ?? {}
  const duplicate = error?.code === 'ERR-ADM-001' ? error.message : undefined
  const errors: Record<string, string | undefined> = {
    ...fieldErrors,
    ...(duplicate ? { email: duplicate } : {}),
    ...problems,
  }
  const formError = duplicate ? null : formLevelError(create.error, FIELDS)

  return (
    <div className="grid gap-4">
      <Link to="/admin/users" className="w-fit text-primary underline underline-offset-4">
        ← Danh sách nhân sự
      </Link>
      <PageTitle>Tạo tài khoản</PageTitle>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          const found = assignmentProblems(role, assignment)
          if (!fullName.trim()) found.fullName = 'Hãy nhập họ tên.'
          if (!email.trim()) found.email = 'Hãy nhập email công ty.'
          else if (emailProblem(email)) found.email = emailProblem(email) ?? ''
          const phoneError = phoneProblem(phone)
          if (phoneError) found.phoneNumber = phoneError
          const personalError = emailProblem(personalEmail)
          if (personalError) found.personalEmail = personalError
          setProblems(found)
          if (Object.keys(found).length === 0) create.mutate()
        }}
      >
        <Panel title="Thông tin">
          <FormField
            label="Họ tên"
            value={fullName}
            maxLength={150}
            autoComplete="off"
            error={errors.fullName}
            onChange={(event) => {
              setFullName(event.target.value)
              setProblems((current) => without(current, 'fullName'))
            }}
          />
          <FormField
            label="Email công ty"
            type="email"
            value={email}
            maxLength={255}
            autoComplete="off"
            hint="Mã mời được gửi tới email này."
            error={errors.email}
            onChange={(event) => {
              setEmail(event.target.value)
              setProblems((current) => without(current, 'email'))
              if (duplicate) create.reset()
            }}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              label="Số điện thoại (không bắt buộc)"
              type="tel"
              value={phone}
              maxLength={30}
              error={errors.phoneNumber}
              onChange={(event) => setPhone(event.target.value)}
            />
            <FormField
              label="Email riêng (không bắt buộc)"
              type="email"
              value={personalEmail}
              maxLength={255}
              error={errors.personalEmail}
              onChange={(event) => setPersonalEmail(event.target.value)}
            />
          </div>
        </Panel>
        <Panel title="Vai trò và phân công">
          <SelectField
            label="Vai trò"
            value={role}
            hint={ROLE_HINT[role]}
            error={errors.role}
            onChange={(event) => {
              setRole(event.target.value as UserRole)
              setProblems({})
            }}
          >
            {ROLES.map((value) => (
              <option key={value} value={value}>
                {ROLE_LABEL[value]}
              </option>
            ))}
          </SelectField>
          <AssignmentFields
            userRole={role}
            value={assignment}
            errors={errors}
            onChange={(next) => {
              setAssignment(next)
              setProblems({})
            }}
          />
        </Panel>
        {formError ? <FormError>{formError}</FormError> : null}
        <Button type="submit" className="w-fit" disabled={create.isPending}>
          <UserPlus aria-hidden />
          Tạo và gửi mã mời
        </Button>
      </form>
    </div>
  )
}
