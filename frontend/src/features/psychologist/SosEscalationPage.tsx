import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Mail, Phone } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link, useParams } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Button } from '@/components/ui/button'
import { telHref } from '@/features/support/hotlines'
import { ApiError, errorMessage } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'

import { AI_RISK_LABEL, OUTCOME_LABEL, SOS_SOURCE_LABEL } from './labels'
import { sosQuery, type SosDetail } from './queries'
import { RoleBadge } from './SosBanner'
import { AcceptButton, OutcomeDialog } from './SosActions'
import { AiSummary, ChatTranscript, OpenAnswers } from './Transcript'

export function BackToDashboard() {
  return (
    <Link
      to="/psychologist"
      className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
    >
      <ArrowLeft className="size-4" aria-hidden />
      Bảng điều khiển
    </Link>
  )
}

/** Liên hệ trực tiếp với nhân viên (FR-PSY-01): luôn nổi bật trên trang ca SOS. */
export function ContactBlock({ contact }: { contact: SosDetail['contact'] }) {
  const lines = [
    { label: 'Email công ty', value: contact.email, href: `mailto:${contact.email}`, icon: Mail },
    contact.phoneNumber
      ? { label: 'Số điện thoại', value: contact.phoneNumber, href: telHref(contact.phoneNumber), icon: Phone }
      : null,
    contact.personalEmail
      ? { label: 'Email riêng', value: contact.personalEmail, href: `mailto:${contact.personalEmail}`, icon: Mail }
      : null,
  ].filter((line) => line !== null)

  return (
    <section aria-labelledby="contact-title" className="grid gap-2 rounded-xl border-2 border-sos bg-card p-4">
      <h2 id="contact-title" className="font-semibold">
        Liên hệ trực tiếp với nhân viên
      </h2>
      <ul className="grid gap-1">
        {lines.map((line) => (
          <li key={line.label} className="flex flex-wrap items-center gap-2">
            <line.icon className="size-4 text-sos" aria-hidden />
            <span className="text-muted-foreground">{line.label}:</span>
            <a href={line.href} className="font-semibold text-primary underline-offset-4 hover:underline">
              {line.value}
            </a>
          </li>
        ))}
      </ul>
      {contact.phoneNumber ? null : (
        <p className="text-sm text-muted-foreground">Nhân viên chưa khai báo số điện thoại.</p>
      )}
    </section>
  )
}

function Timeline({ sos }: { sos: SosDetail }) {
  const rows = [
    ['Gửi cho Tâm lý viên chính', sos.sentAt],
    ['Leo thang tới Tâm lý viên dự phòng', sos.escalatedAt],
    [sos.acceptedByMe ? 'Bạn tiếp nhận' : 'Tiếp nhận', sos.acceptedAt],
    ['Kết luận', sos.acknowledgedAt],
  ] as const
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {rows
        .filter(([, at]) => at)
        .map(([label, at]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{formatDateTime(at as string)}</dd>
          </div>
        ))}
    </dl>
  )
}

/**
 * Chi tiết một ca SOS được định tuyến cho mình, cả vai chính lẫn dự phòng (FR-PSY-01, D44).
 * Chỉ xem thì không dừng đồng hồ: phải bấm "Tiếp nhận".
 */
export function SosEscalationPage() {
  const { id = '' } = useParams()
  const sos = useQuery(sosQuery(id))
  const heading = useRef<HTMLHeadingElement>(null)
  const loaded = sos.isSuccess

  useEffect(() => {
    if (loaded) heading.current?.focus()
  }, [loaded])

  if (sos.isPending) {
    return (
      <p role="status" className="text-muted-foreground">
        Đang tải…
      </p>
    )
  }
  if (sos.isError) {
    const forbidden = sos.error instanceof ApiError && sos.error.status === 403
    return (
      <div className="grid gap-4">
        <BackToDashboard />
        <PageTitle>Ca SOS</PageTitle>
        <p role="alert" className="text-destructive">
          {forbidden ? 'Ca này không còn được định tuyến cho bạn hoặc không tồn tại.' : errorMessage(sos.error)}
        </p>
      </div>
    )
  }

  const data = sos.data
  const outcome = data.reviewOutcome
  return (
    <div className="grid gap-5">
      <BackToDashboard />
      <div className="grid gap-1">
        <PageTitle title="Ca SOS">
          <span ref={heading} tabIndex={-1} className="outline-none">
            Ca SOS · {data.employeeName}
          </span>
        </PageTitle>
        <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
          {SOS_SOURCE_LABEL[data.source]}
          <RoleBadge sos={data} />
          {data.aiRiskLevel ? <span>· {AI_RISK_LABEL[data.aiRiskLevel]}</span> : null}
        </p>
      </div>

      {outcome === null ? (
        <div className="flex flex-wrap gap-2">
          <AcceptButton sos={data} />
          <OutcomeDialog sos={data} />
        </div>
      ) : (
        <p role="status" className="rounded-lg border bg-card p-3">
          Ca đã kết luận: <strong>{OUTCOME_LABEL[outcome]}</strong>
        </p>
      )}
      {data.acceptedAt && !data.acceptedByMe && outcome === null ? (
        <p className="text-sm text-muted-foreground">Ca đã được một Tâm lý viên khác tiếp nhận.</p>
      ) : null}

      <ContactBlock contact={data.contact} />
      <Timeline sos={data} />
      <AiSummary summary={data.aiSignalSummary} />

      <section aria-labelledby="content-title" className="grid gap-2">
        <h2 id="content-title" className="text-lg font-bold">
          {data.source === 'CHAT' ? 'Toàn văn phiên chat' : 'Câu trả lời mở'}
        </h2>
        {data.source === 'CHAT' ? (
          <ChatTranscript messages={data.messages} />
        ) : (
          <OpenAnswers answers={data.openAnswers} questionSet={data.questionSet} />
        )}
      </section>

      {data.caseId && data.myRole === 'PRIMARY' ? (
        <Button variant="outline" asChild className="w-fit">
          <Link to={`/psychologist/cases/${data.caseId}`}>Mở hồ sơ của nhân viên</Link>
        </Button>
      ) : null}
    </div>
  )
}
