/** Mật khẩu 12–128 ký tự (FR-AUTH-02, FR-AUTH-03; `ActivateRequest`, `ResetPasswordRequest`). */
export const PASSWORD_MIN = 12
export const PASSWORD_MAX = 128

export const PASSWORD_HINT = `Từ ${PASSWORD_MIN} đến ${PASSWORD_MAX} ký tự. Nên có chữ hoa, chữ thường, số hoặc ký tự đặc biệt.`

export function passwordProblems(password: string, confirm: string): { password?: string; confirm?: string } {
  const problems: { password?: string; confirm?: string } = {}
  // Đếm theo ký tự Unicode, giống cách backend đếm độ dài chuỗi.
  const length = [...password].length
  if (length < PASSWORD_MIN) problems.password = `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự.`
  else if (length > PASSWORD_MAX) problems.password = `Mật khẩu tối đa ${PASSWORD_MAX} ký tự.`
  if (confirm !== password) problems.confirm = 'Mật khẩu xác nhận chưa khớp.'
  return problems
}
