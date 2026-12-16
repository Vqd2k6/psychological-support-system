import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'

import { DemoAiNotice } from '@/components/DemoAiNotice'
import { FormError } from '@/components/FormAlert'
import { FormField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { ROLE_HOME } from '@/lib/roles'

import { AuthCard } from './AuthCard'
import { CONSENT_ITEMS, CONSENT_LABEL, CONSENT_VERSION } from './consent'
import { PASSWORD_HINT, passwordProblems } from './password'
import { meQuery } from './session'

type Fields = { email?: string; inviteCode?: string; password?: string; confirm?: string }

/** SCR-PUB-02: kích hoạt bằng mã mời 72 giờ, kèm đồng thuận bảo mật (FR-AUTH-02). */
export function ActivatePage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const consentTitleId = useId()
  const consentBoxId = useId()

  const [email, setEmail] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [consent, setConsent] = useState(false)
  const [fields, setFields] = useState<Fields>({})
  const [error, setError] = useState<string | null>(null)

  const activate = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/auth/activate', {
          body: {
            email: email.trim(),
            inviteCode: inviteCode.trim(),
            password,
            consentAccepted: true,
            consentVersion: CONSENT_VERSION,
          },
        }),
      ).data,
    onSuccess: async (profile) => {
      // Kích hoạt thành công thì backend đăng nhập luôn (đặt cookie phiên).
      queryClient.clear()
      queryClient.setQueryData(meQuery.queryKey, profile)
      await navigate(ROLE_HOME[profile.role], { replace: true })
    },
    onError: (caught) => {
      if (caught instanceof ApiError && caught.status === 422) setFields(caught.fieldErrors())
      setError(errorMessage(caught))
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const problems: Fields = { ...passwordProblems(password, confirm) }
    if (!email.trim()) problems.email = 'Hãy nhập email công ty.'
    if (!inviteCode.trim()) problems.inviteCode = 'Hãy nhập mã mời trong email.'
    setFields(problems)
    setError(null)
    if (consent && Object.keys(problems).length === 0) activate.mutate()
  }

  return (
    <AuthCard
      wide
      title="Kích hoạt tài khoản"
      description="Nhập mã mời trong email (hiệu lực 72 giờ, dùng một lần) và đặt mật khẩu của bạn."
    >
      <form noValidate onSubmit={submit} className="grid gap-5">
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
          label="Mã mời"
          autoComplete="one-time-code"
          placeholder="WW-..."
          value={inviteCode}
          onChange={(event) => setInviteCode(event.target.value)}
          error={fields.inviteCode}
          required
        />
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

        <section aria-labelledby={consentTitleId} className="grid gap-3">
          <h2 id={consentTitleId} className="text-lg font-semibold">
            Bảo mật và sử dụng thông tin
          </h2>
          <DemoAiNotice className="rounded-md" />
          {/* Vùng cuộn nhận focus để cuộn được bằng bàn phím. */}
          <div
            id={consentBoxId}
            tabIndex={0}
            role="region"
            aria-labelledby={consentTitleId}
            className="max-h-72 overflow-y-auto rounded-md border bg-muted p-4 text-sm"
          >
            <ol className="grid list-decimal gap-2 pl-5">
              {CONSENT_ITEMS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          </div>
          <Label className="flex items-start gap-3 font-normal">
            <Checkbox
              checked={consent}
              onCheckedChange={(value) => setConsent(value === true)}
              aria-describedby={consentBoxId}
              className="mt-0.5"
            />
            {CONSENT_LABEL}
          </Label>
        </section>

        {error ? <FormError>{error}</FormError> : null}

        {/* Khóa tới khi tích đồng thuận (FR-AUTH-02). */}
        <Button type="submit" disabled={!consent || activate.isPending}>
          {activate.isPending ? 'Đang kích hoạt…' : 'Tiếp tục'}
        </Button>
      </form>
    </AuthCard>
  )
}
