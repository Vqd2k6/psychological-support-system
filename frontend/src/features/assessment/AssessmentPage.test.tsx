import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { setReduceMotion } from '@/lib/motion'
import { apiError, json, mockApi, profile, renderRoute } from '@/test/utils'

import { CURRENT } from './questions'

const CASE = '00000000-0000-4000-8000-0000000000ca'
const SUBMISSION = '00000000-0000-4000-8000-0000000000cb'
const DONE = 'Bạn đã hoàn thành phần tìm hiểu trải nghiệm công việc!'

/** Test đi đủ 12 câu bấm hơn 30 lần, quá hạn 5 giây mặc định khi máy đang bận. */
const WHOLE_TALK = { timeout: 20_000 }

type User = ReturnType<typeof renderRoute>['user']

function created(sosTriggered = false) {
  return json(201, { data: { id: SUBMISSION, caseId: CASE, submittedAt: '2026-12-17T02:00:00Z', sosTriggered } })
}

const notTriggered = () => json(200, { data: { sosTriggered: false } })

const triggered = () =>
  json(200, {
    data: {
      sosTriggered: true,
      sos: {
        state: 'SOS_PENDING_CONFIRM',
        message: 'Mình ở đây cùng bạn.',
        hotlines: [{ label: 'Gọi cấp cứu y tế 115', phone: '115', hours: '24/7' }],
        responseNotice: 'Tâm lý viên sẽ phản hồi trong giờ làm việc.',
      },
    },
  })

/** Ô nhập của câu mở thứ `index` (từ 0): tên ô chính là câu hỏi. */
const openBox = (index: number) => screen.findByRole('textbox', { name: CURRENT.open[index] })
const next = (user: User) => user.click(screen.getByRole('button', { name: 'Tiếp theo' }))

/** Để trống 2 câu mở đầu rồi qua đoạn chuyển, dừng ở câu trắc nghiệm đầu tiên. */
async function skipToQuiz(user: User) {
  await openBox(0)
  await next(user)
  await openBox(1)
  await next(user)
  await screen.findByText(/Tiếp theo là một số câu hỏi/)
  await next(user)
}

/** Chọn "Đồng ý" cho 11 câu đầu và "Tôi chưa sẵn sàng trả lời" cho câu cuối. */
async function answerQuiz(user: User) {
  for (let question = 1; question <= 12; question += 1) {
    expect(await screen.findByText(`Câu ${question}/12`)).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: question === 12 ? 'Tôi chưa sẵn sàng trả lời' : 'Đồng ý' }))
    await next(user)
  }
}

describe('Trò chuyện', () => {
  it(
    'đi trọn cuộc trò chuyện: lời báo ở bước đầu, câu mở để trống gửi null, gửi đúng bộ câu 2',
    WHOLE_TALK,
    async () => {
      const { calls } = mockApi({
        'GET /me': () => json(200, { data: profile() }),
        'PUT /assessments/open-answers/1': notTriggered,
        'PUT /assessments/open-answers/3': notTriggered,
        'POST /assessments': () => created(),
      })
      const { user } = renderRoute('/employee/assessment')

      await user.type(await openBox(0), 'Mình làm thêm giờ nhiều hơn')
      expect(screen.getByText(/Tâm lý viên phụ trách sẽ đọc câu trả lời.*kể cả khi bạn chưa gửi/)).toBeInTheDocument()
      await next(user)
      await openBox(1)
      expect(screen.getByText(CURRENT.open[1]!)).toHaveFocus()
      await next(user)
      expect(await screen.findByText('Cảm ơn bạn đã chia sẻ.')).toHaveFocus()
      await next(user)

      // Chưa chọn thì không sang câu sau.
      expect(await screen.findByText('Câu 1/12')).toBeInTheDocument()
      await next(user)
      expect(screen.getByRole('alert')).toHaveTextContent('Hãy chọn một phương án')
      expect(screen.getByText('Câu 1/12')).toBeInTheDocument()
      await answerQuiz(user)

      await user.type(await openBox(2), 'Mình muốn nói thêm về ca trực')
      await user.click(screen.getByRole('button', { name: 'Hoàn tất' }))
      const confirm = await screen.findByRole('dialog', { name: 'Xác nhận gửi câu trả lời' })
      expect(calls.some((call) => call.method === 'POST')).toBe(false)
      await user.click(within(confirm).getByRole('button', { name: 'Gửi câu trả lời' }))

      expect(await screen.findByRole('heading', { name: DONE })).toBeInTheDocument()
      const puts = calls.filter((call) => call.method === 'PUT')
      // Rời ô (blur) và bấm nút cùng một câu: chỉ kiểm một lần. Câu để trống không kiểm.
      expect(puts.map((call) => new URL(call.url).pathname.slice(-1))).toEqual(['1', '3'])
      const post = calls.find((call) => call.method === 'POST')
      expect(post?.headers.get('Idempotency-Key')).toBeTruthy()
      expect(await post?.json()).toEqual({
        questionSet: 2,
        openAnswers: ['Mình làm thêm giờ nhiều hơn', null, 'Mình muốn nói thêm về ca trực'],
        quizChoices: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 6],
      })

      // Gửi xong vẫn trò chuyện thêm lần nữa được, bắt đầu lại từ đầu với ô trống.
      await user.click(screen.getByRole('button', { name: 'Trò chuyện tiếp lần nữa' }))
      expect(await openBox(0)).toHaveValue('')
    },
  )

  it('rời ô trống hay rời ô mà chữ không đổi thì không gọi kiểm tra', async () => {
    const { calls } = mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'PUT /assessments/open-answers/1': notTriggered,
    })
    const { user } = renderRoute('/employee/assessment')

    await user.click(await openBox(0))
    await user.tab()
    expect(calls.filter((call) => call.method === 'PUT')).toHaveLength(0)

    await user.type(await openBox(0), 'Một chút mệt')
    await user.tab()
    await waitFor(() => expect(calls.filter((call) => call.method === 'PUT')).toHaveLength(1))
    await user.click(await openBox(0))
    await user.tab()
    expect(calls.filter((call) => call.method === 'PUT')).toHaveLength(1)
  })

  it('đang kiểm câu mở thì khóa nút, kiểm xong mới sang câu sau', async () => {
    let answer!: (response: Response) => void
    mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'PUT /assessments/open-answers/1': () => new Promise<Response>((resolve) => (answer = resolve)),
    })
    const { user } = renderRoute('/employee/assessment')

    await user.type(await openBox(0), 'Mình làm thêm giờ nhiều hơn')
    await next(user)
    expect(await screen.findByRole('button', { name: 'Đợi mình một chút…' })).toBeDisabled()
    answer(notTriggered())
    expect(await openBox(1)).toBeInTheDocument()
  })

  it('câu mở dính Nhóm 1 khi rời ô: dừng lại, hiện khối SOS ngay rồi cho quay lại đúng câu', async () => {
    mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'PUT /assessments/open-answers/1': triggered,
    })
    const { user } = renderRoute('/employee/assessment')

    await user.type(await openBox(0), 'một câu đáng lo')
    await user.tab()

    const heading = await screen.findByRole('heading', { name: 'Hỗ trợ trực tiếp' })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(screen.getByText('Mình tạm dừng câu hỏi ở đây')).toBeInTheDocument()
    expect(screen.getByText('Mình ở đây cùng bạn.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Tiếp tục khi bạn thấy an toàn' }))
    expect(await openBox(0)).toHaveValue('một câu đáng lo')
  })

  it('câu chia sẻ bổ sung dính Nhóm 1 khi bấm Hoàn tất: hiện khối SOS, chưa mở hộp xác nhận', WHOLE_TALK, async () => {
    mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'PUT /assessments/open-answers/3': triggered,
    })
    const { user } = renderRoute('/employee/assessment')

    await skipToQuiz(user)
    await answerQuiz(user)
    await user.type(await openBox(2), 'một câu đáng lo')
    await user.click(screen.getByRole('button', { name: 'Hoàn tất' }))
    expect(await screen.findByRole('heading', { name: 'Hỗ trợ trực tiếp' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Thấy an toàn rồi thì vẫn gửi tiếp được.
    await user.click(screen.getByRole('button', { name: 'Tiếp tục khi bạn thấy an toàn' }))
    expect(await openBox(2)).toHaveValue('một câu đáng lo')
    await user.click(screen.getByRole('button', { name: 'Hoàn tất' }))
    expect(await screen.findByRole('dialog', { name: 'Xác nhận gửi câu trả lời' })).toBeInTheDocument()
  })

  it(
    'gửi lỗi rồi bấm lại thì dùng cùng Idempotency-Key; có SOS thì màn hoàn thành kèm hỗ trợ',
    WHOLE_TALK,
    async () => {
      let attempt = 0
      const { calls } = mockApi({
        'GET /me': () => json(200, { data: profile() }),
        'POST /assessments': () => {
          attempt += 1
          return attempt === 1 ? apiError(503, 'ERR-COMMON-503', 'Hệ thống đang bận.') : created(true)
        },
      })
      const { user } = renderRoute('/employee/assessment')

      await skipToQuiz(user)
      await answerQuiz(user)
      await openBox(2)
      await user.click(screen.getByRole('button', { name: 'Hoàn tất' }))
      await user.click(await screen.findByRole('button', { name: 'Gửi câu trả lời' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('Hệ thống đang bận.')
      await user.click(screen.getByRole('button', { name: 'Gửi câu trả lời' }))

      expect(await screen.findByRole('heading', { name: DONE })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Hỗ trợ trực tiếp' })).toBeInTheDocument()
      const posts = calls.filter((call) => call.method === 'POST')
      expect(posts).toHaveLength(2)
      expect(posts[1]?.headers.get('Idempotency-Key')).toBe(posts[0]?.headers.get('Idempotency-Key'))
    },
  )

  it('đã chia sẻ dở mà rời trang thì hỏi lại', async () => {
    mockApi({ 'GET /me': () => json(200, { data: profile() }) })
    const { user, router } = renderRoute('/employee/assessment')

    await openBox(0)
    await next(user)
    await openBox(1)
    const home = () => screen.getAllByRole('link', { name: 'Trang chủ' })[0]!
    await user.click(home())
    await user.click(await screen.findByRole('button', { name: 'Ở lại tiếp tục' }))
    expect(router.state.location.pathname).toBe('/employee/assessment')

    await user.click(home())
    await user.click(await screen.findByRole('button', { name: 'Rời trang' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/employee'))
  })

  it('mới mở, chưa viết gì thì rời trang không bị hỏi', async () => {
    mockApi({ 'GET /me': () => json(200, { data: profile() }) })
    const { user, router } = renderRoute('/employee/assessment')

    await openBox(0)
    await user.click(screen.getAllByRole('link', { name: 'Trang chủ' })[0]!)
    await waitFor(() => expect(router.state.location.pathname).toBe('/employee'))
  })

  it('giữ hướng trượt tiến/lùi, hỗ trợ phím Enter và tôn trọng giảm chuyển động', async () => {
    delete document.documentElement.dataset.motion
    setReduceMotion(false)
    mockApi({ 'GET /me': () => json(200, { data: profile() }) })
    const { user } = renderRoute('/employee/assessment')
    const stepBody = () => screen.getByRole('region', { name: 'Trò chuyện' }).lastElementChild

    await openBox(0)
    expect(stepBody()).not.toHaveClass('assessment-step-forward')
    await skipToQuiz(user)
    expect(await screen.findByText('Câu 1/12')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Tiến trình câu hỏi' })).toHaveAttribute('value', '1')
    expect(stepBody()).toHaveClass('assessment-step-forward')

    // Chưa chọn mà bấm Enter trên radio: báo lỗi, không sang câu sau.
    screen.getByRole('radio', { name: 'Hoàn toàn không đồng ý' }).focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('Hãy chọn một phương án')

    // Đã chọn rồi bấm Enter: sang câu tiếp theo.
    const agreed = screen.getByRole('radio', { name: 'Đồng ý' })
    await user.click(agreed)
    agreed.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Câu 2/12')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Quay lại' }))
    expect(await screen.findByText('Câu 1/12')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Đồng ý' })).toBeChecked()
    expect(stepBody()).toHaveAttribute('data-direction', 'backward')
    expect(stepBody()).toHaveClass('assessment-step-backward')

    // Bật Giảm chuyển động: tắt lớp hoạt ảnh trượt.
    setReduceMotion(true)
    await next(user)
    expect(await screen.findByText('Câu 2/12')).toBeInTheDocument()
    expect(stepBody()).not.toHaveClass('assessment-step-forward')
    setReduceMotion(false)
  })
})
