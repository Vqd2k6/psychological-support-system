import type { ManagerScope, ManagerScopeInput, UserRole } from '../queries'

/** Phần gán theo vai trò: nhân viên có phòng ban và hai Tâm lý viên; Quản lý có phạm vi xem. */
export type Assignment = {
  departmentId: string
  primaryPsychologistId: string
  backupPsychologistId: string
  managerScopes: ManagerScopeInput[]
}

export const EMPTY_ASSIGNMENT: Assignment = {
  departmentId: '',
  primaryPsychologistId: '',
  backupPsychologistId: '',
  managerScopes: [],
}

/** Chặn ở giao diện những gì backend sẽ trả `ERR-AUTH-005` hoặc `422`. */
export function assignmentProblems(role: UserRole, value: Assignment): Record<string, string> {
  const problems: Record<string, string> = {}
  if (role === 'EMPLOYEE') {
    if (!value.departmentId) problems.departmentId = 'Hãy chọn phòng ban.'
    if (!value.primaryPsychologistId) problems.primaryPsychologistId = 'Hãy chọn Tâm lý viên chính.'
    if (!value.backupPsychologistId) problems.backupPsychologistId = 'Hãy chọn Tâm lý viên dự phòng.'
    else if (value.backupPsychologistId === value.primaryPsychologistId) {
      problems.backupPsychologistId = 'Tâm lý viên dự phòng phải khác Tâm lý viên chính.'
    }
  }
  if (role === 'MANAGER' && value.managerScopes.length === 0) {
    problems.managerScopes = 'Hãy chọn ít nhất một phạm vi xem.'
  }
  return problems
}

/** Các trường gửi lên theo vai trò; vai trò khác không gửi gì. */
export function assignmentBody(role: UserRole, value: Assignment) {
  if (role === 'EMPLOYEE') {
    return {
      departmentId: value.departmentId,
      primaryPsychologistId: value.primaryPsychologistId,
      backupPsychologistId: value.backupPsychologistId,
    }
  }
  if (role === 'MANAGER') return { managerScopes: value.managerScopes }
  return {}
}

/** Phạm vi đang có (dạng trả về) sang dạng gửi lên. */
export function scopeInputs(scopes: ManagerScope[]): ManagerScopeInput[] {
  return scopes.flatMap((scope): ManagerScopeInput[] => {
    if (scope.scopeType === 'COMPANY') return [{ scopeType: 'COMPANY' }]
    if (!scope.target) return []
    return scope.scopeType === 'GROUP'
      ? [{ scopeType: 'GROUP', groupId: scope.target.id }]
      : [{ scopeType: 'DEPARTMENT', departmentId: scope.target.id }]
  })
}

export function scopeKey(scope: ManagerScopeInput): string {
  if ('groupId' in scope) return `GROUP:${scope.groupId}`
  if ('departmentId' in scope) return `DEPARTMENT:${scope.departmentId}`
  return 'COMPANY'
}

export function scopeLabel(scope: ManagerScope): string {
  if (scope.scopeType === 'COMPANY') return 'Toàn công ty'
  const prefix = scope.scopeType === 'GROUP' ? 'Khối' : 'Phòng ban'
  return `${prefix} ${scope.target?.name ?? '(đã xóa)'}`
}
