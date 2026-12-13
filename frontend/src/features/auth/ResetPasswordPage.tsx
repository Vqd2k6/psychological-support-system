import { useMutation } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { FormError, FormSuccess } from '@/components/FormAlert'
import { FormField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'

import { AuthCard } from './AuthCard'
import { PASSWORD_HINT, passwordProblems } from './password'

const linkClass = 'text-sm font-medium text-primary underline-offset-4 hover:underline'

/**
 * SCR-PUB-03 (phần 2): đặt mật khẩu mới.
 * Email gửi liên kết dạng `/reset-password#token=…`: phần sau `#` không đi tới server hay log của Nginx.
 * Đọc token xong thì xóa khỏi thanh địa chỉ để không nằm lại trong lịch sử trình duyệt.
 */
export function ResetPasswordPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token'))
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [fields, setFields] = useState<{ password?: string; confirm?: string }>({})

  useEffect(() => {
    if (location.hash) void navigate({ pathname: location.pathname, search: location.search }, { replace: true })
  }, [location.hash, location.pathname, location.search, navigate])

  const reset = useMutation({
    mutationFn: async (value: string) => {
      unwrap(await api.POST('/auth/reset-password', { body: { token: value, newPassword: password } }))
    },
  })

  if (!token) {
    return (
      <AuthCard title="Đặt lại mật khẩu">
        <div className="grid gap-4">
          <FormError>Liên kết không hợp lệ hoặc đã hết hạn.</FormError>
          <Link to="/forgot-password" className={linkClass}>
            Gửi lại liên kết đặt lại mật khẩu
          </Link>
        </div>
      </AuthCard>
    )
  }

  if (reset.isSuccess) {
    return (
      <AuthCard title="Đặt lại mật khẩu">
        <div className="grid gap-4">
          <FormSuccess>Đã đổi mật khẩu. Các phiên đăng nhập cũ đã kết thúc.</FormSuccess>
          <Link to="/login" className={linkClass}>
            Đăng nhập bằng mật khẩu mới
          </Link>
        </div>
      </AuthCard>
    )
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const problems = passwordProblems(password, confirm)
    setFields(problems)
    if (token && Object.keys(problems).length === 0) reset.mutate(token)
  }

  return (
    <AuthCard title="Đặt lại mật khẩu" description="Liên kết có hiệu lực 30 phút và chỉ dùng được một lần.">
      <form noValidate onSubmit={submit} className="grid gap-5">
        <FormField
          label="Mật khẩu mới"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          hint={PASSWORD_HINT}
          error={fields.password}
          required
        />
        <FormField
          label="Xác nhận mật khẩu"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          error={fields.confirm}
          required
        />
        {reset.isError ? (
          <div className="grid gap-2">
            <FormError>{errorMessage(reset.error)}</FormError>
            <Link to="/forgot-password" className={linkClass}>
              Gửi lại liên kết đặt lại mật khẩu
            </Link>
          </div>
        ) : null}
        <Button type="submit" disabled={reset.isPending}>
          {reset.isPending ? 'Đang lưu…' : 'Đặt mật khẩu mới'}
        </Button>
      </form>
    </AuthCard>
  )
}
