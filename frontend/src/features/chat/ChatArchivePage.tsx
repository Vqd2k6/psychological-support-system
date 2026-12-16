import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'

import { FormError } from '@/components/FormAlert'
import { PageTitle } from '@/components/PageTitle'
import { Button } from '@/components/ui/button'

import { ChatThread } from './ChatThread'
import { chatPath } from './paths'
import { sessionQuery, VISIBILITY_LABEL } from './queries'
import { SessionHeaderActions } from './SessionActions'
import { SessionList } from './SessionList'
import { IDLE_CHAT } from './useChatStream'

/**
 * Phiên chat AI có từ trước khi chat bị ẩn (D52). Nhân viên vẫn đọc, đổi tên, xóa vĩnh viễn, gửi và thu hồi
 * được như điều khoản đã hứa; chỉ không nhắn tiếp và không tạo phiên mới.
 */
export function ChatArchivePage() {
  const { sessionId } = useParams()
  const query = useQuery({ ...sessionQuery(sessionId ?? '', false), enabled: sessionId !== undefined })
  const detail = sessionId ? query.data : undefined
  const actionable = detail?.visibility === 'PRIVATE' || detail?.visibility === 'SUBMITTED'

  return (
    <div className="grid gap-4">
      <PageTitle>Phiên chat với trợ lý AI trước đây</PageTitle>
      <p className="text-muted-foreground">
        Trợ lý AI hiện đã tạm dừng nên bạn không nhắn tiếp được. Các phiên cũ vẫn là của bạn: bạn có thể đọc lại, xóa
        vĩnh viễn, hoặc thu hồi phiên đã gửi khi Tâm lý viên chưa đọc.
      </p>
      <div className="grid gap-4 md:grid-cols-[17.5rem_minmax(0,1fr)]">
        <section aria-label="Danh sách phiên" className="paper grid content-start gap-3 p-3">
          <SessionList activeId={sessionId} />
        </section>
        {sessionId ? (
          <section aria-labelledby="archive-title" className="paper grid content-start overflow-hidden">
            {query.isError ? (
              <div className="grid gap-3 p-4">
                <h2 id="archive-title" className="sr-only">
                  Không mở được phiên
                </h2>
                <FormError>Không mở được phiên này. Có thể nó đã bị xóa.</FormError>
                <Button asChild variant="outline" className="w-fit">
                  <Link to={chatPath()}>Về danh sách phiên</Link>
                </Button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b px-4 py-2">
                  <h2 id="archive-title" className="min-w-0 truncate text-lg font-bold">
                    {detail?.title ?? 'Đang tải…'}
                  </h2>
                  {detail ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-sky px-2.5 py-0.5 text-xs font-semibold text-sky-foreground">
                        {VISIBILITY_LABEL[detail.visibility]}
                      </span>
                      {actionable ? <SessionHeaderActions session={detail} busy={false} /> : null}
                    </div>
                  ) : null}
                </div>
                <ChatThread messages={detail?.messages ?? []} live={IDLE_CHAT} hideSosNotes={false} />
              </>
            )}
          </section>
        ) : (
          <p className="paper self-start p-4 text-muted-foreground">Chọn một phiên để đọc lại.</p>
        )}
      </div>
    </div>
  )
}
