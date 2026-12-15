import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { FormError, FormSuccess } from '@/components/FormAlert'
import { FormField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { safeNext } from '@/lib/next'
import { ROLE_HOME, ROLE_LABEL, ROLES, type Role } from '@/lib/roles'

import { AuthCard } from './AuthCard'
import { formatCountdown, useCountdown } from './countdown'
import { meQuery } from './session'

/** Khóa đăng nhập 15 phút sau 5 lần sai (FR-AUTH-03); dùng khi thiếu header Retry-After. */
const DEFAULT_LOCK_SECONDS = 15 * 60

type Fields = { email?: string; password?: string }

/** SCR-PUB-01: đăng nhập theo khu vực vai trò. */
export function LoginPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const roleLabelId = useId()

  const [role, setRole] = useState<Role>('EMPLOYEE')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fields, setFields] = useState<Fields>({})
  const [error, setError] = useState<string | null>(null)
  const [lockedUntil, setLockedUntil] = useState<number | null>(null)
  const lockSeconds = useCountdown(lockedUntil)

  const login = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST('/auth/login', { body: { email: email.trim(), password, portalRole: role } })).data,
    onSuccess: async (profile) => {
      // Bỏ dữ liệu của phiên trước (nếu có) rồi mới ghi tài khoản mới.
      queryClient.clear()
      queryClient.setQueryData(meQuery.queryKey, profile)
      await navigate(safeNext(params.get('next'), profile.role) ?? ROLE_HOME[profile.role], { replace: true })
    },
    onError: (caught) => {
      setPassword('')
      if (caught instanceof ApiError && caught.status === 423) {
        setLockedUntil(Date.now() + (caught.retryAfter ?? DEFAULT_LOCK_SECONDS) * 1000)
      }
      if (caught instanceof ApiError && caught.status === 422) setFields(caught.fieldErrors())
      setError(errorMessage(caught))
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const missing: Fields = {}
    if (!email.trim()) missing.email = 'Hãy nhập email công ty.'
    if (!password) missing.password = 'Hãy nhập mật khẩu.'
    setFields(missing)
    setError(null)
    if (Object.keys(missing).length === 0) login.mutate()
  }

  const locked = lockSeconds > 0

  return (
    <AuthCard scene="welcome" title="Đăng nhập" description="Chọn khu vực của bạn rồi đăng nhập bằng email công ty.">
      <form noValidate onSubmit={submit} className="grid gap-5">
        {params.get('expired') ? (
          <FormSuccess>Phiên làm việc đã kết thúc do không thao tác. Vui lòng đăng nhập lại.</FormSuccess>
        ) : null}

        <div className="grid gap-2">
          <Label id={roleLabelId} asChild>
            <span>Khu vực</span>
          </Label>
          <RadioGroup
            aria-labelledby={roleLabelId}
            value={role}
            onValueChange={(value) => setRole(value as Role)}
            className="grid grid-cols-2 gap-2"
          >
            {ROLES.map((item) => (
              <Label
                key={item}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-input px-3 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-secondary"
              >
                <RadioGroupItem value={item} />
                {ROLE_LABEL[item]}
              </Label>
            ))}
          </RadioGroup>
        </div>

        <FormField
          label="Email công ty"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fields.email}
          required
        />
        <FormField
          label="Mật khẩu"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fields.password}
          required
        />

        {locked ? (
          <FormError>
            Tài khoản đang tạm khóa đăng nhập để bảo vệ bạn. Thử lại sau <strong>{formatCountdown(lockSeconds)}</strong>
            .
          </FormError>
        ) : error ? (
          <FormError>{error}</FormError>
        ) : null}

        <Button type="submit" disabled={login.isPending || locked}>
          {login.isPending ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </Button>

        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <Link to="/activate" className="font-medium text-primary underline-offset-4 hover:underline">
            Tôi có mã mời
          </Link>
          <Link to="/forgot-password" className="font-medium text-primary underline-offset-4 hover:underline">
            Quên mật khẩu
          </Link>
        </div>
      </form>
    </AuthCard>
  )
}
