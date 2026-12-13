import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { FormError, FormSuccess } from '@/components/FormAlert'
import { FormField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'

import { AuthCard } from './AuthCard'

/** Luôn cùng một câu, dù email có tồn tại hay không (chống dò tài khoản, SCR-PUB-03). */
export const RESET_SENT =
  'Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi. Liên kết có hiệu lực 30 phút.'

/** SCR-PUB-03 (phần 1): yêu cầu email đặt lại mật khẩu. */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()

  const request = useMutation({
    mutationFn: async () => {
      unwrap(await api.POST('/auth/forgot-password', { body: { email: email.trim() } }))
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!email.trim()) {
      setFieldError('Hãy nhập email công ty.')
      return
    }
    setFieldError(undefined)
    request.mutate()
  }

  return (
    <AuthCard title="Quên mật khẩu" description="Nhập email công ty, chúng tôi sẽ gửi liên kết đặt lại mật khẩu.">
      <form noValidate onSubmit={submit} className="grid gap-5">
        <FormField
          label="Email công ty"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldError}
          required
        />
        {request.isSuccess ? <FormSuccess>{RESET_SENT}</FormSuccess> : null}
        {request.isError ? <FormError>{errorMessage(request.error)}</FormError> : null}
        <Button type="submit" disabled={request.isPending}>
          {request.isPending ? 'Đang gửi…' : 'Gửi hướng dẫn'}
        </Button>
        <Link to="/login" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          Quay lại đăng nhập
        </Link>
      </form>
    </AuthCard>
  )
}
