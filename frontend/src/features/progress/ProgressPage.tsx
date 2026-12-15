import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarClock, ClipboardList, MessageCircle, Send } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { TextareaField } from '@/components/FormField'
import supportScene from '@/assets/seahorses/scene-support-768.webp'
import { PageTitle } from '@/components/PageTitle'
import { Panel } from '@/components/Panel'
import { Scene } from '@/components/Scene'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { formatDate, formatDateTime } from '@/lib/format'
import { formLevelError, useKeyFor, without } from '@/lib/forms'

import { progressKeys, progressQuery, type CaseProgress } from './queries'

const NOTE_MAX = 2000

function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-[12rem_1fr]">
      {items.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="font-semibold">{term}</dt>
          <dd className="whitespace-pre-wrap">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Submissions({ progress }: { progress: CaseProgress }) {
  if (progress.submissions.length === 0) return null
  return (
    <Panel title="Bài bạn đã gửi">
      <ul className="grid gap-2">
        {progress.submissions.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
            <span className="grid">
              <span className="font-medium">
                {item.kind === 'CHAT' ? (item.title ?? 'Phiên trò chuyện') : 'Bài tự đánh giá'}
              </span>
              <span className="text-sm text-muted-foreground">Gửi lúc {formatDateTime(item.submittedAt)}</span>
            </span>
            <span
              className={
                item.reviewed
                  ? 'rounded-full border border-primary px-2 py-0.5 text-sm text-primary'
                  : 'rounded-full border px-2 py-0.5 text-sm text-muted-foreground'
              }
            >
              {item.reviewed ? 'Tâm lý viên đã đọc' : 'Chờ đọc'}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function Advice({ progress }: { progress: CaseProgress }) {
  return (
    <Panel title="Lời khuyên & Nhắn nhủ">
      <p className="text-sm text-muted-foreground">
        Từ {progress.psychologistName || 'Tâm lý viên phụ trách'}. Bạn không trả lời trực tiếp ở đây; nếu cần, hãy trao
        đổi ở buổi hẹn hoặc gửi một phiên trò chuyện mới.
      </p>
      {progress.advice.length === 0 ? (
        <p className="text-muted-foreground">Chưa có lời nhắn nào.</p>
      ) : (
        <ul className="grid gap-2">
          {[...progress.advice]
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((item) => (
              <li key={item.id} className="grid gap-1 rounded-lg bg-secondary/50 p-3">
                <span className="text-sm text-muted-foreground">{formatDateTime(item.createdAt)}</span>
                <p className="whitespace-pre-wrap">{item.content}</p>
              </li>
            ))}
        </ul>
      )}
    </Panel>
  )
}

function Appointment({ progress }: { progress: CaseProgress }) {
  const { appointment } = progress
  return (
    <Panel title="Lịch trao đổi">
      {appointment ? (
        <div className="grid gap-1">
          <p className="flex items-center gap-2 font-semibold">
            <CalendarClock aria-hidden className="size-5" />
            {formatDateTime(appointment.scheduledAt)} · Giờ Việt Nam
          </p>
          {appointment.details ? <p className="whitespace-pre-wrap">{appointment.details}</p> : null}
        </div>
      ) : (
        <p className="text-muted-foreground">Lịch hẹn sẽ hiện ở đây khi Tâm lý viên xác nhận.</p>
      )}
    </Panel>
  )
}

function CheckinForm({ progress }: { progress: CaseProgress }) {
  const planId = progress.plan?.id ?? ''
  const queryClient = useQueryClient()
  const [progressNote, setProgressNote] = useState('')
  const [barriersNote, setBarriersNote] = useState('')
  const [problems, setProblems] = useState<Record<string, string>>({})
  const idempotency = useKeyFor()
  const send = useMutation({
    mutationFn: async (body: { progressNote: string; barriersNote?: string }) =>
      unwrap(
        await api.POST('/employee/plans/{planId}/checkins', {
          params: { path: { planId }, header: { 'Idempotency-Key': idempotency.keyFor(body) } },
          body,
        }),
      ),
    onSuccess: async () => {
      idempotency.reset()
      setProgressNote('')
      setBarriersNote('')
      toast.success('Đã gửi cập nhật cho Tâm lý viên.')
      await queryClient.invalidateQueries({ queryKey: progressKeys.all })
    },
    onError: async (error) => {
      // Hồ sơ vừa bị lưu trữ: tải lại để khóa form.
      if (error instanceof ApiError && error.code === 'ERR-CASE-002') {
        await queryClient.invalidateQueries({ queryKey: progressKeys.all })
      }
    },
  })
  const fieldErrors = send.error instanceof ApiError ? send.error.fieldErrors() : {}
  const formError = formLevelError(send.error, ['progressNote', 'barriersNote'])

  if (!progress.canCheckin) {
    return <p className="text-muted-foreground">Hồ sơ đợt này đã đóng nên không gửi cập nhật được nữa.</p>
  }

  return (
    <form
      noValidate
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const note = progressNote.trim()
        if (!note) {
          setProblems({ progressNote: 'Hãy viết vài dòng về thay đổi của bạn.' })
          return
        }
        const barriers = barriersNote.trim()
        send.mutate(barriers ? { progressNote: note, barriersNote: barriers } : { progressNote: note })
      }}
    >
      <TextareaField
        label="Từ lần trao đổi gần nhất, công việc của bạn đã thay đổi thế nào?"
        value={progressNote}
        maxLength={NOTE_MAX}
        required
        error={problems.progressNote ?? fieldErrors.progressNote}
        onChange={(event) => {
          setProgressNote(event.target.value)
          setProblems((current) => without(current, 'progressNote'))
        }}
      />
      <TextareaField
        label="Có điều gì đang khiến bạn khó thực hiện kế hoạch? (không bắt buộc)"
        value={barriersNote}
        maxLength={NOTE_MAX}
        error={fieldErrors.barriersNote}
        onChange={(event) => setBarriersNote(event.target.value)}
      />
      {formError ? <FormError>{formError}</FormError> : null}
      <Button type="submit" className="w-fit" disabled={send.isPending}>
        <Send aria-hidden />
        Gửi cập nhật
      </Button>
    </form>
  )
}

function Plan({ progress }: { progress: CaseProgress }) {
  const { plan } = progress
  if (!plan) return null
  return (
    <>
      <Panel title="Kế hoạch hỗ trợ">
        <Facts
          items={[
            ['Mục tiêu', plan.goal],
            ['Việc của bạn', plan.employeeActions],
            ['Hỗ trợ từ Tâm lý viên', plan.specialistSupport],
            ['Ngày rà soát', formatDate(plan.reviewDate)],
          ]}
        />
      </Panel>
      <Panel title="Cập nhật tiến trình">
        <CheckinForm progress={progress} />
        {progress.checkins.length > 0 ? (
          <div className="grid gap-2">
            <h3 className="font-semibold">Các lần đã gửi</h3>
            <ul className="grid gap-2">
              {[...progress.checkins]
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                .map((item) => (
                  <li key={item.id} className="grid gap-1 rounded-lg border p-3">
                    <span className="text-sm text-muted-foreground">{formatDateTime(item.createdAt)}</span>
                    <p className="whitespace-pre-wrap">{item.progressNote}</p>
                    {item.barriersNote ? (
                      <p className="whitespace-pre-wrap text-muted-foreground">Khó khăn: {item.barriersNote}</p>
                    ) : null}
                  </li>
                ))}
            </ul>
          </div>
        ) : null}
      </Panel>
    </>
  )
}

function Empty() {
  return (
    <Panel title="Bạn chưa gửi gì cho Tâm lý viên">
      <p>
        Khi bạn gửi một phiên trò chuyện hoặc nộp bài tự đánh giá, Tâm lý viên phụ trách sẽ đọc và có thể nhắn lời
        khuyên, hẹn lịch trao đổi và cùng bạn lập kế hoạch. Mọi thứ sẽ hiện ở đây.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/employee/chat">
            <MessageCircle aria-hidden />
            Trò chuyện
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/employee/assessment">
            <ClipboardList aria-hidden />
            Tự đánh giá
          </Link>
        </Button>
      </div>
    </Panel>
  )
}

/** SCR-EMP-04: hồ sơ đợt hiện tại (lời khuyên, lịch, kế hoạch, check-in) và các đợt trước (chỉ đọc). */
export function ProgressPage() {
  const [params, setParams] = useSearchParams()
  const caseId = params.get('case')
  const query = useQuery(progressQuery(caseId))

  if (query.isPending) {
    return (
      <div className="grid gap-4">
        <PageTitle>Lịch hẹn & Tiến trình</PageTitle>
        <p role="status" className="text-muted-foreground">
          Đang tải…
        </p>
      </div>
    )
  }
  if (query.isError) {
    return (
      <div className="grid gap-4">
        <PageTitle>Lịch hẹn & Tiến trình</PageTitle>
        <p role="alert" className="text-destructive">
          {errorMessage(query.error)}
        </p>
      </div>
    )
  }

  const { current, previous } = query.data
  return (
    // Nền bản đồ trên cát của prototype Seahorses; nội dung nằm trên các thẻ giấy đặc.
    <Scene image={{ sm: supportScene }} className="grid gap-4 p-2 sm:p-6 lg:p-8">
      <div className="paper grid gap-1 p-4 sm:p-5">
        <PageTitle>Lịch hẹn & Tiến trình</PageTitle>
        {current ? (
          <p className="text-muted-foreground">
            Hồ sơ {current.caseCode}
            {current.readOnly ? ' · Đã đóng, chỉ xem lại' : ''}
          </p>
        ) : null}
        {current && caseId ? (
          <Link to="/employee/progress" className="w-fit font-medium text-primary underline underline-offset-4">
            Về đợt gần nhất
          </Link>
        ) : null}
      </div>
      {current === null ? (
        <Empty />
      ) : (
        <>
          <Advice progress={current} />
          <Appointment progress={current} />
          <Plan progress={current} />
          <Submissions progress={current} />
        </>
      )}
      {previous.length > 0 ? (
        <details className="paper p-4">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">
            Các đợt khác ({previous.length})
          </summary>
          <ul className="mt-2 grid gap-2">
            {previous.map((item) => (
              <li key={item.caseId}>
                <button
                  type="button"
                  className="min-h-11 text-left text-primary underline underline-offset-4"
                  onClick={() => setParams({ case: item.caseId })}
                >
                  Hồ sơ {item.caseCode} · mở ngày {formatDateTime(item.createdAt)}
                  {item.archivedAt ? ` · đóng ngày ${formatDateTime(item.archivedAt)}` : ''}
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Scene>
  )
}
