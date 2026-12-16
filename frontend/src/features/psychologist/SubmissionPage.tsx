import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, Eye } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { PageTitle } from '@/components/PageTitle'
import { Button } from '@/components/ui/button'
import { questionsOf } from '@/features/assessment/questions'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'

import { OUTCOME_LABEL } from './labels'
import { sosQuery, submissionQuery, useRefreshPortal, type SubmissionDetail } from './queries'
import { AcceptButton, OutcomeDialog } from './SosActions'
import { AiSummary, ChatTranscript, OpenAnswers } from './Transcript'

function BackToCase({ caseId }: { caseId: string }) {
  return (
    <Link
      to={`/psychologist/cases/${caseId}`}
      className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
    >
      <ArrowLeft className="size-4" aria-hidden />
      Về hồ sơ
    </Link>
  )
}

/** Khối ca SOS gắn với bài gửi: trạng thái, đường sang trang ca và thao tác Tiếp nhận / Kết luận. */
function SosBlock({ escalationId }: { escalationId: string }) {
  const sos = useQuery(sosQuery(escalationId))
  return (
    <section aria-labelledby="sub-sos-title" className="grid gap-2 rounded-xl border-2 border-sos bg-card p-4">
      <h2 id="sub-sos-title" className="font-bold text-sos">
        Bài này gắn với một ca SOS
      </h2>
      {sos.data ? (
        sos.data.reviewOutcome ? (
          <p>Đã kết luận: {OUTCOME_LABEL[sos.data.reviewOutcome]}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <AcceptButton sos={sos.data} />
            <OutcomeDialog sos={sos.data} />
          </div>
        )
      ) : null}
      <Link
        to={`/psychologist/sos-escalations/${escalationId}`}
        className="inline-flex min-h-11 w-fit items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        Mở trang ca SOS (liên hệ khẩn, mốc thời gian)
      </Link>
    </section>
  )
}

function QuizAnswers({
  choices,
  notReady,
  questionSet,
}: {
  choices: number[]
  notReady: number | null
  questionSet: SubmissionDetail['questionSet']
}) {
  const { quiz, choices: labels } = questionsOf(questionSet)
  return (
    <section aria-labelledby="quiz-title" className="grid gap-2">
      <h2 id="quiz-title" className="text-lg font-bold">
        12 câu trắc nghiệm
      </h2>
      {notReady ? (
        <p className="text-sm">
          <strong>{notReady}</strong> câu nhân viên chọn “{labels[6]}”.
        </p>
      ) : null}
      <ol className="grid gap-2">
        {quiz.map((question, index) => {
          const choice = choices[index]
          return (
            <li key={question.statement} className="grid gap-0.5 rounded-lg border bg-card p-3">
              <span className="text-sm text-muted-foreground">
                Câu {index + 1} · {question.topic}
              </span>
              <span>{question.statement}</span>
              <span className="font-semibold">{choice === undefined ? '—' : labels[choice]}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function MarkRead({ caseId, submission }: { caseId: string; submission: SubmissionDetail }) {
  const refresh = useRefreshPortal()
  const read = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/psychologist/cases/{caseId}/submissions/{subId}/read', {
          params: { path: { caseId, subId: submission.id } },
        }),
      ),
    onSuccess: async () => {
      toast.success('Đã đánh dấu đã đọc.')
      await refresh()
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.code === 'ERR-CASE-002') await refresh()
    },
  })

  if (submission.reviewedAt) {
    return (
      <p className="text-sm text-muted-foreground">Bạn đã đánh dấu đọc lúc {formatDateTime(submission.reviewedAt)}.</p>
    )
  }
  return (
    <div className="grid gap-2">
      <Button className="w-fit" disabled={read.isPending} onClick={() => read.mutate()}>
        <Eye aria-hidden />
        Đánh dấu đã đọc
      </Button>
      <p className="text-sm text-muted-foreground">Sau khi đánh dấu, nhân viên không thu hồi được bài này.</p>
      {read.isError ? <FormError>{errorMessage(read.error)}</FormError> : null}
    </div>
  )
}

/** SCR-PSY-03: đọc toàn văn một bài gửi. Mở trang không tự đánh dấu đã đọc (hợp đồng API). */
export function SubmissionPage() {
  const { caseId = '', submissionId = '' } = useParams()
  const submission = useQuery(submissionQuery(caseId, submissionId))

  if (submission.isPending) {
    return (
      <p role="status" className="text-muted-foreground">
        Đang tải…
      </p>
    )
  }
  if (submission.isError) {
    const forbidden = submission.error instanceof ApiError && submission.error.status === 403
    return (
      <div className="grid gap-4">
        <BackToCase caseId={caseId} />
        <PageTitle>Bài gửi</PageTitle>
        <p role="alert" className="text-destructive">
          {forbidden
            ? 'Bài này không còn trong hồ sơ (có thể nhân viên đã thu hồi) hoặc không tồn tại.'
            : errorMessage(submission.error)}
        </p>
      </div>
    )
  }

  const data = submission.data
  const chat = data.kind === 'CHAT'
  return (
    <div className="grid gap-5">
      <BackToCase caseId={caseId} />
      <div className="grid gap-1">
        <PageTitle>{chat ? `Phiên chat: ${data.title ?? 'Không tên'}` : 'Bài tự đánh giá'}</PageTitle>
        <p className="text-muted-foreground">Gửi lúc {formatDateTime(data.submittedAt)}</p>
      </div>
      <MarkRead caseId={caseId} submission={data} />
      {data.sos ? <SosBlock escalationId={data.sos.escalationId} /> : null}
      {chat ? (
        <>
          <AiSummary summary={data.aiSignalSummary} />
          <ChatTranscript messages={data.messages} />
        </>
      ) : (
        <>
          <section aria-labelledby="open-title" className="grid gap-2">
            <h2 id="open-title" className="text-lg font-bold">
              Câu trả lời tự do
            </h2>
            <OpenAnswers answers={data.openAnswers} questionSet={data.questionSet} />
          </section>
          <QuizAnswers choices={data.quizChoices ?? []} notReady={data.notReadyCount} questionSet={data.questionSet} />
        </>
      )}
    </div>
  )
}
