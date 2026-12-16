import { useMutation, useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Link, useBlocker } from 'react-router'

import { FormError } from '@/components/FormAlert'
import shellArt from '@/assets/seahorses/art-shell-800.webp'
import conversationLg from '@/assets/seahorses/scene-conversation-1536.webp'
import conversationSm from '@/assets/seahorses/scene-conversation-768.webp'
import { PageTitle } from '@/components/PageTitle'
import { Scene } from '@/components/Scene'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { meQuery } from '@/features/auth/session'
import { SosPanel, type SosBlock } from '@/features/support/SosPanel'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import type { components } from '@/lib/api/schema'
import { useKeyFor } from '@/lib/forms'
import { motionReduced, useMotionReduced } from '@/lib/motion'

import { CURRENT, CURRENT_SET, MAX_OPEN_ANSWER_LENGTH } from './questions'
import { useOpenAnswerCheck, type Position } from './useOpenAnswerCheck'

type Created = components['schemas']['AssessmentCreatedResponse']['data']
type Body = { questionSet: typeof CURRENT_SET; openAnswers: (string | null)[]; quizChoices: number[] }

/** Chỉ số câu mở: 0 và 1 hỏi đầu tiên, 2 là câu chia sẻ bổ sung sau phần trắc nghiệm. */
type OpenIndex = 0 | 1 | 2
type Step = { kind: 'open'; index: OpenIndex } | { kind: 'bridge' } | { kind: 'quiz'; index: number }
type Direction = 'forward' | 'backward'

const CLOSING = 2
const STEPS: readonly Step[] = [
  { kind: 'open', index: 0 },
  { kind: 'open', index: 1 },
  { kind: 'bridge' },
  ...CURRENT.quiz.map((_, index): Step => ({ kind: 'quiz', index })),
  { kind: 'open', index: CLOSING },
]

function supportsDirectionalViewTransition(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    Boolean(globalThis.CSS?.supports?.('selector(:active-view-transition-type(forward))'))
  )
}

interface Answers {
  open: [string, string, string]
  quiz: (number | null)[]
}

const EMPTY: Answers = { open: ['', '', ''], quiz: CURRENT.quiz.map(() => null) }

/** Lời của Seahorses trong cuộc trò chuyện. */
function Bubble({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-2 rounded-2xl rounded-bl-md bg-muted p-3.5 shadow-[0_2px_0_0_var(--border)] sm:p-4">
      {children}
    </div>
  )
}

/**
 * SCR-EMP-03 "Trò chuyện": bài tự đánh giá theo bộ câu hỏi 2 (D53), gồm 2 câu mở, 12 câu trắc nghiệm và một câu
 * chia sẻ bổ sung, gửi cho Tâm lý viên phụ trách (FR-EMP-05). Gửi xong vẫn trò chuyện thêm lần nữa được.
 */
export function AssessmentPage() {
  const { data: me } = useQuery(meQuery)
  const reducedMotion = useMotionReduced()
  const [position, setPosition] = useState(0)
  const [direction, setDirection] = useState<Direction>('forward')
  const [hasNavigated, setHasNavigated] = useState(false)
  const [answers, setAnswers] = useState<Answers>(EMPTY)
  const [sos, setSos] = useState<{ block: SosBlock | undefined } | null>(null)
  const [quizError, setQuizError] = useState<string | null>(null)
  const [created, setCreated] = useState<Created | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [checking, setChecking] = useState(false)
  const { check, notice } = useOpenAnswerCheck((block) => setSos({ block }))
  const idempotency = useKeyFor()
  const questionRef = useRef<HTMLElement>(null)
  const questionId = useId()
  const step = STEPS[position] ?? STEPS[0]!

  const submit = useMutation({
    mutationFn: async (body: Body) =>
      unwrap(
        await api.POST('/assessments', {
          params: { header: { 'Idempotency-Key': idempotency.keyFor(body) } },
          body,
        }),
      ).data,
    onSuccess: (data) => {
      idempotency.reset()
      setConfirmOpen(false)
      setCreated(data)
    },
  })

  // Câu trả lời chỉ nằm trong bộ nhớ (không ghi vào trình duyệt): rời trang khi chưa gửi thì hỏi lại.
  const started = position > 0 || answers.open.some((text) => text.trim() !== '')
  const dirty = started && created === null
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname && !nextLocation.pathname.startsWith('/login'),
  )
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // Sang câu mới, gửi xong, hoặc quay lại từ khối SOS: đưa focus tới câu hỏi để trình đọc màn hình đọc ngay.
  // Lần đầu mở trang thì không giành focus. Khối SOS tự nhận focus.
  const stepKey = step.kind === 'bridge' ? step.kind : `${step.kind}-${step.index}`
  const focusKey = sos ? 'sos' : created ? 'done' : stepKey
  const focused = useRef(focusKey)
  useEffect(() => {
    if (focused.current === focusKey) return
    focused.current = focusKey
    if (focusKey !== 'sos') questionRef.current?.focus({ preventScroll: true })
  }, [focusKey])

  const useViewTransition = !reducedMotion && supportsDirectionalViewTransition()
  const animateCss = hasNavigated && !reducedMotion && !useViewTransition

  function move(delta: 1 | -1) {
    const next = position + delta
    const dir: Direction = delta > 0 ? 'forward' : 'backward'
    const apply = () => {
      setQuizError(null)
      setHasNavigated(true)
      setDirection(dir)
      setPosition(next)
    }
    if (!motionReduced() && supportsDirectionalViewTransition()) {
      document.startViewTransition({ update: () => flushSync(apply), types: [dir] })
    } else {
      apply()
    }
  }

  function setOpenAnswer(index: OpenIndex, value: string) {
    setAnswers((previous) => {
      const open: Answers['open'] = [...previous.open]
      open[index] = value
      return { ...previous, open }
    })
  }

  async function continueOpen(index: OpenIndex) {
    // Khóa nút trong lúc kiểm, để không bấm chen vào khi chưa biết câu này có cần hiện hỗ trợ ngay không.
    setChecking(true)
    const triggered = await check((index + 1) as Position, answers.open[index])
    setChecking(false)
    // Dính Nhóm 1: dừng ở câu này; bấm lần nữa thì đi tiếp (câu đã kiểm, không gọi lại).
    if (triggered) return
    if (index === CLOSING) {
      submit.reset()
      setConfirmOpen(true)
    } else {
      move(1)
    }
  }

  function continueQuiz(index: number) {
    if (answers.quiz[index] === null) {
      setQuizError('Hãy chọn một phương án gần nhất với trải nghiệm của bạn.')
      return
    }
    move(1)
  }

  function send() {
    submit.mutate({
      questionSet: CURRENT_SET,
      openAnswers: answers.open.map((text) => text.trim() || null),
      quizChoices: answers.quiz as number[],
    })
  }

  function startOver() {
    setAnswers(EMPTY)
    setCreated(null)
    submit.reset()
    setHasNavigated(false)
    setDirection('forward')
    setPosition(0)
  }

  const back =
    position > 0 ? (
      <Button type="button" variant="ghost" disabled={checking} onClick={() => move(-1)}>
        <ArrowLeft aria-hidden />
        Quay lại
      </Button>
    ) : null

  function openStep(index: OpenIndex) {
    const labelId = `${questionId}-question`
    const hintId = `${questionId}-hint`
    const closing = index === CLOSING
    return (
      <>
        {index === 0 ? (
          <>
            <Bubble>
              <p>
                Chào bạn! Mình sẽ cùng bạn nhìn lại trải nghiệm công việc trong thời gian gần đây qua một vài câu hỏi.
                Không có câu trả lời đúng hay sai, bạn cứ chia sẻ theo những gì mình thực sự cảm nhận nhé.
              </p>
            </Bubble>
            <p className="text-sm text-muted-foreground">
              Khi bạn gửi, Tâm lý viên phụ trách sẽ đọc câu trả lời. Nếu điều bạn viết cho thấy bạn có thể đang gặp nguy
              hiểm, Seahorses sẽ hiện ngay cách tìm người hỗ trợ và có thể báo cho Tâm lý viên, kể cả khi bạn chưa gửi.
            </p>
            {me && !me.primaryPsychologist ? (
              <p className="rounded-lg border p-3 text-sm">
                Bạn chưa có Tâm lý viên phụ trách nên chưa gửi được câu trả lời. Hãy liên hệ bộ phận nhân sự để được
                phân công.
              </p>
            ) : null}
          </>
        ) : null}
        {closing ? (
          <Bubble>
            <p>Cảm ơn bạn đã hoàn thành phần câu hỏi.</p>
          </Bubble>
        ) : null}
        <form
          className="flex flex-1 flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void continueOpen(index)
          }}
        >
          <div className="grid gap-1.5">
            <p
              id={labelId}
              ref={(element) => {
                questionRef.current = element
              }}
              tabIndex={-1}
              className="text-base font-bold outline-none sm:text-lg"
            >
              {CURRENT.open[index]}
            </p>
            <Textarea
              aria-labelledby={labelId}
              aria-describedby={hintId}
              value={answers.open[index]}
              maxLength={MAX_OPEN_ANSWER_LENGTH}
              className="min-h-28 bg-card"
              onChange={(event) => setOpenAnswer(index, event.target.value)}
              onBlur={(event) => void check((index + 1) as Position, event.target.value)}
            />
            <p id={hintId} className="text-sm text-muted-foreground">
              {closing
                ? 'Phần chia sẻ này không bắt buộc. Bạn có thể để trống nếu chưa muốn bổ sung.'
                : 'Bạn có thể chia sẻ theo cách riêng của mình hoặc để trống nếu chưa muốn trả lời.'}
            </p>
          </div>
          {notice ? <p role="status">{notice}</p> : null}
          <div className="mt-auto flex flex-wrap items-center gap-2 border-t pt-3">
            {back}
            <Button type="submit" disabled={checking} className="ml-auto">
              {checking ? 'Đợi mình một chút…' : closing ? 'Hoàn tất' : 'Tiếp theo'}
            </Button>
          </div>
        </form>
      </>
    )
  }

  function bridgeStep() {
    return (
      <>
        <Bubble>
          <p
            ref={(element) => {
              questionRef.current = element
            }}
            tabIndex={-1}
            className="outline-none"
          >
            Cảm ơn bạn đã chia sẻ.
          </p>
          <p>
            Tiếp theo là một số câu hỏi về trải nghiệm công việc trong hai tuần gần đây. Bạn hãy chọn phương án phù hợp
            nhất với những gì mình đã trải qua nhé.
          </p>
          <p>Nếu chưa đủ thông tin hoặc chưa muốn trả lời, bạn có thể chọn phương án tương ứng.</p>
        </Bubble>
        <div className="mt-auto flex flex-wrap items-center gap-2 border-t pt-3">
          {back}
          <Button className="ml-auto" onClick={() => move(1)}>
            Tiếp theo
          </Button>
        </div>
      </>
    )
  }

  function quizStep(index: number) {
    const question = CURRENT.quiz[index]
    const value = answers.quiz[index]
    const total = CURRENT.quiz.length
    return (
      <>
        <div className="flex items-center gap-3 text-sm font-semibold">
          <span className="shrink-0">
            Câu {index + 1}/{total}
          </span>
          <progress
            max={total}
            value={index + 1}
            aria-label="Tiến trình câu hỏi"
            className="h-2 min-w-0 flex-1 appearance-none overflow-hidden rounded-full border-0 bg-secondary [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-secondary [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary"
          />
        </div>
        <form
          className="flex flex-1 flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            continueQuiz(index)
          }}
        >
          <div
            id={`${questionId}-question`}
            ref={(element) => {
              questionRef.current = element
            }}
            tabIndex={-1}
            className="grid gap-1 outline-none"
          >
            <span className="text-sm text-muted-foreground">{question?.topic}</span>
            <span className="text-lg leading-snug font-bold">{question?.statement}</span>
          </div>
          <RadioGroup
            aria-labelledby={`${questionId}-question`}
            aria-describedby={quizError ? `${questionId}-quiz-error` : undefined}
            value={value === null || value === undefined ? '' : String(value)}
            onValueChange={(next) => {
              setQuizError(null)
              setAnswers((previous) => {
                const quiz = [...previous.quiz]
                quiz[index] = Number(next)
                return { ...previous, quiz }
              })
            }}
            className="grid gap-1.5"
          >
            {CURRENT.choices.map((label, choice) => {
              const id = `${questionId}-choice-${choice}`
              return (
                <Label
                  key={label}
                  htmlFor={id}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border bg-card px-3 py-1.5 leading-snug font-normal transition-colors sm:min-h-10',
                    'hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-secondary',
                  )}
                >
                  <RadioGroupItem
                    id={id}
                    value={String(choice)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        continueQuiz(index)
                      }
                    }}
                  />
                  <span>{label}</span>
                </Label>
              )
            })}
          </RadioGroup>
          {quizError ? (
            <p id={`${questionId}-quiz-error`} role="alert" className="text-sm text-destructive">
              {quizError}
            </p>
          ) : null}
          <div className="mt-auto flex flex-wrap items-center gap-2 border-t pt-3">
            {back}
            <Button type="submit" className="ml-auto">
              Tiếp theo
            </Button>
          </div>
        </form>
      </>
    )
  }

  let content: ReactNode
  if (sos) {
    content = (
      <div className="grid w-full max-w-3xl gap-4">
        <div className="paper grid gap-2 p-5">
          <h2 className="text-xl font-bold">Mình tạm dừng câu hỏi ở đây</h2>
          <p>Nếu cần, bạn có thể tìm người hỗ trợ trực tiếp trước khi tiếp tục.</p>
        </div>
        <SosPanel block={sos.block} focusOnMount>
          <Button variant="outline" className="w-fit" onClick={() => setSos(null)}>
            Tiếp tục khi bạn thấy an toàn
          </Button>
        </SosPanel>
      </div>
    )
  } else if (created) {
    content = (
      <div className="paper grid w-full max-w-3xl gap-3 p-5">
        <img src={shellArt} alt="" aria-hidden width={800} height={410} className="mx-auto w-full max-w-sm" />
        <h2
          ref={(element) => {
            questionRef.current = element
          }}
          tabIndex={-1}
          className="text-xl font-bold outline-none"
        >
          Bạn đã hoàn thành phần tìm hiểu trải nghiệm công việc!
        </h2>
        <p>Cảm ơn bạn đã dành thời gian nhìn lại và chia sẻ về trải nghiệm công việc của mình.</p>
        <p>
          Các câu trả lời đã được gửi đến Tâm lý viên phụ trách để chuẩn bị cho buổi trao đổi với bạn. Bạn có thể theo
          dõi lịch hẹn và những thông tin cập nhật ở mục Tiến trình.
        </p>
        {created.sosTriggered ? <SosPanel /> : null}
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/employee/progress">Xem lịch hẹn và tiến trình</Link>
          </Button>
          <Button variant="outline" onClick={startOver}>
            Trò chuyện tiếp lần nữa
          </Button>
        </div>
      </div>
    )
  } else {
    content = (
      <section
        aria-label="Trò chuyện"
        className="paper flex min-h-[26.5rem] w-full max-w-3xl flex-col overflow-hidden sm:min-h-[28.5rem]"
      >
        <div className="border-b bg-sky px-4 py-2.5 text-sky-foreground">
          <p className="text-sm font-semibold">Trò chuyện</p>
          <p className="font-display text-lg leading-tight font-bold sm:text-xl">Tìm hiểu trải nghiệm công việc</p>
        </div>
        <div
          key={stepKey}
          data-direction={direction}
          style={useViewTransition ? ({ viewTransitionName: 'assessment-step' } as CSSProperties) : undefined}
          className={cn(
            'flex flex-1 flex-col gap-3 p-3.5 sm:p-4',
            animateCss && (direction === 'forward' ? 'assessment-step-forward' : 'assessment-step-backward'),
          )}
        >
          {step.kind === 'open' ? openStep(step.index) : step.kind === 'bridge' ? bridgeStep() : quizStep(step.index)}
        </div>
      </section>
    )
  }

  return (
    <Scene
      image={{ sm: conversationSm, lg: conversationLg }}
      className="grid min-h-[calc(100dvh-var(--portal-chrome)-4rem)] place-items-center p-2 sm:p-4 md:min-h-[calc(100dvh-var(--portal-chrome))]"
    >
      <PageTitle title="Trò chuyện" className="sr-only">
        Trò chuyện: Tìm hiểu trải nghiệm công việc
      </PageTitle>
      {content}

      <Dialog open={confirmOpen} onOpenChange={(open) => !submit.isPending && setConfirmOpen(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xác nhận gửi câu trả lời</DialogTitle>
            <DialogDescription>
              {me?.primaryPsychologist
                ? `Tâm lý viên phụ trách ${me.primaryPsychologist.fullName} sẽ đọc toàn bộ câu trả lời để chuẩn bị cho buổi trao đổi với bạn.`
                : 'Tâm lý viên phụ trách sẽ đọc toàn bộ câu trả lời để chuẩn bị cho buổi trao đổi với bạn.'}
            </DialogDescription>
          </DialogHeader>
          {submit.isError ? <FormError>{errorMessage(submit.error)}</FormError> : null}
          <DialogFooter>
            <Button variant="outline" disabled={submit.isPending} onClick={() => setConfirmOpen(false)}>
              Quay lại
            </Button>
            <Button disabled={submit.isPending} onClick={send}>
              {submit.isPending ? 'Đang gửi…' : 'Gửi câu trả lời'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={blocker.state === 'blocked'} onOpenChange={(open) => !open && blocker.reset?.()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bạn muốn dừng ở đây?</DialogTitle>
            <DialogDescription>
              Những điều bạn vừa chia sẻ chưa được gửi và sẽ mất khi rời trang, vì Seahorses không lưu lại phần làm dở.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => blocker.reset?.()}>
              Ở lại tiếp tục
            </Button>
            <Button variant="destructive" onClick={() => blocker.proceed?.()}>
              Rời trang
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Scene>
  )
}
