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
import { api, newIdempotencyKey } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import type { components } from '@/lib/api/schema'
import { motionReduced, useMotionReduced } from '@/lib/motion'

import {
  CHOICES,
  MAX_OPEN_ANSWER_LENGTH,
  NOT_READY_CHOICE,
  OPEN_INTROS,
  OPEN_QUESTIONS,
  QUIZ_QUESTIONS,
} from './questions'
import { useOpenAnswerCheck, type Position } from './useOpenAnswerCheck'

type Created = components['schemas']['AssessmentCreatedResponse']['data']

type Step = { kind: 'intro' } | { kind: 'open'; index: 0 | 1 } | { kind: 'quiz'; index: number } | { kind: 'review' }
type Direction = 'forward' | 'backward'

const LAST_QUIZ = QUIZ_QUESTIONS.length - 1

function stepOrder(step: Step): number {
  if (step.kind === 'intro') return 0
  if (step.kind === 'open') return 1 + step.index
  if (step.kind === 'quiz') return 1 + OPEN_QUESTIONS.length + step.index
  return 1 + OPEN_QUESTIONS.length + QUIZ_QUESTIONS.length
}

function supportsDirectionalViewTransition(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    Boolean(globalThis.CSS?.supports?.('selector(:active-view-transition-type(forward))'))
  )
}

interface Answers {
  /** Chữ trong ô nhập của 2 câu mở. */
  drafts: [string, string]
  /** Câu mở đã chốt: chữ, hoặc `null` nếu bỏ qua. `undefined`: chưa tới. */
  open: [string | null | undefined, string | null | undefined]
  quiz: (number | null)[]
}

const EMPTY: Answers = { drafts: ['', ''], open: [undefined, undefined], quiz: QUIZ_QUESTIONS.map(() => null) }

/** Khung thống nhất cho các bước: đầu khung gộp tiêu đề + nhãn tiến độ, thân trượt theo hướng tiến/lùi. */
function AssessmentShell({
  badge,
  stepKey,
  direction,
  useViewTransition,
  animateCss,
  children,
}: {
  badge: string
  stepKey: string
  direction: Direction
  useViewTransition: boolean
  animateCss: boolean
  children: ReactNode
}) {
  return (
    <section
      aria-label="Bài tự đánh giá"
      className="paper flex min-h-[26.5rem] w-full max-w-3xl flex-col overflow-hidden sm:min-h-[28.5rem]"
    >
      <div className="flex items-center justify-between gap-4 border-b bg-sky px-4 py-2.5 text-sky-foreground">
        <span className="font-display text-lg font-bold">Bài tự đánh giá</span>
        <span className="rounded-full bg-card px-3 py-0.5 text-sm font-medium">{badge}</span>
      </div>
      <div
        key={stepKey}
        data-direction={direction}
        style={useViewTransition ? ({ viewTransitionName: 'assessment-step' } as CSSProperties) : undefined}
        className={cn(
          'flex flex-1 flex-col gap-2.5 p-3.5 sm:p-4',
          animateCss && (direction === 'forward' ? 'assessment-step-forward' : 'assessment-step-backward'),
        )}
      >
        {children}
      </div>
    </section>
  )
}

/** SCR-EMP-03: 2 câu mở + 12 câu trắc nghiệm, nộp cho Tâm lý viên phụ trách (FR-EMP-05). */
export function AssessmentPage() {
  const { data: me } = useQuery(meQuery)
  const reducedMotion = useMotionReduced()
  const [step, setStep] = useState<Step>({ kind: 'intro' })
  const [direction, setDirection] = useState<Direction>('forward')
  const [hasNavigated, setHasNavigated] = useState(false)
  const [answers, setAnswers] = useState<Answers>(EMPTY)
  const [sos, setSos] = useState<{ block: SosBlock | undefined } | null>(null)
  const [openError, setOpenError] = useState<string | null>(null)
  const [quizError, setQuizError] = useState<string | null>(null)
  const [submitKey, setSubmitKey] = useState<string | null>(null)
  const [created, setCreated] = useState<Created | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [checking, setChecking] = useState(false)
  const { check, notice } = useOpenAnswerCheck((block) => setSos({ block }))
  const questionRef = useRef<HTMLElement>(null)
  const questionId = useId()

  const submit = useMutation({
    mutationFn: async (key: string) =>
      unwrap(
        await api.POST('/assessments', {
          params: { header: { 'Idempotency-Key': key } },
          body: { openAnswers: answers.open.map((answer) => answer ?? null), quizChoices: answers.quiz as number[] },
        }),
      ).data,
    onSuccess: (data) => {
      setCreated(data)
      setDialogOpen(true)
    },
  })

  // Câu trả lời chỉ nằm trong bộ nhớ (không ghi vào trình duyệt): rời trang khi chưa nộp thì hỏi lại.
  const dirty = step.kind !== 'intro' && created === null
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

  // Sang câu mới, hoặc quay lại từ khối SOS: đưa focus tới câu hỏi để trình đọc màn hình đọc ngay.
  const stepKey = step.kind === 'open' || step.kind === 'quiz' ? `${step.kind}-${step.index}` : step.kind
  const focusKey = sos ? 'sos' : stepKey
  useEffect(() => {
    if (focusKey !== 'intro' && focusKey !== 'sos') questionRef.current?.focus({ preventScroll: true })
  }, [focusKey])

  const useViewTransition = !reducedMotion && supportsDirectionalViewTransition()
  const animateCss = hasNavigated && !reducedMotion && !useViewTransition

  function goToStep(next: Step) {
    const dir: Direction = stepOrder(next) >= stepOrder(step) ? 'forward' : 'backward'
    const reduced = motionReduced()
    if (!reduced && supportsDirectionalViewTransition()) {
      document.startViewTransition({
        update: () => {
          flushSync(() => {
            setHasNavigated(true)
            setDirection(dir)
            setStep(next)
          })
        },
        types: [dir],
      })
      return
    }
    setHasNavigated(true)
    setDirection(dir)
    setStep(next)
  }

  function setDraft(index: 0 | 1, value: string) {
    setAnswers((previous) => {
      const drafts: [string, string] = [...previous.drafts]
      drafts[index] = value
      return { ...previous, drafts }
    })
  }

  function settleOpen(index: 0 | 1, value: string | null) {
    setAnswers((previous) => {
      const open: Answers['open'] = [...previous.open]
      open[index] = value
      return { ...previous, open }
    })
    setOpenError(null)
    goToStep(index === 0 ? { kind: 'open', index: 1 } : { kind: 'quiz', index: 0 })
  }

  async function continueOpen(index: 0 | 1) {
    const text = answers.drafts[index].trim()
    if (!text) {
      setOpenError('Hãy viết vài dòng, hoặc chọn "Bỏ qua câu này".')
      return
    }
    // Khóa nút trong lúc kiểm, để không bấm "Bỏ qua" chen vào rồi bị câu trả lời này ghi đè.
    setChecking(true)
    const triggered = await check((index + 1) as Position, text)
    setChecking(false)
    // Dính Nhóm 1: dừng ở câu này; bấm "Tiếp tục" lần nữa thì đi tiếp (câu đã kiểm, không gọi lại).
    if (!triggered) settleOpen(index, text)
  }

  function continueQuiz(index: number) {
    if (answers.quiz[index] === null || answers.quiz[index] === undefined) {
      setQuizError('Hãy chọn một phương án gần nhất với trải nghiệm của bạn.')
      return
    }
    setQuizError(null)
    if (index < LAST_QUIZ) {
      goToStep({ kind: 'quiz', index: index + 1 })
    } else {
      // Khóa mới mỗi lần vào bước nộp: sửa câu trả lời rồi nộp với khóa cũ sẽ bị từ chối (409).
      setSubmitKey(newIdempotencyKey())
      submit.reset()
      goToStep({ kind: 'review' })
    }
  }

  function startOver() {
    setAnswers(EMPTY)
    setCreated(null)
    setSubmitKey(null)
    setDialogOpen(false)
    submit.reset()
    setHasNavigated(false)
    setDirection('forward')
    setStep({ kind: 'intro' })
  }

  const shellProps = { stepKey, direction, useViewTransition, animateCss }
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
  } else if (created && !dialogOpen) {
    content = (
      <div className="paper grid w-full max-w-3xl gap-3 p-5">
        <img src={shellArt} alt="" aria-hidden width={800} height={410} className="mx-auto w-full max-w-sm" />
        <h2 className="text-xl font-bold">Bạn đã nộp bài tự đánh giá</h2>
        <p>
          Tâm lý viên có thể xem bài của bạn trong hồ sơ. Khi lịch trao đổi được ghi nhận, bạn sẽ thấy lịch ở mục Lịch
          hẹn và tiến trình.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link to="/employee/progress">Xem lịch hẹn và tiến trình</Link>
          </Button>
          <Button variant="outline" onClick={startOver}>
            Làm một bài mới
          </Button>
        </div>
      </div>
    )
  } else if (step.kind === 'intro') {
    content = (
      <AssessmentShell badge="Chuẩn bị" {...shellProps}>
        <h2 className="text-xl font-bold">Trước khi bắt đầu</h2>
        <ul className="grid list-disc gap-2 pl-5">
          <li>Bài có 2 câu trả lời tự do và 12 câu trắc nghiệm về trải nghiệm làm việc trong hai tuần qua.</li>
          <li>Khi bạn nộp bài, toàn bộ câu trả lời được chuyển thẳng vào hồ sơ của Tâm lý viên phụ trách.</li>
          <li>Bạn có thể bỏ qua câu trả lời tự do, hoặc chọn "Chưa sẵn sàng trả lời" ở câu trắc nghiệm.</li>
          <li>Câu trả lời chưa nộp chỉ nằm trên trang này. Rời trang hay tải lại trang thì sẽ mất.</li>
        </ul>
        <p className="rounded-lg border-2 border-sos p-3 text-sm sm:text-base">
          <strong>Lưu ý an toàn:</strong> nếu câu trả lời tự do có dấu hiệu nguy hiểm, hệ thống sẽ hiện hỗ trợ khẩn cấp
          và có thể chuyển nội dung đó cho Tâm lý viên phụ trách ngay, kể cả khi bạn chưa nộp bài.
        </p>
        {me && !me.primaryPsychologist ? (
          <p>Bạn chưa có Tâm lý viên phụ trách nên chưa nộp được bài. Hãy liên hệ bộ phận nhân sự để được phân công.</p>
        ) : null}
        <div className="mt-auto pt-2">
          <Button className="w-fit" onClick={() => goToStep({ kind: 'open', index: 0 })}>
            Bắt đầu tự đánh giá
          </Button>
        </div>
      </AssessmentShell>
    )
  } else if (step.kind === 'open') {
    const { index } = step
    const inputId = `${questionId}-open-${index}`
    const errorId = `${inputId}-error`
    content = (
      <AssessmentShell badge={`Câu mở ${index + 1} / ${OPEN_QUESTIONS.length}`} {...shellProps}>
        <div className="grid gap-1.5 rounded-2xl bg-muted p-3.5 sm:p-4">
          <p className="text-sm text-muted-foreground">{OPEN_INTROS[index]}</p>
          <p
            id={`${questionId}-question`}
            ref={(element) => {
              questionRef.current = element
            }}
            tabIndex={-1}
            className="text-base font-bold outline-none sm:text-lg"
          >
            {OPEN_QUESTIONS[index]}
          </p>
        </div>
        <form
          className="flex flex-1 flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void continueOpen(index)
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor={inputId}>Bạn muốn kể điều gì?</Label>
            <Textarea
              id={inputId}
              value={answers.drafts[index]}
              maxLength={MAX_OPEN_ANSWER_LENGTH}
              aria-invalid={openError ? true : undefined}
              aria-describedby={openError ? errorId : undefined}
              className="min-h-28 bg-card sm:min-h-32"
              onChange={(event) => setDraft(index, event.target.value)}
              onBlur={(event) => void check((index + 1) as Position, event.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              {answers.drafts[index].length}/{MAX_OPEN_ANSWER_LENGTH} ký tự
            </p>
            {openError ? (
              <p id={errorId} className="text-sm text-destructive">
                {openError}
              </p>
            ) : null}
          </div>
          {notice ? <p role="status">{notice}</p> : null}
          <div className="mt-auto flex flex-wrap gap-2 pt-1">
            {index === 1 ? (
              <Button
                type="button"
                variant="ghost"
                disabled={checking}
                onClick={() => goToStep({ kind: 'open', index: 0 })}
              >
                <ArrowLeft aria-hidden />
                Quay lại
              </Button>
            ) : null}
            <Button type="submit" disabled={checking}>
              {checking ? 'Đang kiểm tra…' : 'Tiếp tục'}
            </Button>
            <Button type="button" variant="outline" disabled={checking} onClick={() => settleOpen(index, null)}>
              Bỏ qua câu này
            </Button>
          </div>
        </form>
      </AssessmentShell>
    )
  } else if (step.kind === 'quiz') {
    const { index } = step
    const question = QUIZ_QUESTIONS[index]
    const value = answers.quiz[index]
    content = (
      <AssessmentShell badge={`Câu ${index + 1} / ${QUIZ_QUESTIONS.length}`} {...shellProps}>
        {index === 0 ? (
          <p className="text-sm text-muted-foreground">
            Với mỗi nhận định dưới đây, hãy chọn một phương án gần nhất với trải nghiệm của bạn trong hai tuần qua.
          </p>
        ) : null}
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
            className="grid gap-1.5 outline-none"
          >
            <span className="inline-block w-fit rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
              {question?.topic}
            </span>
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
            {CHOICES.map((label, choice) => {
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
          <div className="mt-auto flex flex-wrap gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setQuizError(null)
                goToStep(index === 0 ? { kind: 'open', index: 1 } : { kind: 'quiz', index: index - 1 })
              }}
            >
              <ArrowLeft aria-hidden />
              Quay lại
            </Button>
            <Button type="submit">{index === LAST_QUIZ ? 'Hoàn tất câu cuối' : 'Sang câu tiếp theo'}</Button>
          </div>
        </form>
      </AssessmentShell>
    )
  } else {
    const answeredOpen = answers.open.filter((answer) => typeof answer === 'string').length
    const notReady = answers.quiz.filter((choice) => choice === NOT_READY_CHOICE).length
    content = (
      <AssessmentShell badge="Hoàn tất" {...shellProps}>
        <h2
          ref={(element) => {
            questionRef.current = element
          }}
          tabIndex={-1}
          className="text-xl font-bold outline-none"
        >
          Bạn đã đi hết các câu hỏi
        </h2>
        <p>Khi bạn chọn "Nộp bài", Tâm lý viên phụ trách sẽ nhận toàn bộ câu trả lời.</p>
        <ul className="grid list-disc gap-1 pl-5">
          <li>
            Câu trả lời tự do: đã trả lời {answeredOpen}/{OPEN_QUESTIONS.length}
            {answeredOpen < OPEN_QUESTIONS.length ? ', còn lại đã bỏ qua' : ''}.
          </li>
          <li>
            Câu trắc nghiệm: đã chọn {QUIZ_QUESTIONS.length}/{QUIZ_QUESTIONS.length}
            {notReady > 0 ? `, trong đó ${notReady} câu "Chưa sẵn sàng trả lời"` : ''}.
          </li>
        </ul>
        {submit.isError ? <FormError>{errorMessage(submit.error)}</FormError> : null}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <Button variant="ghost" onClick={() => goToStep({ kind: 'quiz', index: LAST_QUIZ })}>
            <ArrowLeft aria-hidden />
            Quay lại
          </Button>
          <Button disabled={submit.isPending || !submitKey} onClick={() => submitKey && submit.mutate(submitKey)}>
            {submit.isPending ? 'Đang nộp…' : 'Nộp bài'}
          </Button>
        </div>
      </AssessmentShell>
    )
  }

  return (
    <Scene
      image={{ sm: conversationSm, lg: conversationLg }}
      className="grid min-h-[calc(100dvh-var(--portal-chrome)-4rem)] place-items-center p-2 sm:p-4 md:min-h-[calc(100dvh-var(--portal-chrome))]"
    >
      <PageTitle className="sr-only">Bài tự đánh giá</PageTitle>
      {content}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Đã nộp bài tự đánh giá</DialogTitle>
            <DialogDescription>
              Cảm ơn bạn đã dành thời gian trả lời. Bài đã được chuyển vào hồ sơ của Tâm lý viên phụ trách để chuẩn bị
              buổi trao đổi. Bạn có thể xem lịch hẹn ở mục Lịch hẹn và tiến trình.
            </DialogDescription>
          </DialogHeader>
          {created?.sosTriggered ? <SosPanel /> : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Đóng
            </Button>
            <Button asChild>
              <Link to="/employee/progress">Xem tiến trình</Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={blocker.state === 'blocked'} onOpenChange={(open) => !open && blocker.reset?.()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rời bài tự đánh giá?</DialogTitle>
            <DialogDescription>Câu trả lời chưa nộp sẽ mất, vì Seahorses không lưu bài làm dở.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => blocker.reset?.()}>
              Ở lại làm tiếp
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
