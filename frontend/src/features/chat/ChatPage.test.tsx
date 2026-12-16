import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { apiError, controlledSse, json, mockApi, profile, renderRoute, sse } from '@/test/utils'

import type { ChatMessage, ChatSession, ChatSessionDetail } from './queries'

const A = '00000000-0000-4000-8000-0000000000a1'
const B = '00000000-0000-4000-8000-0000000000b2'
const C = '00000000-0000-4000-8000-0000000000c3'
const NOW = '2026-12-14T02:00:00Z'
const INPUT = 'Bạn muốn kể điều gì?'

function session(overrides: Partial<ChatSession> = {}): ChatSession {
  return {
    id: A,
    title: 'Cuộc trò chuyện mới',
    visibility: 'PRIVATE',
    messageCount: 0,
    submittedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

function detail(overrides: Partial<ChatSessionDetail> = {}): ChatSessionDetail {
  return { ...session(), isReplying: false, maxTurns: 50, messages: [], ...overrides }
}

let nextId = 0
function message(sender: ChatMessage['sender'], content: string, triggeredSos = false): ChatMessage {
  nextId += 1
  return {
    id: `00000000-0000-4000-8000-${String(nextId).padStart(12, '0')}`,
    sender,
    content,
    triggeredSos,
    createdAt: NOW,
  }
}

function page<T>(data: T[]) {
  return json(200, { data, meta: { page: 1, limit: 50, total: data.length } })
}

function routes(extra: Parameters<typeof mockApi>[0] = {}): Parameters<typeof mockApi>[0] {
  return {
    'GET /me': () => json(200, { data: profile() }),
    'GET /chat/sessions': () => page([]),
    'GET /chat/quick-prompts': () =>
      page([{ id: 'p1', topicCode: 'WORKLOAD', promptText: 'Gần đây khối lượng công việc khiến mình thấy áp lực.' }]),
    ...extra,
  }
}

/** Phiên `A` có sẵn trên "server": danh sách tin thay đổi theo từng test. */
function storedSession(stored: ChatMessage[], overrides: () => Partial<ChatSessionDetail> = () => ({})) {
  return () => {
    const count = stored.filter((item) => item.sender === 'EMPLOYEE').length
    return json(200, { data: detail({ messages: [...stored], messageCount: count, ...overrides() }) })
  }
}

describe('Trang chat', () => {
  // Chat AI mặc định ẩn (D52); trang này chỉ có khi bật lại.
  beforeEach(() => void vi.stubEnv('VITE_AI_CHAT', '1'))
  afterEach(() => void vi.unstubAllEnvs())

  it.each([
    ['1', true],
    ['', false],
  ])('cờ gói miễn phí "%s": hiện câu báo = %s', async (flag, shown) => {
    vi.stubEnv('VITE_FREE_AI_NOTICE', flag)
    mockApi(routes())
    renderRoute('/employee/chat')
    await screen.findByLabelText(INPUT)
    expect(screen.queryByText(/gói miễn phí của Google/) !== null).toBe(shown)
  })

  it('tin đầu tiên tạo phiên, đổi URL; chữ AI hiện dần và không bị hiện hai lần khi tải lại', async () => {
    const stored: ChatMessage[] = []
    const { calls } = mockApi(
      routes({
        'POST /chat/sessions': () => json(201, { data: session() }),
        [`GET /chat/sessions/${A}`]: storedSession(stored),
        [`POST /chat/sessions/${A}/messages`]: async (request) => {
          const { content } = (await request.json()) as { content: string }
          stored.push(message('EMPLOYEE', content), message('AI', 'Mình nghe bạn đây.'))
          return sse([
            ['message_delta', { delta: 'Mình nghe ' }],
            ['message_delta', { delta: 'bạn đây.' }],
            ['message_done', { messageId: 'm2', messageCount: 1 }],
          ])
        },
      }),
    )
    const { user, router } = renderRoute('/employee/chat')

    await user.type(await screen.findByLabelText(INPUT), 'Dạo này mình hơi mệt')
    await user.click(screen.getByRole('button', { name: 'Gửi' }))

    expect(await screen.findByText('Mình nghe bạn đây.')).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.pathname).toBe(`/employee/chat/${A}`))
    await waitFor(() => expect(screen.queryByText('Trợ lý đang trả lời…')).not.toBeInTheDocument())
    expect(screen.getAllByText('Mình nghe bạn đây.')).toHaveLength(1)
    expect(screen.getAllByText('Dạo này mình hơi mệt')).toHaveLength(1)
    expect(screen.getByLabelText(INPUT)).toHaveValue('')

    const created = calls.find((call) => call.method === 'POST' && call.url.endsWith('/chat/sessions'))
    expect(created?.headers.get('Idempotency-Key')).toBeTruthy()
    const sent = calls.find((call) => call.url.endsWith('/messages'))
    expect(sent?.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await sent?.json()).toEqual({ content: 'Dạo này mình hơi mệt' })
  })

  it('bấm gợi ý thì điền vào ô nhập, chưa gửi', async () => {
    const { calls } = mockApi(routes())
    const { user } = renderRoute('/employee/chat')

    await user.click(await screen.findByRole('button', { name: /khối lượng công việc/ }))

    expect(screen.getByLabelText(INPUT)).toHaveValue('Gần đây khối lượng công việc khiến mình thấy áp lực.')
    expect(screen.getByLabelText(INPUT)).toHaveFocus()
    expect(calls.filter((call) => call.method === 'POST')).toHaveLength(0)
  })

  it('dính Nhóm 1: khóa ô nhập, hiện khối SOS và focus vào đó; có kết quả xác nhận mới cho tiếp tục', async () => {
    const stream = controlledSse()
    const stored: ChatMessage[] = [message('EMPLOYEE', 'Chào'), message('AI', 'Chào bạn.')]
    let visibility: ChatSessionDetail['visibility'] = 'PRIVATE'
    mockApi(
      routes({
        'GET /chat/sessions': () => page([session({ messageCount: 1 })]),
        [`GET /chat/sessions/${A}`]: storedSession(stored, () => ({ visibility })),
        [`POST /chat/sessions/${A}/messages`]: async (request) => {
          const { content } = (await request.json()) as { content: string }
          stored.push(message('EMPLOYEE', content, true))
          return stream.response
        },
      }),
    )
    const { user } = renderRoute(`/employee/chat/${A}`)

    await user.type(await screen.findByLabelText(INPUT), 'một câu đáng lo')
    await user.click(screen.getByRole('button', { name: 'Gửi' }))
    stream.push('sos_triggered', {
      sessionId: A,
      state: 'SOS_PENDING_CONFIRM',
      message: 'Mình đang ở đây cùng bạn.',
      hotlines: [
        { label: 'Gọi cấp cứu y tế 115', phone: '115', hours: '24/7' },
        { label: 'Đường dây nóng Ngày Mai', phone: '+84963061414', hours: '13:00–20:30' },
      ],
      responseNotice: 'Tâm lý viên sẽ phản hồi trong giờ làm việc.',
    })

    const heading = await screen.findByRole('heading', { name: 'Hỗ trợ trực tiếp' })
    await waitFor(() => expect(heading).toHaveFocus())
    // Khối SOS nằm trong vùng cuộn để khung chat cao cố định không cắt mất số đường dây nóng.
    expect(screen.getByRole('region', { name: 'Nội dung cuộc trò chuyện' })).toContainElement(heading)
    expect(screen.getByText('Mình đang ở đây cùng bạn.')).toBeInTheDocument()
    // Khối đã có nút "Gọi 115" riêng nên dòng 115 trong danh sách không lặp lại.
    expect(screen.getAllByRole('link', { name: /115/ })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Gọi 115' })).toHaveAttribute('href', 'tel:115')
    expect(screen.getByRole('link', { name: 'Gọi +84963061414' })).toHaveAttribute('href', 'tel:+84963061414')
    expect(screen.getByText('Đang xử lý an toàn…')).toBeInTheDocument()
    expect(screen.getByLabelText(INPUT)).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Tiếp tục khi bạn thấy an toàn' })).not.toBeInTheDocument()

    visibility = 'SOS_ESCALATED'
    stream.push('sos_confirmation_result', { sessionId: A, state: 'SOS_ESCALATED', retractable: false })
    stream.close()

    await user.click(await screen.findByRole('button', { name: 'Tiếp tục khi bạn thấy an toàn' }))
    expect(screen.queryByRole('heading', { name: 'Hỗ trợ trực tiếp' })).not.toBeInTheDocument()
    expect(screen.getByLabelText(INPUT)).toBeEnabled()
    // Tin dính Nhóm 1 vẫn kèm lối tắt tới trang hỗ trợ.
    expect(screen.getByRole('link', { name: 'Hỗ trợ khẩn cấp' })).toHaveAttribute('href', '/support')
  })

  it('AI lỗi: hiện "Thử lại", và lần gửi lại dùng đúng Idempotency-Key cũ', async () => {
    const stored: ChatMessage[] = []
    let attempt = 0
    const { calls } = mockApi(
      routes({
        [`GET /chat/sessions/${A}`]: storedSession(stored),
        [`POST /chat/sessions/${A}/messages`]: async (request) => {
          attempt += 1
          if (attempt === 1) {
            const { content } = (await request.json()) as { content: string }
            stored.push(message('EMPLOYEE', content))
            return sse([
              ['reply_failed', { code: 'AI_UNAVAILABLE', message: 'Mình chưa trả lời được lúc này.', hotlines: [] }],
            ])
          }
          stored.push(message('AI', 'Giờ thì ổn rồi.'))
          return sse([
            ['message_delta', { delta: 'Giờ thì ổn rồi.' }],
            ['message_done', { messageId: 'm9', messageCount: 1 }],
          ])
        },
      }),
    )
    const { user } = renderRoute(`/employee/chat/${A}`)

    await user.type(await screen.findByLabelText(INPUT), 'Mình thấy áp lực')
    await user.click(screen.getByRole('button', { name: 'Gửi' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Mình chưa trả lời được lúc này.')

    await user.click(screen.getByRole('button', { name: 'Thử lại' }))

    expect(await screen.findByText('Giờ thì ổn rồi.')).toBeInTheDocument()
    const posts = calls.filter((call) => call.url.endsWith('/messages'))
    expect(posts).toHaveLength(2)
    expect(posts[1]?.headers.get('Idempotency-Key')).toBe(posts[0]?.headers.get('Idempotency-Key'))
    expect(await posts[1]?.json()).toEqual({ content: 'Mình thấy áp lực' })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument())
    expect(screen.getAllByText('Mình thấy áp lực')).toHaveLength(1)
  })

  it('đủ lượt: báo và gợi ý nhưng vẫn cho gửi (D42); tin thường bị từ chối thì giữ lại nội dung', async () => {
    mockApi(
      routes({
        [`GET /chat/sessions/${A}`]: () => json(200, { data: detail({ messageCount: 50, maxTurns: 50 }) }),
        [`POST /chat/sessions/${A}/messages`]: () => apiError(422, 'ERR-CHAT-002', 'Phiên đã đủ 50 lượt.'),
      }),
    )
    const { user } = renderRoute(`/employee/chat/${A}`)

    expect(await screen.findByText(/đã đủ 50 lượt và vẫn được lưu nội bộ/)).toBeInTheDocument()
    expect(screen.getByText('50/50 lượt')).toBeInTheDocument()
    await user.type(screen.getByLabelText(INPUT), 'Thêm một câu')
    await user.click(screen.getByRole('button', { name: 'Gửi' }))

    await waitFor(() => expect(screen.getByLabelText(INPUT)).toHaveValue('Thêm một câu'))
  })

  it('gửi quá nhanh (429): đếm ngược theo Retry-After và khóa nút gửi', async () => {
    mockApi(
      routes({
        [`GET /chat/sessions/${A}`]: () => json(200, { data: detail() }),
        [`POST /chat/sessions/${A}/messages`]: () =>
          apiError(429, 'ERR-COMMON-429', 'Bạn thao tác hơi nhanh.', { 'Retry-After': '30' }),
      }),
    )
    const { user } = renderRoute(`/employee/chat/${A}`)

    await user.type(await screen.findByLabelText(INPUT), 'Xin chào')
    await user.click(screen.getByRole('button', { name: 'Gửi' }))

    expect(await screen.findByText('Bạn gửi hơi nhanh. Thử lại sau 00:30.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gửi' })).toBeDisabled()
    expect(screen.getByLabelText(INPUT)).toHaveValue('Xin chào')
  })

  it('chia 2 tab; phiên đã gửi chỉ đọc và có nút thu hồi; phiên SOS không có nút thu hồi', async () => {
    mockApi(
      routes({
        'GET /chat/sessions': () =>
          page([
            session({ id: A, title: 'Áp lực tuần này', messageCount: 1 }),
            session({ id: B, title: 'Gửi tuần trước', visibility: 'SUBMITTED', messageCount: 2 }),
            session({ id: C, title: 'Phiên khẩn', visibility: 'SOS_ESCALATED', messageCount: 1 }),
          ]),
        [`GET /chat/sessions/${B}`]: () =>
          json(200, { data: detail({ id: B, title: 'Gửi tuần trước', visibility: 'SUBMITTED', messageCount: 2 }) }),
        [`GET /chat/sessions/${C}`]: () =>
          json(200, { data: detail({ id: C, title: 'Phiên khẩn', visibility: 'SOS_ESCALATED', messageCount: 1 }) }),
      }),
    )
    const { user } = renderRoute(`/employee/chat/${B}`)

    // Phiên đang mở là phiên đã gửi nên tab "Đã gửi" được chọn sẵn.
    expect(await screen.findByRole('link', { name: /Gửi tuần trước/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Áp lực tuần này/ })).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Thu hồi' })).toBeInTheDocument()
    expect(screen.queryByLabelText(INPUT)).not.toBeInTheDocument()
    expect(screen.getByText(/chỉ còn để đọc/)).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: /Phiên khẩn/ }))
    expect(await screen.findByRole('heading', { name: 'Phiên khẩn' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thu hồi' })).not.toBeInTheDocument()
    expect(screen.getByLabelText(INPUT)).toBeEnabled()

    await user.click(screen.getByRole('tab', { name: 'Lưu nội bộ' }))
    expect(screen.getByRole('link', { name: /Áp lực tuần này/ })).toBeInTheDocument()
  })

  it('gửi cho Tâm lý viên: hộp thoại nêu tên người nhận và gửi consentConfirmed', async () => {
    const { calls } = mockApi(
      routes({
        [`GET /chat/sessions/${A}`]: () => json(200, { data: detail({ messageCount: 1 }) }),
        [`POST /chat/sessions/${A}/submit`]: () => json(200, { data: session({ visibility: 'SUBMITTED' }) }),
      }),
    )
    const { user } = renderRoute(`/employee/chat/${A}`)

    await user.click(await screen.findByRole('button', { name: 'Gửi cho Tâm lý viên' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Trần Bình')
    expect(dialog).toHaveTextContent('chưa mở đọc')
    await user.click(within(dialog).getByRole('button', { name: 'Đồng ý gửi' }))

    await waitFor(() => expect(calls.some((call) => call.url.endsWith('/submit'))).toBe(true))
    const submit = calls.find((call) => call.url.endsWith('/submit'))
    expect(await submit?.json()).toEqual({ consentConfirmed: true })
  })

  it('xóa vĩnh viễn (trong menu ⋯) phải qua 2 bước rồi về trang chat mới', async () => {
    const { calls } = mockApi(
      routes({
        [`GET /chat/sessions/${A}`]: () => json(200, { data: detail({ messageCount: 1 }) }),
        [`DELETE /chat/sessions/${A}`]: () => new Response(null, { status: 204 }),
      }),
    )
    const { user, router } = renderRoute(`/employee/chat/${A}`)

    await user.click(await screen.findByRole('button', { name: 'Tùy chọn cuộc trò chuyện' }))
    await user.click(await screen.findByRole('button', { name: 'Xóa vĩnh viễn' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tiếp tục' }))
    expect(calls.some((call) => call.method === 'DELETE')).toBe(false)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa vĩnh viễn' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/employee/chat'))
    expect(calls.filter((call) => call.method === 'DELETE')).toHaveLength(1)
  })

  it('banner minh bạch AI hiện khi chưa có tin, sau đó thu vào nút (i); câu báo gói miễn phí vẫn luôn hiện', async () => {
    vi.stubEnv('VITE_FREE_AI_NOTICE', '1')
    mockApi(
      routes({
        [`GET /chat/sessions/${A}`]: () =>
          json(200, {
            data: detail({ messageCount: 1, messages: [message('EMPLOYEE', 'Chào'), message('AI', 'Chào bạn.')] }),
          }),
      }),
    )
    const { user } = renderRoute('/employee/chat')
    await screen.findByLabelText(INPUT)
    expect(screen.getByText(/không phải nhà tham vấn chuyên môn/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thông tin về trợ lý AI' })).not.toBeInTheDocument()

    cleanup()
    renderRoute(`/employee/chat/${A}`)
    await screen.findByText('Chào bạn.')
    expect(screen.queryByText(/không phải nhà tham vấn chuyên môn/)).not.toBeInTheDocument()
    expect(screen.getByText(/gói miễn phí của Google/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Thông tin về trợ lý AI' }))
    expect(await screen.findByText(/không phải nhà tham vấn chuyên môn/)).toBeInTheDocument()
  })

  it('lịch sử chia nhóm Hôm nay / 7 ngày qua / Cũ hơn theo giờ Việt Nam', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-16T03:00:00Z')) // 10:00 ngày 16/12 giờ Việt Nam
    mockApi(
      routes({
        'GET /chat/sessions': () =>
          page([
            // 23:30 ngày 15/12 UTC là 06:30 ngày 16/12 giờ Việt Nam.
            session({ id: A, title: 'Sáng nay', updatedAt: '2026-12-15T23:30:00Z' }),
            session({ id: B, title: 'Đầu tuần', updatedAt: '2026-12-13T03:00:00Z' }),
            session({ id: C, title: 'Tháng trước', updatedAt: '2026-11-20T03:00:00Z' }),
          ]),
      }),
    )
    renderRoute('/employee/chat')

    const today = await screen.findByRole('region', { name: 'Hôm nay' })
    expect(within(today).getByRole('link', { name: /Sáng nay/ })).toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: '7 ngày qua' })).getByRole('link', { name: /Đầu tuần/ }),
    ).toBeInTheDocument()
    const older = screen.getByRole('region', { name: 'Cũ hơn' })
    expect(within(older).getByRole('link', { name: /Tháng trước/ })).toHaveTextContent('20/11/2026')
    vi.useRealTimers()
  })

  it('đổi tên và xóa từ menu ⋯ của một mục lịch sử; xóa phiên khác thì cuộc trò chuyện đang mở giữ nguyên', async () => {
    const { calls } = mockApi(
      routes({
        'GET /chat/sessions': () =>
          page([
            session({ id: A, title: 'Đang mở', messageCount: 1 }),
            session({ id: B, title: 'Phiên cũ', messageCount: 1 }),
          ]),
        [`GET /chat/sessions/${A}`]: () => json(200, { data: detail({ title: 'Đang mở', messageCount: 1 }) }),
        [`PATCH /chat/sessions/${B}`]: () => json(200, { data: session({ id: B, title: 'Tên mới' }) }),
        [`DELETE /chat/sessions/${B}`]: () => new Response(null, { status: 204 }),
      }),
    )
    const { user, router } = renderRoute(`/employee/chat/${A}`)

    await user.click(await screen.findByRole('button', { name: 'Tùy chọn: Phiên cũ' }))
    await user.click(await screen.findByRole('button', { name: 'Đổi tên' }))
    const rename = await screen.findByRole('dialog')
    await user.clear(within(rename).getByLabelText('Tên mới'))
    await user.type(within(rename).getByLabelText('Tên mới'), 'Tên mới')
    await user.click(within(rename).getByRole('button', { name: 'Lưu tên' }))
    await waitFor(() => expect(calls.some((call) => call.method === 'PATCH')).toBe(true))
    expect(await calls.find((call) => call.method === 'PATCH')?.json()).toEqual({ title: 'Tên mới' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Tùy chọn: Phiên cũ' }))
    await user.click(await screen.findByRole('button', { name: 'Xóa vĩnh viễn' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tiếp tục' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa vĩnh viễn' }))

    await waitFor(() => expect(calls.some((call) => call.method === 'DELETE')).toBe(true))
    expect(calls.find((call) => call.method === 'DELETE')?.url).toContain(B)
    expect(router.state.location.pathname).toBe(`/employee/chat/${A}`)
  })

  it('mở lại phiên khi AI còn đang trả lời thì hỏi lại tới khi có câu trả lời', async () => {
    const stored: ChatMessage[] = [message('EMPLOYEE', 'Mình vừa đóng tab')]
    let replying = true
    mockApi(
      routes({
        [`GET /chat/sessions/${A}`]: () => {
          const data = detail({ isReplying: replying, messageCount: 1, messages: [...stored] })
          if (replying) {
            replying = false
            stored.push(message('AI', 'Câu trả lời vẫn được lưu.'))
          }
          return json(200, { data })
        },
      }),
    )
    renderRoute(`/employee/chat/${A}`)

    expect(await screen.findByText('Trợ lý đang trả lời…')).toBeInTheDocument()
    expect(await screen.findByText('Câu trả lời vẫn được lưu.', {}, { timeout: 4000 })).toBeInTheDocument()
    expect(screen.queryByText('Trợ lý đang trả lời…')).not.toBeInTheDocument()
  })
})
