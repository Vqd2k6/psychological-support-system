import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Save } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { FormField } from '@/components/FormField'
import { PageTitle } from '@/components/PageTitle'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { CONSENT_ITEMS, CONSENT_VERSION } from '@/features/auth/consent'
import { PASSWORD_HINT, passwordProblems } from '@/features/auth/password'
import { meQuery } from '@/features/auth/session'
import { CHAT_ARCHIVE_PATH } from '@/features/chat/paths'
import { sessionsQuery } from '@/features/chat/queries'
import { api } from '@/lib/api/client'
import { ApiError, unwrap } from '@/lib/api/errors'
import { aiChatEnabled } from '@/lib/features'
import { formLevelError, without } from '@/lib/forms'
import type { components } from '@/lib/api/schema'

import { emailProblem, phoneProblem } from '@/lib/contact'
import { setReduceMotion, useReduceMotionChoice } from '@/lib/motion'

type Profile = components['schemas']['UserProfile']

function ContactForm({ me }: { me: Profile }) {
  const queryClient = useQueryClient()
  const [phone, setPhone] = useState(me.phoneNumber ?? '')
  const [email, setEmail] = useState(me.personalEmail ?? '')
  const [problems, setProblems] = useState<Record<string, string>>({})
  const save = useMutation({
    mutationFn: async (body: { phoneNumber: string | null; personalEmail: string | null }) =>
      unwrap(await api.PATCH('/me/contact', { body })).data,
    onSuccess: (profile) => {
      queryClient.setQueryData(meQuery.queryKey, profile)
      toast.success('Đã lưu thông tin liên hệ.')
    },
  })
  const fieldErrors = save.error instanceof ApiError ? save.error.fieldErrors() : {}
  const formError = formLevelError(save.error, ['phoneNumber', 'personalEmail'])

  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const found: Record<string, string> = {}
        const phoneError = phoneProblem(phone)
        const emailError = emailProblem(email)
        if (phoneError) found.phoneNumber = phoneError
        if (emailError) found.personalEmail = emailError
        setProblems(found)
        if (Object.keys(found).length > 0) return
        save.mutate({ phoneNumber: phone.trim() || null, personalEmail: email.trim() || null })
      }}
    >
      <p className="text-sm text-muted-foreground">
        Chỉ Tâm lý viên phụ trách thấy, để liên lạc khi bạn cần hỗ trợ khẩn. Để trống nếu bạn không muốn cung cấp.
      </p>
      <FormField
        label="Số điện thoại liên hệ"
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        maxLength={30}
        value={phone}
        error={problems.phoneNumber ?? fieldErrors.phoneNumber}
        onChange={(event) => {
          setPhone(event.target.value)
          setProblems((current) => without(current, 'phoneNumber'))
        }}
      />
      <FormField
        label="Email liên hệ riêng (không bắt buộc)"
        type="email"
        autoComplete="email"
        maxLength={255}
        value={email}
        error={problems.personalEmail ?? fieldErrors.personalEmail}
        onChange={(event) => {
          setEmail(event.target.value)
          setProblems((current) => without(current, 'personalEmail'))
        }}
      />
      {formError ? <FormError>{formError}</FormError> : null}
      <Button type="submit" className="w-fit" disabled={save.isPending}>
        <Save aria-hidden />
        Lưu liên hệ
      </Button>
    </form>
  )
}

function PasswordForm() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [problems, setProblems] = useState<{ password?: string; confirm?: string; current?: string }>({})
  const change = useMutation({
    mutationFn: async (body: { currentPassword: string; newPassword: string }) =>
      unwrap(await api.PUT('/me/password', { body })),
    onSuccess: () => {
      setCurrent('')
      setNext('')
      setConfirm('')
      toast.success('Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.')
    },
  })
  const wrongCurrent =
    change.error instanceof ApiError && change.error.code === 'ERR-AUTH-008' ? change.error.message : null
  const fieldErrors = change.error instanceof ApiError ? change.error.fieldErrors() : {}
  const formError = wrongCurrent ? null : formLevelError(change.error, ['currentPassword', 'newPassword'])

  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const found: typeof problems = passwordProblems(next, confirm)
        if (!current) found.current = 'Hãy nhập mật khẩu hiện tại.'
        setProblems(found)
        if (Object.keys(found).length > 0) return
        change.mutate({ currentPassword: current, newPassword: next })
      }}
    >
      <FormField
        label="Mật khẩu hiện tại"
        type="password"
        autoComplete="current-password"
        value={current}
        error={problems.current ?? wrongCurrent ?? fieldErrors.currentPassword}
        onChange={(event) => {
          setCurrent(event.target.value)
          change.reset()
        }}
      />
      <FormField
        label="Mật khẩu mới"
        type="password"
        autoComplete="new-password"
        hint={PASSWORD_HINT}
        value={next}
        error={problems.password ?? fieldErrors.newPassword}
        onChange={(event) => setNext(event.target.value)}
      />
      <FormField
        label="Nhập lại mật khẩu mới"
        type="password"
        autoComplete="new-password"
        value={confirm}
        error={problems.confirm}
        onChange={(event) => setConfirm(event.target.value)}
      />
      <p className="text-sm text-muted-foreground">Đổi xong, các thiết bị khác đang đăng nhập sẽ bị đăng xuất.</p>
      {formError ? <FormError>{formError}</FormError> : null}
      <Button type="submit" className="w-fit" disabled={change.isPending}>
        <KeyRound aria-hidden />
        Đổi mật khẩu
      </Button>
    </form>
  )
}

/** Công tắc giảm chuyển động: tắt đung đưa, bong bóng và hiệu ứng lắc trên thiết bị này. */
function MotionSetting() {
  const reduce = useReduceMotionChoice()
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id="reduce-motion"
        className="mt-1"
        checked={reduce}
        onCheckedChange={(checked) => setReduceMotion(checked === true)}
        aria-describedby="reduce-motion-hint"
      />
      <div className="grid gap-1">
        <Label htmlFor="reduce-motion">Giảm chuyển động</Label>
        <p id="reduce-motion-hint" className="text-sm text-muted-foreground">
          Tắt hiệu ứng đung đưa, bong bóng và lắc. Lựa chọn chỉ lưu trên thiết bị này.
        </p>
      </div>
    </div>
  )
}

/** Lối vào phiên chat AI cũ khi chat đang ẩn (D52). Người chưa từng chat thì không thấy gì. */
function OldChats() {
  const hidden = !aiChatEnabled()
  const sessions = useInfiniteQuery({ ...sessionsQuery, enabled: hidden })
  const total = sessions.data?.pages[0]?.meta.total ?? 0
  if (!hidden || total === 0) return null
  return (
    <Panel title="Phiên chat với trợ lý AI trước đây">
      <p>Bạn có {total} phiên chat cũ. Bạn vẫn đọc lại, xóa vĩnh viễn hoặc thu hồi phiên chưa được đọc.</p>
      <Button asChild variant="outline" className="w-fit">
        <Link to={CHAT_ARCHIVE_PATH}>Xem phiên chat cũ</Link>
      </Button>
    </Panel>
  )
}

/**
 * SCR-EMP-12 Thông tin cá nhân: hồ sơ, Tâm lý viên phụ trách, liên hệ khẩn, đổi mật khẩu, giao diện
 * và điều khoản đã đồng ý. Route vẫn là /employee/settings để không gãy link cũ.
 */
export function SettingsPage() {
  const { data: me } = useQuery(meQuery)
  if (!me) return null

  return (
    <div className="grid gap-4">
      <PageTitle>Thông tin cá nhân</PageTitle>
      <Panel title="Hồ sơ">
        <dl className="grid gap-2 sm:grid-cols-[12rem_1fr]">
          <dt className="font-semibold">Họ và tên</dt>
          <dd>{me.fullName}</dd>
          <dt className="font-semibold">Email công việc</dt>
          <dd className="break-all">{me.email}</dd>
          <dt className="font-semibold">Phòng ban</dt>
          <dd>{me.department?.name ?? 'Chưa phân công'}</dd>
        </dl>
      </Panel>
      <Panel title="Tâm lý viên phụ trách">
        <dl className="grid gap-2 sm:grid-cols-[12rem_1fr]">
          <dt className="font-semibold">Tâm lý viên chính</dt>
          <dd>{me.primaryPsychologist?.fullName ?? 'Chưa phân công'}</dd>
          <dt className="font-semibold">Tâm lý viên dự phòng</dt>
          <dd>{me.backupPsychologist?.fullName ?? 'Chưa phân công'}</dd>
        </dl>
        <p className="text-sm text-muted-foreground">
          Tâm lý viên dự phòng chỉ thấy phiên khẩn cấp được chuyển tới mình, trừ khi công ty chính thức chuyển giao.
        </p>
      </Panel>
      <Panel title="Thông tin liên hệ">
        <ContactForm me={me} />
      </Panel>
      <Panel title="Đổi mật khẩu">
        <PasswordForm />
      </Panel>
      <Panel title="Giao diện">
        <MotionSetting />
      </Panel>
      <OldChats />
      <Panel title="Điều khoản bảo mật bạn đã đồng ý">
        <p className="text-sm text-muted-foreground">Phiên bản {CONSENT_VERSION}</p>
        <ol className="grid list-decimal gap-2 pl-5">
          {CONSENT_ITEMS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </Panel>
    </div>
  )
}
