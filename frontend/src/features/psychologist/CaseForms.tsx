import { useMutation } from '@tanstack/react-query'
import { Archive, KeyRound, Send } from 'lucide-react'
import { useId, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { FormField, TextareaField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { api, newIdempotencyKey } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { fromVnLocalInput, toVnLocalInput, vnToday } from '@/lib/format'

import { ISSUE_LABEL, PROGRESS_LABEL, SEVERITY_HINT, SEVERITY_LABEL, SOURCE_LABEL } from './labels'
import {
  useRefreshPortal,
  type CaseDetail,
  type EvaluationSource,
  type IssueCategoryCode,
  type ProgressStatus,
  type SeverityLevel,
} from './queries'

const ISSUES = Object.keys(ISSUE_LABEL) as IssueCategoryCode[]
const SEVERITIES = Object.keys(SEVERITY_LABEL) as SeverityLevel[]
const PROGRESSES = Object.keys(PROGRESS_LABEL) as ProgressStatus[]
const SOURCES = Object.keys(SOURCE_LABEL) as EvaluationSource[]

export const ADVICE_MAX = 3000
export const NOTES_MAX = 10_000

/**
 * Khóa `Idempotency-Key` gắn với nội dung: bấm lại với cùng nội dung dùng lại khóa cũ (không tạo trùng
 * nếu lần trước đã tới máy chủ), sửa nội dung thì sinh khóa mới (không bị 409 vì khác nội dung).
 */
function useKeyFor() {
  const last = useRef<{ body: string; key: string } | null>(null)
  return {
    keyFor(body: unknown): string {
      const text = JSON.stringify(body)
      if (last.current?.body !== text) last.current = { body: text, key: newIdempotencyKey() }
      return last.current.key
    },
    reset() {
      last.current = null
    },
  }
}

function without(record: Record<string, string>, key: string): Record<string, string> {
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key))
}

/** Lỗi ghi trên hồ sơ: hồ sơ vừa chuyển sang chỉ đọc thì tải lại để ẩn form. */
function useCaseErrorHandler() {
  const refresh = useRefreshPortal()
  return async (error: unknown) => {
    if (error instanceof ApiError && error.code === 'ERR-CASE-002') await refresh()
  }
}

/** Câu lỗi của cả form, trừ khi lỗi đã gắn được vào một ô. */
function formLevelError(error: unknown, fields: string[]): string | null {
  if (!error) return null
  if (error instanceof ApiError && fields.some((field) => field in error.fieldErrors())) return null
  return errorMessage(error)
}

export function Panel({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  const fallback = useId()
  const headingId = id ?? `${fallback}-title`
  return (
    <section aria-labelledby={headingId} className="grid gap-3 rounded-xl border bg-card p-4">
      <h2 id={headingId} className="text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  )
}

// ---- Phiếu Đánh giá chuẩn hóa ----

export function EvaluationForm({ caseId }: { caseId: string }) {
  const id = useId()
  const [issues, setIssues] = useState<IssueCategoryCode[]>([])
  const [severity, setSeverity] = useState<SeverityLevel | null>(null)
  const [progress, setProgress] = useState<ProgressStatus | null>(null)
  const [sources, setSources] = useState<EvaluationSource[]>([])
  const [problems, setProblems] = useState<Record<string, string>>({})
  const idempotency = useKeyFor()
  const refresh = useRefreshPortal()
  const onError = useCaseErrorHandler()

  const save = useMutation({
    mutationFn: async (body: {
      issueCategoryCodes: IssueCategoryCode[]
      severityLevel: SeverityLevel
      progressStatus: ProgressStatus
      sources: EvaluationSource[]
    }) =>
      unwrap(
        await api.POST('/psychologist/cases/{caseId}/evaluations', {
          params: { path: { caseId }, header: { 'Idempotency-Key': idempotency.keyFor(body) } },
          body,
        }),
      ),
    onSuccess: async () => {
      idempotency.reset()
      setIssues([])
      setSeverity(null)
      setProgress(null)
      setSources([])
      toast.success('Đã lưu phiếu đánh giá.')
      await refresh()
    },
    onError,
  })

  const toggle = <T,>(list: T[], value: T, on: boolean) =>
    on ? [...list, value] : list.filter((item) => item !== value)

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const next: Record<string, string> = {}
        if (issues.length === 0) next.issues = 'Chọn ít nhất một nhóm vấn đề.'
        if (!severity) next.severity = 'Chọn mức độ cần hỗ trợ.'
        if (!progress) next.progress = 'Chọn trạng thái tiến triển.'
        setProblems(next)
        if (severity && progress && issues.length > 0) {
          save.mutate({
            issueCategoryCodes: ISSUES.filter((code) => issues.includes(code)),
            severityLevel: severity,
            progressStatus: progress,
            sources: SOURCES.filter((code) => sources.includes(code)),
          })
        }
      }}
    >
      <p className="text-sm text-muted-foreground">
        Phiếu chỉ gồm lựa chọn, không có chữ tự do. Số liệu ẩn danh của phiếu được đưa lên Dashboard Quản lý.
      </p>
      <fieldset className="grid gap-2" aria-describedby={problems.issues ? `${id}-issues` : undefined}>
        <legend className="mb-1 font-semibold">Nhóm vấn đề chính (chọn một hoặc nhiều)</legend>
        <div className="grid gap-1 sm:grid-cols-2">
          {ISSUES.map((code) => (
            <Label
              key={code}
              htmlFor={`${id}-${code}`}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 font-normal has-[[data-state=checked]]:border-primary"
            >
              <Checkbox
                id={`${id}-${code}`}
                checked={issues.includes(code)}
                onCheckedChange={(on) => {
                  setIssues((list) => toggle(list, code, on === true))
                  setProblems((current) => without(current, 'issues'))
                }}
              />
              {ISSUE_LABEL[code]}
            </Label>
          ))}
        </div>
        {problems.issues ? (
          <p id={`${id}-issues`} className="text-sm text-destructive">
            {problems.issues}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="grid gap-2">
        <legend id={`${id}-severity-legend`} className="mb-1 font-semibold">
          Mức độ cần hỗ trợ
        </legend>
        <RadioGroup
          aria-labelledby={`${id}-severity-legend`}
          aria-describedby={problems.severity ? `${id}-severity` : undefined}
          value={severity ?? ''}
          onValueChange={(value) => {
            setSeverity(value as SeverityLevel)
            setProblems((current) => without(current, 'severity'))
          }}
          className="gap-1"
        >
          {SEVERITIES.map((code) => (
            <Label
              key={code}
              htmlFor={`${id}-${code}`}
              className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 font-normal has-[[data-state=checked]]:border-primary"
            >
              <RadioGroupItem id={`${id}-${code}`} value={code} className="mt-1" />
              <span className="grid">
                <span className="font-semibold">{SEVERITY_LABEL[code]}</span>
                <span className="text-sm text-muted-foreground">{SEVERITY_HINT[code]}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>
        {problems.severity ? (
          <p id={`${id}-severity`} className="text-sm text-destructive">
            {problems.severity}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="grid gap-2">
        <legend id={`${id}-progress-legend`} className="mb-1 font-semibold">
          Trạng thái tiến triển
        </legend>
        <RadioGroup
          aria-labelledby={`${id}-progress-legend`}
          aria-describedby={problems.progress ? `${id}-progress` : undefined}
          value={progress ?? ''}
          onValueChange={(value) => {
            setProgress(value as ProgressStatus)
            setProblems((current) => without(current, 'progress'))
          }}
          className="gap-1"
        >
          {PROGRESSES.map((code) => (
            <Label
              key={code}
              htmlFor={`${id}-${code}`}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 font-normal has-[[data-state=checked]]:border-primary"
            >
              <RadioGroupItem id={`${id}-${code}`} value={code} />
              {PROGRESS_LABEL[code]}
            </Label>
          ))}
        </RadioGroup>
        {problems.progress ? (
          <p id={`${id}-progress`} className="text-sm text-destructive">
            {problems.progress}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Căn cứ đánh giá (tùy chọn)</legend>
        <div className="flex flex-wrap gap-2">
          {SOURCES.map((code) => (
            <Label
              key={code}
              htmlFor={`${id}-${code}`}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 font-normal has-[[data-state=checked]]:border-primary"
            >
              <Checkbox
                id={`${id}-${code}`}
                checked={sources.includes(code)}
                onCheckedChange={(on) => setSources((list) => toggle(list, code, on === true))}
              />
              {SOURCE_LABEL[code]}
            </Label>
          ))}
        </div>
      </fieldset>

      {save.isError ? <FormError>{errorMessage(save.error)}</FormError> : null}
      <Button type="submit" className="w-fit" disabled={save.isPending}>
        Lưu phiếu đánh giá
      </Button>
    </form>
  )
}

// ---- Lời khuyên & Nhắn nhủ ----

export function AdviceForm({ caseId }: { caseId: string }) {
  const [content, setContent] = useState('')
  const idempotency = useKeyFor()
  const refresh = useRefreshPortal()
  const onError = useCaseErrorHandler()
  const send = useMutation({
    mutationFn: async (text: string) =>
      unwrap(
        await api.POST('/psychologist/cases/{caseId}/advice', {
          params: { path: { caseId }, header: { 'Idempotency-Key': idempotency.keyFor({ content: text }) } },
          body: { content: text },
        }),
      ),
    onSuccess: async () => {
      idempotency.reset()
      setContent('')
      toast.success('Đã gửi lời khuyên cho nhân viên.')
      await refresh()
    },
    onError,
  })
  const fieldError = send.error instanceof ApiError ? send.error.fieldErrors().content : undefined

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const text = content.trim()
        if (text) send.mutate(text)
      }}
    >
      <TextareaField
        label="Lời khuyên mới"
        value={content}
        onChange={(event) => setContent(event.target.value)}
        maxLength={ADVICE_MAX}
        rows={4}
        required
        error={fieldError}
        hint={`Nhân viên đọc được nhưng không trả lời được. ${content.length}/${ADVICE_MAX} ký tự.`}
      />
      {formLevelError(send.error, ['content']) ? <FormError>{errorMessage(send.error)}</FormError> : null}
      <Button type="submit" className="w-fit" disabled={send.isPending || !content.trim()}>
        <Send aria-hidden />
        Gửi lời khuyên
      </Button>
    </form>
  )
}

// ---- Lịch trao đổi ----

export function AppointmentForm({ caseId, current }: { caseId: string; current: CaseDetail['appointment'] }) {
  const [problem, setProblem] = useState<string | null>(null)
  const refresh = useRefreshPortal()
  const onError = useCaseErrorHandler()
  const save = useMutation({
    mutationFn: async (body: { scheduledAt: string; details: string }) =>
      unwrap(await api.PUT('/psychologist/cases/{caseId}/appointment', { params: { path: { caseId } }, body })),
    onSuccess: async () => {
      toast.success('Đã lưu lịch trao đổi. Nhân viên nhận được thông báo.')
      await refresh()
    },
    onError,
  })
  const fields = save.error instanceof ApiError ? save.error.fieldErrors() : {}

  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        const scheduledAt = fromVnLocalInput(String(form.get('scheduledAt') ?? ''))
        const details = String(form.get('details') ?? '').trim()
        if (!scheduledAt || new Date(scheduledAt).getTime() <= Date.now()) {
          setProblem('Chọn một thời điểm trong tương lai (giờ Việt Nam).')
          return
        }
        setProblem(null)
        if (details) save.mutate({ scheduledAt, details })
      }}
    >
      <FormField
        label="Ngày và giờ (giờ Việt Nam)"
        name="scheduledAt"
        type="datetime-local"
        defaultValue={current ? toVnLocalInput(current.scheduledAt) : ''}
        required
        error={problem ?? fields.scheduledAt}
      />
      <TextareaField
        label="Hướng dẫn tham gia"
        name="details"
        defaultValue={current?.details ?? ''}
        maxLength={2000}
        rows={3}
        required
        error={fields.details}
        hint="Phòng họp hoặc đường dẫn trực tuyến, điều cần chuẩn bị."
      />
      {formLevelError(save.error, ['scheduledAt', 'details']) ? (
        <FormError>{errorMessage(save.error)}</FormError>
      ) : null}
      <Button type="submit" className="w-fit" disabled={save.isPending}>
        {current ? 'Cập nhật lịch' : 'Đặt lịch'}
      </Button>
    </form>
  )
}

// ---- Kế hoạch hỗ trợ ----

export function PlanForm({ caseId, current }: { caseId: string; current: CaseDetail['plan'] }) {
  const [today] = useState(() => vnToday())
  const refresh = useRefreshPortal()
  const onError = useCaseErrorHandler()
  const save = useMutation({
    mutationFn: async (body: {
      goal: string
      employeeActions: string
      specialistSupport: string
      reviewDate: string
    }) => unwrap(await api.PUT('/psychologist/cases/{caseId}/plan', { params: { path: { caseId } }, body })),
    onSuccess: async () => {
      toast.success('Đã lưu kế hoạch hỗ trợ. Nhân viên có thể gửi check-in.')
      await refresh()
    },
    onError,
  })
  const fields = save.error instanceof ApiError ? save.error.fieldErrors() : {}
  const names = ['goal', 'employeeActions', 'specialistSupport', 'reviewDate']

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        const value = (name: string) => String(form.get(name) ?? '').trim()
        save.mutate({
          goal: value('goal'),
          employeeActions: value('employeeActions'),
          specialistSupport: value('specialistSupport'),
          reviewDate: value('reviewDate'),
        })
      }}
    >
      <TextareaField
        label="Mục tiêu hỗ trợ"
        name="goal"
        defaultValue={current?.goal ?? ''}
        maxLength={2000}
        rows={2}
        required
        error={fields.goal}
      />
      <TextareaField
        label="Việc nhân viên sẽ làm"
        name="employeeActions"
        defaultValue={current?.employeeActions ?? ''}
        maxLength={2000}
        rows={2}
        required
        error={fields.employeeActions}
      />
      <TextareaField
        label="Hỗ trợ từ Tâm lý viên"
        name="specialistSupport"
        defaultValue={current?.specialistSupport ?? ''}
        maxLength={2000}
        rows={2}
        required
        error={fields.specialistSupport}
      />
      <FormField
        label="Ngày rà soát"
        name="reviewDate"
        type="date"
        min={today}
        defaultValue={current?.reviewDate ?? ''}
        required
        error={fields.reviewDate}
      />
      {formLevelError(save.error, names) ? <FormError>{errorMessage(save.error)}</FormError> : null}
      <Button type="submit" className="w-fit" disabled={save.isPending}>
        {current ? 'Cập nhật kế hoạch' : 'Lập kế hoạch'}
      </Button>
    </form>
  )
}

// ---- Ghi chú chuyên môn ----

export function NotesForm({ caseId, current }: { caseId: string; current: string | null }) {
  const refresh = useRefreshPortal()
  const onError = useCaseErrorHandler()
  const save = useMutation({
    mutationFn: async (content: string) =>
      unwrap(await api.PUT('/psychologist/cases/{caseId}/notes', { params: { path: { caseId } }, body: { content } })),
    onSuccess: async (_, content) => {
      toast.success(content ? 'Đã lưu ghi chú.' : 'Đã xóa trắng ghi chú.')
      await refresh()
    },
    onError,
  })

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate(String(new FormData(event.currentTarget).get('content') ?? '').trim())
      }}
    >
      <TextareaField
        label="Ghi chú chuyên môn"
        name="content"
        defaultValue={current ?? ''}
        maxLength={NOTES_MAX}
        rows={5}
        hint="Chỉ bạn đọc được; nhân viên và Quản trị không thấy. Để trống rồi lưu là xóa trắng."
      />
      {save.isError ? <FormError>{errorMessage(save.error)}</FormError> : null}
      <Button type="submit" variant="outline" className="w-fit" disabled={save.isPending}>
        Lưu ghi chú
      </Button>
    </form>
  )
}

// ---- Lưu trữ hồ sơ ----

/** Đóng cứng vĩnh viễn (D18): xác nhận 2 bước, cần ít nhất một phiếu đánh giá. */
export function ArchiveDialog({ caseId, evaluated }: { caseId: string; evaluated: boolean }) {
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const refresh = useRefreshPortal()
  const archive = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST('/psychologist/cases/{caseId}/archive', { params: { path: { caseId } } })),
    onSuccess: async () => {
      setStep(0)
      toast.success('Đã lưu trữ hồ sơ. Hồ sơ chuyển sang chỉ đọc.')
      await refresh()
    },
  })

  return (
    <div className="grid gap-2">
      <Dialog
        open={step > 0}
        onOpenChange={(next) => {
          setStep(next ? 1 : 0)
          archive.reset()
        }}
      >
        <DialogTrigger asChild>
          <Button variant="outline" className="w-fit" disabled={!evaluated}>
            <Archive aria-hidden />
            Lưu trữ hồ sơ
          </Button>
        </DialogTrigger>
        <DialogContent>
          {step === 1 ? (
            <>
              <DialogHeader>
                <DialogTitle>Lưu trữ hồ sơ này?</DialogTitle>
                <DialogDescription>
                  Hồ sơ chuyển sang chỉ đọc và không mở lại được. Lần sau nhân viên gửi bài mới, hệ thống mở một hồ sơ
                  đợt mới.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Để sau</Button>
                </DialogClose>
                <Button onClick={() => setStep(2)}>Tiếp tục</Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Bạn chắc chắn chứ?</DialogTitle>
                <DialogDescription>Không có thao tác mở lại hồ sơ sau khi lưu trữ.</DialogDescription>
              </DialogHeader>
              {archive.isError ? <FormError>{errorMessage(archive.error)}</FormError> : null}
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Để sau</Button>
                </DialogClose>
                <Button disabled={archive.isPending} onClick={() => archive.mutate()}>
                  Lưu trữ vĩnh viễn
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      {evaluated ? null : (
        <p className="text-sm text-muted-foreground">Cần lưu ít nhất một phiếu đánh giá trước khi lưu trữ.</p>
      )}
    </div>
  )
}

// ---- Mời làm bài và cấp lại mã mời ----

export function InviteAssessmentDialog({ employeeId }: { employeeId: string }) {
  const [open, setOpen] = useState(false)
  const idempotency = useKeyFor()
  const refresh = useRefreshPortal()
  const invite = useMutation({
    mutationFn: async (reason: string) => {
      const body = reason ? { reasonForContact: reason } : {}
      return unwrap(
        await api.POST('/psychologist/employees/{id}/assessment-invitations', {
          params: { path: { id: employeeId }, header: { 'Idempotency-Key': idempotency.keyFor(body) } },
          body,
        }),
      )
    },
    onSuccess: async () => {
      idempotency.reset()
      setOpen(false)
      toast.success('Đã gửi lời mời. Nhân viên nhận thông báo trong ứng dụng.')
      await refresh()
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        invite.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Send aria-hidden />
          Mời làm bài tự đánh giá
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            invite.mutate(String(new FormData(event.currentTarget).get('reason') ?? '').trim())
          }}
        >
          <DialogHeader>
            <DialogTitle>Mời làm bài tự đánh giá</DialogTitle>
            <DialogDescription>
              Nhân viên nhận một thông báo với nội dung trung tính, không thấy lý do bạn ghi ở đây.
            </DialogDescription>
          </DialogHeader>
          <TextareaField label="Lý do hoặc mục đích (tùy chọn)" name="reason" maxLength={500} rows={3} />
          {invite.isError ? <FormError>{errorMessage(invite.error)}</FormError> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" type="button">
                Để sau
              </Button>
            </DialogClose>
            <Button type="submit" disabled={invite.isPending}>
              Gửi lời mời
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Chỉ cho nhân viên chưa kích hoạt: mã mời mới 72 giờ gửi qua email. */
export function ReissueInviteButton({ employeeId }: { employeeId: string }) {
  const reissue = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/psychologist/employees/{id}/invitations', {
          // Mỗi lần bấm là một mã mới, nên mỗi lần một khóa.
          params: { path: { id: employeeId }, header: { 'Idempotency-Key': newIdempotencyKey() } },
        }),
      ),
    onSuccess: () => toast.success('Đã gửi mã mời mới qua email của nhân viên.'),
    onError: (error) => toast.error(errorMessage(error)),
  })
  return (
    <Button variant="outline" disabled={reissue.isPending} onClick={() => reissue.mutate()}>
      <KeyRound aria-hidden />
      Cấp lại mã mời
    </Button>
  )
}
