import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cn } from 'cn'
import { ClipboardList, History, Info, Plus, RotateCcw } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { DemoAiNotice } from '@/components/DemoAiNotice'
import { FormError } from '@/components/FormAlert'
import conversationLg from '@/assets/seahorses/scene-conversation-1536.webp'
import conversationSm from '@/assets/seahorses/scene-conversation-768.webp'
import { PageTitle } from '@/components/PageTitle'
import { Scene } from '@/components/Scene'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatCountdown, useCountdown } from '@/features/auth/countdown'
import { HotlineList, SosPanel } from '@/features/support/SosPanel'
import { api, newIdempotencyKey } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'

import { ChatThread } from './ChatThread'
import { Composer } from './Composer'
import { chatKeys, quickPromptsQuery, sessionQuery, VISIBILITY_LABEL } from './queries'
import { SessionHeaderActions } from './SessionActions'
import { SessionList } from './SessionList'
import { useChatStream } from './useChatStream'

const NEW = 'new'

/** FR-EMP-02: banner minh bạch vai trò AI. */
const AI_NOTICE =
  'Bạn đang trò chuyện với Trợ lý AI Seahorses — không phải nhà tham vấn chuyên môn và không đưa ra chẩn đoán y khoa.'

/**
 * SCR-EMP-02: chat tự vấn với AI, lịch sử phiên, gửi Tâm lý viên, khối SOS. Từ 768 px khung vừa một màn hình:
 * lịch sử và tin nhắn cuộn riêng, ô nhập luôn ở đáy.
 */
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

  const hasMessages = (detail?.messages.length ?? 0) > 0 || live.outgoing !== null

  const starters =
    showPrompts && prompts.data?.length ? (
      <div className="mb-3 grid gap-2">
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
    ) : null

  return (
    <Scene
      image={{ sm: conversationSm, lg: conversationLg }}
      className="grid p-2 sm:p-3 md:h-[calc(100dvh-var(--portal-chrome))] md:min-h-[32rem] md:grid-rows-[minmax(0,1fr)]"
    >
      <PageTitle title="Trò chuyện" className="sr-only">
        Trò chuyện với trợ lý AI
      </PageTitle>

      <div className="grid gap-3 md:min-h-0 md:grid-cols-[17.5rem_minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)]">
        <aside
          aria-labelledby="chat-history-title"
          className="paper grid content-start gap-3 p-3 md:flex md:min-h-0 md:flex-col"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="chat-history-title" className="sr-only md:not-sr-only md:text-lg md:font-bold">
              Lịch sử trò chuyện
            </h2>
            <Button
              variant="outline"
              className="flex-1 md:hidden"
              aria-expanded={historyOpen}
              aria-controls="chat-history"
              onClick={() => setHistoryOpen((open) => !open)}
            >
              <History aria-hidden />
              Lịch sử trò chuyện
            </Button>
            <Button asChild variant="outline" size="icon" className="shrink-0">
              <Link to="/employee/chat" aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới">
                <Plus aria-hidden className="size-5" />
              </Link>
            </Button>
          </div>
          <div
            id="chat-history"
            className={cn(historyOpen ? 'grid' : 'hidden', 'gap-3 md:flex md:min-h-0 md:flex-1 md:flex-col')}
          >
            <SessionList activeId={sessionId} />
            <Link
              to="/employee/assessment"
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md border-t px-1 pt-2 text-sm font-semibold text-heading hover:underline"
            >
              <ClipboardList aria-hidden className="size-4" />
              Làm bài tự đánh giá
            </Link>
          </div>
        </aside>

        <section aria-labelledby="chat-title" className="paper flex flex-col overflow-hidden md:min-h-0">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b px-4 py-2">
            <div className="flex min-w-0 items-center gap-1">
              <h2 id="chat-title" className="truncate text-lg font-bold">
                {title}
              </h2>
              {hasMessages ? <AiNoticeButton /> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {detail ? (
                <p className="flex items-center gap-2 text-xs">
                  <span className="rounded-full bg-sky px-2.5 py-0.5 font-semibold text-sky-foreground">
                    {VISIBILITY_LABEL[detail.visibility]}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {detail.messageCount}/{detail.maxTurns} lượt
                  </span>
                </p>
              ) : null}
              {detail && !missing && (detail.visibility === 'PRIVATE' || detail.visibility === 'SUBMITTED') ? (
                <SessionHeaderActions session={detail} busy={busy || sosLocked} />
              ) : null}
            </div>
          </div>

          {/* FR-EMP-02: banner đầy đủ khi chưa có tin; sau đó xem lại bằng nút (i) cạnh tiêu đề. */}
          {hasMessages ? null : (
            <p className="shrink-0 border-b bg-sky px-4 py-2 text-sm text-sky-foreground">{AI_NOTICE}</p>
          )}
          {/* Cảnh báo quyền riêng tư của bản demo: luôn hiện, chỉ thu gọn. */}
          <DemoAiNotice className="shrink-0 px-4 py-1.5 text-xs" />

          {missing ? (
            <div className="grid gap-3 p-4">
              <FormError>Không mở được cuộc trò chuyện này. Có thể nó đã bị xóa.</FormError>
              <Button asChild variant="outline" className="w-fit">
                <Link to="/employee/chat">Bắt đầu cuộc trò chuyện mới</Link>
              </Button>
            </div>
          ) : (
            <>
              <ChatThread messages={detail?.messages ?? []} live={live} hideSosNotes={sosLocked} before={starters}>
                {live.sos || pendingSos ? (
                  <div className="mt-3">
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
                  <div role="alert" className="mt-3 grid gap-3 rounded-xl border bg-card p-4">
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
                  <div role="status" className="mt-3 grid gap-2 rounded-xl border bg-card p-4">
                    <p>
                      Cuộc trò chuyện này đã đủ {detail?.maxTurns} lượt và vẫn được lưu nội bộ. Bạn có thể gửi cho Tâm
                      lý viên hoặc bắt đầu cuộc trò chuyện mới.
                    </p>
                    <Button asChild variant="outline" className="w-fit">
                      <Link to="/employee/chat">Cuộc trò chuyện mới</Link>
                    </Button>
                  </div>
                ) : null}

                {notice && notice.for === draftKey && !atLimit ? (
                  <div className="mt-3">
                    <FormError>{notice.message}</FormError>
                  </div>
                ) : null}
              </ChatThread>

              {readOnly ? (
                <p className="shrink-0 border-t px-4 py-3 text-sm">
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

/** Nút (i) cạnh tiêu đề: xem lại banner minh bạch vai trò AI sau khi đã bắt đầu trò chuyện. */
function AiNoticeButton() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="shrink-0" aria-label="Thông tin về trợ lý AI">
          <Info aria-hidden className="size-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="paper w-80 p-3 text-sm">
        {AI_NOTICE}
      </PopoverContent>
    </Popover>
  )
}
