import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cn } from 'cn'
import { ClipboardList, History, RotateCcw } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { DemoAiNotice } from '@/components/DemoNotice'
import { FormError } from '@/components/FormAlert'
import conversationLg from '@/assets/seahorses/scene-conversation-1536.webp'
import conversationSm from '@/assets/seahorses/scene-conversation-768.webp'
import { PageTitle } from '@/components/PageTitle'
import { Scene } from '@/components/Scene'
import { Button } from '@/components/ui/button'
import { formatCountdown, useCountdown } from '@/features/auth/countdown'
import { HotlineList, SosPanel } from '@/features/support/SosPanel'
import { api, newIdempotencyKey } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'

import { ChatThread } from './ChatThread'
import { Composer } from './Composer'
import { chatKeys, quickPromptsQuery, sessionQuery, VISIBILITY_LABEL } from './queries'
import { SessionActions } from './SessionActions'
import { SessionList } from './SessionList'
import { useChatStream } from './useChatStream'

const NEW = 'new'

/** FR-EMP-02: banner minh bạch vai trò AI. */
const AI_NOTICE =
  'Bạn đang trò chuyện với Trợ lý AI Seahorses — không phải nhà tham vấn chuyên môn và không đưa ra chẩn đoán y khoa.'

/** SCR-EMP-02: chat tự vấn với AI, lịch sử phiên, gửi Tâm lý viên, khối SOS. */
export function ChatPage() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const textarea = useRef<HTMLTextAreaElement>(null)
  const stream = useChatStream(sessionId)
  const { live } = stream

  const detailQuery = useQuery({ ...sessionQuery(sessionId ?? '', !live.streaming), enabled: sessionId !== undefined })
  const detail = sessionId ? detailQuery.data : undefined

  // Bản nháp theo từng phiên; phiên chưa tạo dùng khóa "new".
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const draftKey = sessionId ?? NEW
  const draft = drafts[draftKey] ?? ''
  const setDraft = (key: string, value: string) => setDrafts((previous) => ({ ...previous, [key]: value }))

  // Lỗi và giới hạn chỉ thuộc phiên đang mở.
  const [notice, setNotice] = useState<{ for: string; message: string } | null>(null)
  const [limitHitFor, setLimitHitFor] = useState<string | null>(null)
  // Giới hạn tần suất tính theo nhân viên (mọi phiên), không theo phiên.
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null)
  const cooldown = useCountdown(cooldownUntil)
  const [historyOpen, setHistoryOpen] = useState(false)

  const createSession = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST('/chat/sessions', { params: { header: { 'Idempotency-Key': newIdempotencyKey() } } })).data
        .id,
  })

  const showPrompts = !detail?.messages.length && !live.outgoing && !live.streaming
  const prompts = useQuery({ ...quickPromptsQuery, enabled: showPrompts })

  function handleRejection(id: string, error: unknown) {
    if (error instanceof ApiError) {
      if (error.code === 'ERR-CHAT-002') {
        setLimitHitFor(id)
        return
      }
      if (error.status === 429) setCooldownUntil(Date.now() + (error.retryAfter ?? 60) * 1000)
      if (error.code === 'ERR-CHAT-005' || error.code === 'ERR-CHAT-006') {
        void queryClient.invalidateQueries({ queryKey: chatKeys.session(id) })
      }
    }
    setNotice({ for: id, message: errorMessage(error) })
  }

  async function handleSend() {
    const content = draft.trim()
    if (!content) return
    setNotice(null)
    setDraft(draftKey, '')
    let id = sessionId
    if (!id) {
      try {
        id = await createSession.mutateAsync()
      } catch (error) {
        setDraft(NEW, content)
        setNotice({ for: NEW, message: errorMessage(error) })
        return
      }
    }
    // Bắt đầu gửi trước khi đổi URL, để hook biết luồng này thuộc phiên mới và không ngắt nó.
    const sending = stream.send(id, content)
    if (!sessionId) void navigate(`/employee/chat/${id}`, { replace: true })
    const result = await sending
    if (!result.ok) {
      setDraft(id, content)
      handleRejection(id, result.error)
    }
  }

  async function handleRetry() {
    const result = await stream.retry()
    if (result && !result.ok && sessionId) handleRejection(sessionId, result.error)
  }

  const pendingSos = detail?.visibility === 'SOS_PENDING_CONFIRM'
  const sosLocked = live.sos !== null || pendingSos
  const busy = live.streaming || Boolean(detail?.isReplying)
  const readOnly = detail?.visibility === 'SUBMITTED'
  const atLimit = Boolean(detail && (limitHitFor === detail.id || detail.messageCount >= detail.maxTurns))
  // Luồng kết thúc mà chưa có kết quả xác nhận (đứt mạng): lấy trạng thái từ phiên đã tải lại.
  const sosResult =
    live.sos?.result ??
    (live.sos && !live.streaming && detail && detail.visibility !== 'SOS_PENDING_CONFIRM'
      ? detail.visibility === 'SOS_ESCALATED'
        ? 'SOS_ESCALATED'
        : 'PRIVATE'
      : null)

  let status: string | undefined
  if (sosLocked) status = 'Ô nhập đang tạm khóa.'
  else if (busy) status = 'Trợ lý đang trả lời…'
  else if (cooldown > 0) status = `Bạn gửi hơi nhanh. Thử lại sau ${formatCountdown(cooldown)}.`

  const missing = sessionId !== undefined && detailQuery.isError
  const title = detail?.title ?? (sessionId ? 'Đang tải…' : 'Cuộc trò chuyện mới')

  return (
    <Scene image={{ sm: conversationSm, lg: conversationLg }} className="grid gap-4 p-2 sm:gap-6 sm:p-6 lg:p-8">
      <div className="paper flex flex-wrap items-end justify-between gap-3 p-4 sm:p-5">
        <PageTitle>Trò chuyện với trợ lý AI</PageTitle>
        <Button asChild variant="outline">
          <Link to="/employee/assessment">
            <ClipboardList aria-hidden />
            Làm bài tự đánh giá
          </Link>
        </Button>
      </div>

      <div className="grid items-start gap-6 md:grid-cols-[17rem_minmax(0,1fr)]">
        <aside aria-labelledby="chat-history-title" className="paper grid gap-3 p-3 sm:p-4">
          <h2 id="chat-history-title" className="sr-only md:not-sr-only md:text-lg md:font-bold">
            Lịch sử trò chuyện
          </h2>
          <Button
            variant="outline"
            className="md:hidden"
            aria-expanded={historyOpen}
            aria-controls="chat-history"
            onClick={() => setHistoryOpen((open) => !open)}
          >
            <History aria-hidden />
            Lịch sử trò chuyện
          </Button>
          <div id="chat-history" className={cn(historyOpen ? 'block' : 'hidden', 'md:block')}>
            <SessionList activeId={sessionId} />
          </div>
        </aside>

        <section aria-labelledby="chat-title" className="paper grid gap-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-3">
            <h2 id="chat-title" className="text-lg font-bold">
              {title}
            </h2>
            {detail ? (
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-full bg-sky px-3 py-1 text-sky-foreground">
                  {VISIBILITY_LABEL[detail.visibility]}
                </span>
                <span className="text-muted-foreground">
                  {detail.messageCount}/{detail.maxTurns} lượt
                </span>
              </p>
            ) : null}
          </div>

          <p className="border-b bg-sky px-4 py-2 text-sm text-sky-foreground">{AI_NOTICE}</p>
          <DemoAiNotice />

          {missing ? (
            <div className="grid gap-3 p-4">
              <FormError>Không mở được cuộc trò chuyện này. Có thể nó đã bị xóa.</FormError>
              <Button asChild variant="outline" className="w-fit">
                <Link to="/employee/chat">Bắt đầu cuộc trò chuyện mới</Link>
              </Button>
            </div>
          ) : (
            <>
              {detail && (detail.visibility === 'PRIVATE' || detail.visibility === 'SUBMITTED') ? (
                <div className="border-b px-4 py-3">
                  <SessionActions session={detail} busy={busy || sosLocked} />
                </div>
              ) : null}

              {showPrompts && prompts.data?.length ? (
                <div className="grid gap-2 px-4 pt-3">
                  <p className="text-sm text-muted-foreground">Bạn có thể bắt đầu bằng một gợi ý:</p>
                  <ul className="flex flex-wrap gap-2">
                    {prompts.data.map((prompt) => (
                      <li key={prompt.id}>
                        <button
                          type="button"
                          className="min-h-11 rounded-xl border bg-card px-3 py-2 text-left text-sm hover:bg-accent"
                          onClick={() => {
                            setDraft(draftKey, prompt.promptText)
                            textarea.current?.focus()
                          }}
                        >
                          {prompt.promptText}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <ChatThread messages={detail?.messages ?? []} live={live} hideSosNotes={sosLocked} />

              {live.sos || pendingSos ? (
                <div className="px-4 pb-4">
                  <SosPanel block={live.sos?.block} focusOnMount>
                    {live.sos && sosResult ? (
                      <div className="grid gap-3">
                        {sosResult === 'SOS_ESCALATED' ? (
                          <p>
                            Nội dung cuộc trò chuyện đã được chuyển cho Tâm lý viên phụ trách. Bạn không cần làm gì
                            thêm.
                          </p>
                        ) : null}
                        <Button variant="outline" className="w-fit" onClick={stream.acknowledgeSos}>
                          Tiếp tục khi bạn thấy an toàn
                        </Button>
                      </div>
                    ) : (
                      <p role="status" className="font-semibold">
                        Đang xử lý an toàn…
                      </p>
                    )}
                  </SosPanel>
                </div>
              ) : null}

              {live.failure ? (
                <div role="alert" className="mx-4 mb-4 grid gap-3 rounded-xl border bg-card p-4">
                  <p className="font-semibold">{live.failure.info.message}</p>
                  <HotlineList lines={live.failure.info.hotlines} />
                  <Button
                    variant="outline"
                    className="w-fit"
                    disabled={live.streaming}
                    onClick={() => void handleRetry()}
                  >
                    <RotateCcw aria-hidden />
                    Thử lại
                  </Button>
                </div>
              ) : null}

              {atLimit && !readOnly ? (
                <div role="status" className="mx-4 mb-4 grid gap-2 rounded-xl border bg-card p-4">
                  <p>
                    Cuộc trò chuyện này đã đủ {detail?.maxTurns} lượt và vẫn được lưu nội bộ. Bạn có thể gửi cho Tâm lý
                    viên hoặc bắt đầu cuộc trò chuyện mới.
                  </p>
                  <Button asChild variant="outline" className="w-fit">
                    <Link to="/employee/chat">Cuộc trò chuyện mới</Link>
                  </Button>
                </div>
              ) : null}

              {notice && notice.for === draftKey && !atLimit ? (
                <div className="mx-4 mb-4">
                  <FormError>{notice.message}</FormError>
                </div>
              ) : null}

              {readOnly ? (
                <p className="border-t px-4 py-3 text-sm">
                  Cuộc trò chuyện đã gửi cho Tâm lý viên nên chỉ còn để đọc. Bạn có thể bắt đầu cuộc trò chuyện mới bất
                  cứ lúc nào.
                </p>
              ) : (
                <Composer
                  textareaRef={textarea}
                  value={draft}
                  onChange={(value) => setDraft(draftKey, value)}
                  onSend={() => void handleSend()}
                  locked={sosLocked}
                  // Đủ lượt vẫn cho gửi: tin dính Nhóm 1 vẫn phải tới được backend để kích hoạt SOS (D42).
                  canSend={!busy && cooldown === 0 && !createSession.isPending && !missing}
                  status={status}
                />
              )}
            </>
          )}
        </section>
      </div>
    </Scene>
  )
}
