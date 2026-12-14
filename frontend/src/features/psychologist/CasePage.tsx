import { useQuery } from '@tanstack/react-query'
import { Lock } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Panel } from '@/components/Panel'
import { ApiError, errorMessage } from '@/lib/api/errors'
import { formatDate, formatDateTime } from '@/lib/format'

import {
  AdviceForm,
  AppointmentForm,
  ArchiveDialog,
  EvaluationForm,
  InviteAssessmentDialog,
  NotesForm,
  PlanForm,
  ReissueInviteButton,
} from './CaseForms'
import { Badge } from './CaseList'
import {
  actorLabel,
  CASE_STATUS_LABEL,
  ISSUE_LABEL,
  PROGRESS_LABEL,
  REVIEW_STATE_LABEL,
  SEVERITY_LABEL,
  SOURCE_LABEL,
  timelineLabel,
} from './labels'
import { caseQuery, type CaseDetail, type SubmissionSummary } from './queries'
import { BackToDashboard, ContactBlock } from './SosEscalationPage'

function openSos(submissions: SubmissionSummary[]): boolean {
  return submissions.some((item) => item.sos && item.sos.outcome === null)
}

function Submissions({ caseId, items }: { caseId: string; items: SubmissionSummary[] }) {
  if (items.length === 0) return <p className="text-muted-foreground">Chưa có bài gửi nào trong hồ sơ này.</p>
  return (
    <ul className="grid gap-2">
      {items.map((item) => (
        <li key={item.id}>
          <Link
            to={`/psychologist/cases/${caseId}/submissions/${item.id}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 hover:border-primary focus-visible:border-primary"
          >
            <span className="grid gap-0.5">
              <span className="font-semibold">
                {item.kind === 'CHAT' ? `Phiên chat: ${item.title ?? 'Không tên'}` : 'Bài tự đánh giá'}
              </span>
              <span className="text-sm text-muted-foreground">
                Gửi lúc {formatDateTime(item.submittedAt)}
                {item.reviewedAt ? ` · Đã đọc lúc ${formatDateTime(item.reviewedAt)}` : ''}
              </span>
            </span>
            <span className="flex gap-1">
              {item.sos ? <Badge className="border-sos bg-sos-bg text-sos">SOS</Badge> : null}
              {item.reviewedAt ? null : <Badge className="border-primary text-primary">Chưa đọc</Badge>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

function Evaluations({ items }: { items: CaseDetail['evaluations'] }) {
  if (items.length === 0) return null
  return (
    <div className="grid gap-2">
      <h3 className="font-semibold">Các phiếu đã lưu</h3>
      <ul className="grid gap-2">
        {items.map((item) => (
          <li key={item.id} className="grid gap-1 rounded-lg border p-3 text-sm">
            <span className="font-semibold">
              {SEVERITY_LABEL[item.severityLevel]} · {PROGRESS_LABEL[item.progressStatus]}
            </span>
            <span>{item.issueCategoryCodes.map((code) => ISSUE_LABEL[code]).join('; ')}</span>
            <span className="text-muted-foreground">
              {formatDateTime(item.evaluatedAt)}
              {item.sources.length > 0 ? ` · Căn cứ: ${item.sources.map((code) => SOURCE_LABEL[code]).join(', ')}` : ''}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ReadOnlyNote({ detail }: { detail: CaseDetail }) {
  const { status, archivedAt, purgeScheduledAt } = detail.case
  const reason =
    status === 'ARCHIVED' && archivedAt
      ? `Đã lưu trữ lúc ${formatDateTime(archivedAt)}.`
      : status === 'FROZEN_OFFBOARDED' && purgeScheduledAt
        ? `Nhân viên đã nghỉ việc. Định danh sẽ được xóa vào ${formatDateTime(purgeScheduledAt)}.`
        : CASE_STATUS_LABEL[status]
  return (
    <p role="status" className="flex items-center gap-2 rounded-lg border bg-muted p-3">
      <Lock className="size-4 shrink-0" aria-hidden />
      Hồ sơ chỉ đọc. {reason}
    </p>
  )
}

/** SCR-PSY-02 + SCR-PSY-04: hồ sơ độc lập một đợt, các khối chăm sóc và form của Tâm lý viên. */
export function CasePage() {
  const { caseId = '' } = useParams()
  const detail = useQuery(caseQuery(caseId))

  if (detail.isPending) {
    return (
      <p role="status" className="text-muted-foreground">
        Đang tải…
      </p>
    )
  }
  if (detail.isError) {
    const forbidden = detail.error instanceof ApiError && detail.error.status === 403
    return (
      <div className="grid gap-4">
        <BackToDashboard />
        <PageTitle>Hồ sơ</PageTitle>
        <p role="alert" className="text-destructive">
          {forbidden ? 'Bạn không phụ trách hồ sơ này hoặc hồ sơ không tồn tại.' : errorMessage(detail.error)}
        </p>
      </div>
    )
  }

  const data = detail.data
  const { case: meta, employee } = data
  const writable = !meta.readOnly
  const canInvite = writable && employee !== null && employee.status !== 'DEACTIVATED'

  // `key`: mở đợt khác của cùng nhân viên thì dựng lại form, không giữ chữ của đợt trước.
  return (
    <div key={meta.id} className="grid gap-5">
      <BackToDashboard />
      <div className="grid gap-1">
        <PageTitle title={`Hồ sơ ${meta.caseCode}`}>{employee?.fullName ?? 'Định danh đã được xóa'}</PageTitle>
        <p className="text-muted-foreground">
          {[employee?.departmentName, meta.caseCode, CASE_STATUS_LABEL[meta.status]].filter(Boolean).join(' · ')}
        </p>
      </div>
      {writable ? null : <ReadOnlyNote detail={data} />}

      {employee ? (
        openSos(data.submissions) ? (
          <ContactBlock
            contact={{
              email: employee.email,
              phoneNumber: employee.phoneNumber,
              personalEmail: employee.personalEmail,
            }}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Liên hệ: {employee.email}
            {employee.phoneNumber ? ` · ${employee.phoneNumber}` : ''}
            {employee.personalEmail ? ` · ${employee.personalEmail}` : ''}
          </p>
        )
      ) : null}

      {canInvite ? (
        <div className="flex flex-wrap gap-2">
          <InviteAssessmentDialog employeeId={employee.id} />
          {employee.status === 'PENDING' ? <ReissueInviteButton employeeId={employee.id} /> : null}
        </div>
      ) : null}
      {meta.reasonForContact ? (
        <p className="text-sm">
          <span className="text-muted-foreground">Lý do mời làm bài: </span>
          {meta.reasonForContact}
        </p>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-5">
          <Panel title="Phiên chat và bài tự đánh giá">
            <Submissions caseId={meta.id} items={data.submissions} />
          </Panel>

          <Panel title="Phiếu đánh giá chuẩn hóa">
            {writable ? <EvaluationForm caseId={meta.id} /> : null}
            <Evaluations items={data.evaluations} />
            {!writable && data.evaluations.length === 0 ? (
              <p className="text-muted-foreground">Không có phiếu nào.</p>
            ) : null}
          </Panel>

          <Panel title="Lời khuyên & Nhắn nhủ">
            {data.advice.length > 0 ? (
              <ul className="grid gap-2">
                {data.advice.map((item) => (
                  <li key={item.id} className="grid gap-1 rounded-lg border p-3">
                    <span className="whitespace-pre-wrap">{item.content}</span>
                    <span className="text-sm text-muted-foreground">{formatDateTime(item.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">Chưa gửi lời khuyên nào.</p>
            )}
            {writable ? <AdviceForm caseId={meta.id} /> : null}
          </Panel>

          <Panel title="Lịch trao đổi">
            {data.appointment ? (
              <p>
                <strong>{formatDateTime(data.appointment.scheduledAt)}</strong> (giờ Việt Nam)
                <span className="block whitespace-pre-wrap text-muted-foreground">{data.appointment.details}</span>
              </p>
            ) : (
              <p className="text-muted-foreground">Chưa đặt lịch.</p>
            )}
            {writable ? <AppointmentForm caseId={meta.id} current={data.appointment} /> : null}
          </Panel>

          <Panel title="Kế hoạch hỗ trợ">
            {data.plan ? (
              <p className="text-sm">
                Rà soát ngày {formatDate(data.plan.reviewDate)} · {REVIEW_STATE_LABEL[data.plan.reviewState]}
              </p>
            ) : (
              <p className="text-muted-foreground">
                {data.appointment ? 'Chưa lập kế hoạch.' : 'Cần đặt lịch trao đổi trước khi lập kế hoạch.'}
              </p>
            )}
            {writable && data.appointment ? <PlanForm caseId={meta.id} current={data.plan} /> : null}
            {!writable && data.plan ? (
              <dl className="grid gap-2 text-sm">
                <dt className="font-semibold">Mục tiêu</dt>
                <dd className="whitespace-pre-wrap">{data.plan.goal}</dd>
                <dt className="font-semibold">Việc nhân viên sẽ làm</dt>
                <dd className="whitespace-pre-wrap">{data.plan.employeeActions}</dd>
                <dt className="font-semibold">Hỗ trợ từ Tâm lý viên</dt>
                <dd className="whitespace-pre-wrap">{data.plan.specialistSupport}</dd>
              </dl>
            ) : null}
          </Panel>

          <Panel title="Check-in của nhân viên">
            {data.checkins.length > 0 ? (
              <ul className="grid gap-2">
                {data.checkins.map((item) => (
                  <li key={item.id} className="grid gap-1 rounded-lg border p-3 text-sm">
                    <span className="whitespace-pre-wrap">{item.progressNote}</span>
                    {item.barriersNote ? (
                      <span className="whitespace-pre-wrap">
                        <span className="text-muted-foreground">Khó khăn: </span>
                        {item.barriersNote}
                      </span>
                    ) : null}
                    <span className="text-muted-foreground">{formatDateTime(item.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground">Chưa có check-in nào.</p>
            )}
          </Panel>
        </div>

        <div className="grid content-start gap-5">
          <Panel title="Ghi chú chuyên môn">
            {writable ? (
              <NotesForm caseId={meta.id} current={data.privateNotes} />
            ) : (
              <p className="whitespace-pre-wrap">{data.privateNotes ?? 'Không có ghi chú.'}</p>
            )}
          </Panel>

          {writable ? (
            <Panel title="Lưu trữ hồ sơ">
              <ArchiveDialog caseId={meta.id} evaluated={data.evaluations.length > 0} />
            </Panel>
          ) : null}

          <Panel title="Nhật ký hồ sơ">
            {data.timeline.length > 0 ? (
              <ol className="grid gap-1 text-sm">
                {data.timeline.map((event, index) => (
                  <li key={`${event.at}-${index}`} className="flex flex-wrap justify-between gap-2">
                    <span>
                      {timelineLabel(event.action)}{' '}
                      <span className="text-muted-foreground">({actorLabel(event.actorRole)})</span>
                    </span>
                    <span className="text-muted-foreground">{formatDateTime(event.at)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-muted-foreground">Chưa có hoạt động.</p>
            )}
          </Panel>

          {data.previousCases.length > 0 ? (
            <Panel title="Các đợt trước (chỉ đọc)">
              <ul className="grid gap-1">
                {data.previousCases.map((item) => (
                  <li key={item.id}>
                    <Link
                      to={`/psychologist/cases/${item.id}`}
                      className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {item.caseCode} · {CASE_STATUS_LABEL[item.status]} · {formatDateTime(item.createdAt)}
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  )
}
