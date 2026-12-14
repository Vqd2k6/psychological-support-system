import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'

import { SelectField } from '@/components/FormField'

import {
  activeDepartmentsQuery,
  activeGroupsQuery,
  psychologistsQuery,
  type ManagerScopeInput,
  type UserRole,
} from '../queries'
import { scopeKey, type Assignment } from './assignment'

type Props = {
  userRole: UserRole
  value: Assignment
  onChange: (next: Assignment) => void
  errors: Record<string, string | undefined>
  /** Bỏ Tâm lý viên này khỏi danh sách chọn (ví dụ chính người đang được sửa). */
  excludeId?: string
}

function PsychologistSelect(props: {
  label: string
  value: string
  error: string | undefined
  excludeId: string | undefined
  onChange: (id: string) => void
}) {
  const psychologists = useQuery(psychologistsQuery)
  return (
    <SelectField
      label={props.label}
      value={props.value}
      error={props.error}
      onChange={(event) => props.onChange(event.target.value)}
    >
      <option value="">Chọn Tâm lý viên</option>
      {(psychologists.data ?? [])
        .filter((person) => person.id !== props.excludeId)
        .map((person) => (
          <option key={person.id} value={person.id}>
            {person.fullName}
            {person.isAbsent ? ' (đang vắng mặt)' : ''}
          </option>
        ))}
    </SelectField>
  )
}

/** Chọn phạm vi xem: toàn công ty, hoặc một hay nhiều Khối/Phòng ban (không chọn kèm toàn công ty). */
export function ScopePicker({
  value,
  onChange,
  error,
}: {
  value: ManagerScopeInput[]
  onChange: (next: ManagerScopeInput[]) => void
  error: string | undefined
}) {
  const id = useId()
  const groups = useQuery(activeGroupsQuery)
  const departments = useQuery(activeDepartmentsQuery)
  const selected = new Set(value.map(scopeKey))
  const company = selected.has('COMPANY')

  function toggle(scope: ManagerScopeInput, checked: boolean) {
    if (scope.scopeType === 'COMPANY') return onChange(checked ? [scope] : [])
    const key = scopeKey(scope)
    onChange(checked ? [...value, scope] : value.filter((item) => scopeKey(item) !== key))
  }

  const box = (scope: ManagerScopeInput, text: string, disabled = false) => {
    const key = scopeKey(scope)
    return (
      <label key={key} className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          className="size-5"
          checked={selected.has(key)}
          disabled={disabled}
          onChange={(event) => toggle(scope, event.target.checked)}
        />
        {text}
      </label>
    )
  }

  return (
    <fieldset className="grid gap-1" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-1 font-medium">Phạm vi xem dashboard</legend>
      {box({ scopeType: 'COMPANY' }, 'Toàn công ty')}
      {(groups.data?.data ?? []).length > 0 ? <p className="mt-2 text-sm text-muted-foreground">Khối</p> : null}
      {(groups.data?.data ?? []).map((group) => box({ scopeType: 'GROUP', groupId: group.id }, group.name, company))}
      {(departments.data?.data ?? []).length > 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Phòng ban</p>
      ) : null}
      {(departments.data?.data ?? []).map((department) =>
        box({ scopeType: 'DEPARTMENT', departmentId: department.id }, department.name, company),
      )}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}

/** Các ô gán theo vai trò, dùng chung cho tạo tài khoản, sửa và mở lại tài khoản. */
export function AssignmentFields({ userRole, value, onChange, errors, excludeId }: Props) {
  const departments = useQuery({ ...activeDepartmentsQuery, enabled: userRole === 'EMPLOYEE' })
  if (userRole === 'EMPLOYEE') {
    return (
      <>
        <SelectField
          label="Phòng ban"
          value={value.departmentId}
          error={errors.departmentId}
          onChange={(event) => onChange({ ...value, departmentId: event.target.value })}
        >
          <option value="">Chọn phòng ban</option>
          {(departments.data?.data ?? []).map((department) => (
            <option key={department.id} value={department.id}>
              {department.name} ({department.code})
            </option>
          ))}
        </SelectField>
        <div className="grid gap-3 sm:grid-cols-2">
          <PsychologistSelect
            label="Tâm lý viên chính"
            value={value.primaryPsychologistId}
            error={errors.primaryPsychologistId}
            excludeId={excludeId}
            onChange={(id) => onChange({ ...value, primaryPsychologistId: id })}
          />
          <PsychologistSelect
            label="Tâm lý viên dự phòng"
            value={value.backupPsychologistId}
            error={errors.backupPsychologistId}
            excludeId={excludeId}
            onChange={(id) => onChange({ ...value, backupPsychologistId: id })}
          />
        </div>
      </>
    )
  }
  if (userRole === 'MANAGER') {
    return (
      <ScopePicker
        value={value.managerScopes}
        error={errors.managerScopes}
        onChange={(managerScopes) => onChange({ ...value, managerScopes })}
      />
    )
  }
  return null
}
