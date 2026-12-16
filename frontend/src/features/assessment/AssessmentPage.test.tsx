import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { setReduceMotion } from '@/lib/motion'
import { apiError, json, mockApi, profile, renderRoute } from '@/test/utils'

const CASE = '00000000-0000-4000-8000-0000000000ca'
const SUBMISSION = '00000000-0000-4000-8000-0000000000cb'
const INPUT = 'Bạn muốn kể điều gì?'

type User = ReturnType<typeof renderRoute>['user']

function created(sosTriggered = false) {
  return json(201, { data: { id: SUBMISSION, caseId: CASE, submittedAt: '2026-12-14T02:00:00Z', sosTriggered } })
}

const notTriggered = () => json(200, { data: { sosTriggered: false } })

/** Bỏ qua 2 câu mở, chọn "Đồng ý" cho 11 câu đầu và "Chưa sẵn sàng trả lời" cho câu cuối. */
async function answerQuiz(user: User) {
  for (let question = 1; question <= 12; question += 1) {
    expect(await screen.findByText(`Câu ${question} / 12`)).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: question === 12 ? 'Chưa sẵn sàng trả lời' : 'Đồng ý' }))
    await user.click(screen.getByRole('button', { name: question === 12 ? 'Hoàn tất câu cuối' : 'Sang câu tiếp theo' }))
  }
}

async function start(user: User) {
  await user.click(await screen.findByRole('button', { name: 'Bắt đầu tự đánh giá' }))
}

describe('Bài tự đánh giá', () => {
  it('làm trọn bài: kiểm câu mở, bỏ qua thì gửi null, bắt chọn trắc nghiệm, nộp đúng 12 chỉ số', async () => {
    const { calls } = mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'PUT /assessments/open-answers/1': notTriggered,
      'POST /assessments': () => created(),
    })
    const { user } = renderRoute('/employee/assessment')

    await start(user)
    expect(screen.getByText(/điều gì đã thay đổi trong cách mình làm việc/)).toHaveFocus()
    await user.type(screen.getByLabelText(INPUT), 'Mình làm thêm giờ nhiều hơn')
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    expect(await screen.findByText('Câu mở 2 / 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Bỏ qua câu này' }))

    // Chưa chọn thì không sang câu sau.
    await user.click(await screen.findByRole('button', { name: 'Sang câu tiếp theo' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Hãy chọn một phương án')
    expect(screen.getByText('Câu 1 / 12')).toBeInTheDocument()

    await answerQuiz(user)
    expect(await screen.findByText(/1 câu "Chưa sẵn sàng trả lời"/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }))

    expect(await screen.findByRole('dialog', { name: 'Đã nộp bài tự đánh giá' })).toBeInTheDocument()
    const puts = calls.filter((call) => call.method === 'PUT')
    // Rời ô (blur) và bấm "Tiếp tục" cùng một câu: chỉ kiểm một lần. Câu bỏ qua không kiểm.
    expect(puts).toHaveLength(1)
    expect(await puts[0]?.json()).toEqual({ answer: 'Mình làm thêm giờ nhiều hơn' })
    const post = calls.find((call) => call.method === 'POST')
    expect(post?.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await post?.json()).toEqual({
      openAnswers: ['Mình làm thêm giờ nhiều hơn', null],
      quizChoices: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 6],
    })
  })

  it('rời ô trống hay rời ô mà chữ không đổi thì không gọi kiểm tra', async () => {
    const { calls } = mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'PUT /assessments/open-answers/1': notTriggered,
    })
    const { user } = renderRoute('/employee/assessment')

    await start(user)
    await user.click(screen.getByLabelText(INPUT))
    await user.tab()
    expect(calls.filter((call) => call.method === 'PUT')).toHaveLength(0)

    await user.type(screen.getByLabelText(INPUT), 'Một chút mệt')
    await user.tab()
    await waitFor(() => expect(calls.filter((call) => call.method === 'PUT')).toHaveLength(1))
    await user.click(screen.getByLabelText(INPUT))
    await user.tab()
    expect(calls.filter((call) => call.method === 'PUT')).toHaveLength(1)
  })

  it('đang kiểm câu mở thì khóa nút, không bấm "Bỏ qua" chen vào được', async () => {
    let answer!: (response: Response) => void
    mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'PUT /assessments/open-answers/1': () => new Promise<Response>((resolve) => (answer = resolve)),
    })
    const { user } = renderRoute('/employee/assessment')

    await start(user)
    await user.type(screen.getByLabelText(INPUT), 'Mình làm thêm giờ nhiều hơn')
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))

    expect(await screen.findByRole('button', { name: 'Đang kiểm tra…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Bỏ qua câu này' })).toBeDisabled()
    answer(json(200, { data: { sosTriggered: false } }))
    expect(await screen.findByText('Câu mở 2 / 2')).toBeInTheDocument()
  })

  it('câu mở dính Nhóm 1 khi rời ô: dừng bài, hiện khối SOS ngay rồi cho quay lại', async () => {
    mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'PUT /assessments/open-answers/1': () =>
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
        }),
    })
    const { user } = renderRoute('/employee/assessment')

    await start(user)
    await user.type(screen.getByLabelText(INPUT), 'một câu đáng lo')
    await user.tab()

    const heading = await screen.findByRole('heading', { name: 'Hỗ trợ trực tiếp' })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(screen.getByText('Mình tạm dừng câu hỏi ở đây')).toBeInTheDocument()
    expect(screen.getByText('Mình ở đây cùng bạn.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Tiếp tục khi bạn thấy an toàn' }))
    expect(screen.getByLabelText(INPUT)).toHaveValue('một câu đáng lo')
    expect(screen.getByText('Câu mở 1 / 2')).toBeInTheDocument()
  })

  it('nộp lỗi rồi bấm lại thì dùng cùng Idempotency-Key; bài có SOS thì hộp thoại kèm hỗ trợ', async () => {
    let attempt = 0
    const { calls } = mockApi({
      'GET /me': () => json(200, { data: profile() }),
      'POST /assessments': () => {
        attempt += 1
        return attempt === 1 ? apiError(503, 'ERR-COMMON-503', 'Hệ thống đang bận.') : created(true)
      },
    })
    const { user } = renderRoute('/employee/assessment')

    await start(user)
    await user.click(screen.getByRole('button', { name: 'Bỏ qua câu này' }))
    await user.click(await screen.findByRole('button', { name: 'Bỏ qua câu này' }))
    await answerQuiz(user)
    await user.click(await screen.findByRole('button', { name: 'Nộp bài' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Hệ thống đang bận.')
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }))

    const dialog = await screen.findByRole('dialog', { name: 'Đã nộp bài tự đánh giá' })
    expect(within(dialog).getByRole('heading', { name: 'Hỗ trợ trực tiếp' })).toBeInTheDocument()
    const posts = calls.filter((call) => call.method === 'POST')
    expect(posts).toHaveLength(2)
    expect(posts[1]?.headers.get('Idempotency-Key')).toBe(posts[0]?.headers.get('Idempotency-Key'))
  })

  it('đang làm dở mà rời trang thì hỏi lại', async () => {
    mockApi({ 'GET /me': () => json(200, { data: profile() }) })
    const { user, router } = renderRoute('/employee/assessment')

    await start(user)
    const home = () => screen.getAllByRole('link', { name: 'Trang chủ' })[0]!
    await user.click(home())
    await user.click(await screen.findByRole('button', { name: 'Ở lại làm tiếp' }))
    expect(router.state.location.pathname).toBe('/employee/assessment')

    await user.click(home())
    await user.click(await screen.findByRole('button', { name: 'Rời trang' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/employee'))
  })

  it('không còn thanh %, giữ hướng trượt tiến/lùi, hỗ trợ phím Enter và tôn trọng giảm chuyển động', async () => {
    delete document.documentElement.dataset.motion
    setReduceMotion(false)
    mockApi({ 'GET /me': () => json(200, { data: profile() }) })
    const { user } = renderRoute('/employee/assessment')
    const stepBody = () => screen.getByRole('region', { name: 'Bài tự đánh giá' }).lastElementChild

    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()

    await start(user)
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(stepBody()).toHaveAttribute('data-direction', 'forward')
    expect(stepBody()).toHaveClass('assessment-step-forward')

    await user.click(screen.getByRole('button', { name: 'Bỏ qua câu này' }))
    expect(stepBody()).toHaveAttribute('data-direction', 'forward')

    await user.click(screen.getByRole('button', { name: 'Bỏ qua câu này' }))
    expect(await screen.findByText('Câu 1 / 12')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()

    // Chưa chọn mà bấm Enter trên radio: báo lỗi, không sang câu sau.
    const firstChoice = screen.getByRole('radio', { name: 'Rất không đồng ý' })
    firstChoice.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('Hãy chọn một phương án')
    expect(screen.getByText('Câu 1 / 12')).toBeInTheDocument()

    // Đã chọn rồi bấm Enter: sang câu tiếp theo.
    const agreed = screen.getByRole('radio', { name: 'Đồng ý' })
    await user.click(agreed)
    agreed.focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Câu 2 / 12')).toBeInTheDocument()
    expect(stepBody()).toHaveAttribute('data-direction', 'forward')

    // Quay lại: đổi sang hướng backward.
    await user.click(screen.getByRole('button', { name: 'Quay lại' }))
    expect(await screen.findByText('Câu 1 / 12')).toBeInTheDocument()
    expect(stepBody()).toHaveAttribute('data-direction', 'backward')
    expect(stepBody()).toHaveClass('assessment-step-backward')

    // Bật Giảm chuyển động: tắt lớp hoạt ảnh trượt.
    setReduceMotion(true)
    await user.click(screen.getByRole('button', { name: 'Sang câu tiếp theo' }))
    expect(await screen.findByText('Câu 2 / 12')).toBeInTheDocument()
    expect(stepBody()).not.toHaveClass('assessment-step-forward')
    setReduceMotion(false)
  })
})
