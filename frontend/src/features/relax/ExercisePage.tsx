import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { FormError } from '@/components/FormAlert'
import { TextareaField } from '@/components/FormField'
import { PageTitle } from '@/components/PageTitle'
import { NotFound } from '@/components/RouteStatus'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import { useKeyFor } from '@/lib/forms'

import { EXERCISES, type Exercise } from './activities'
import { certificateKeys } from './queries'

const SECONDS = 60

function clock(seconds: number): string {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

/** Đếm ngược theo mốc kết thúc, nên tab chạy nền bị chậm cũng không lệch giờ. */
function useCountdown() {
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [left, setLeft] = useState(SECONDS)

  useEffect(() => {
    if (endsAt === null) return
    const tick = () => setLeft(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)))
    const timer = setInterval(tick, 250)
    return () => clearInterval(timer)
  }, [endsAt])

  return {
    left,
    running: endsAt !== null && left > 0,
    done: left === 0,
    start() {
      setLeft(SECONDS)
      setEndsAt(Date.now() + SECONDS * 1000)
    },
    stop() {
      setEndsAt(null)
      setLeft(SECONDS)
    },
  }
}

function Session({ exercise }: { exercise: Exercise }) {
  const timer = useCountdown()
  const [text, setText] = useState('')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const keys = useKeyFor()

  const complete = useMutation({
    mutationFn: async () => {
      const body = { activityType: exercise.activity }
      return unwrap(
        await api.POST('/relax/certificates', {
          params: { header: { 'Idempotency-Key': keys.keyFor(body) } },
          body,
        }),
      )
    },
    onSuccess: async () => {
      keys.reset()
      await queryClient.invalidateQueries({ queryKey: certificateKeys.all })
      await navigate('/employee/certificates')
    },
  })

  return (
    <div className="grid justify-items-center gap-4 rounded-xl border bg-card p-4 text-center">
      <p>{exercise.guide}</p>

      {exercise.activity === 'BREATH' ? (
        <div aria-hidden className="grid size-48 place-items-center">
          <div
            className={`size-44 rounded-full bg-secondary ${timer.running ? 'animate-breathe motion-reduce:animate-none' : 'scale-75'}`}
          />
        </div>
      ) : null}

      {exercise.activity === 'WRITING' ? (
        <div className="w-full max-w-xl text-left">
          <TextareaField
            label="Trang giấy của bạn"
            hint="Những dòng này chỉ ở trên màn hình."
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={6}
          />
        </div>
      ) : null}

      {/* Không đọc từng giây cho trình đọc màn hình; chỉ báo khi hết giờ. */}
      <p role="timer" aria-label="Thời gian còn lại" className="text-4xl font-bold tabular-nums">
        {clock(timer.left)}
      </p>
      <p role="status" className="min-h-6 text-sm text-muted-foreground">
        {timer.done ? 'Hết một phút. Bạn làm tốt lắm.' : ''}
      </p>

      <div className="flex flex-wrap justify-center gap-2">
        {timer.running ? (
          <Button
            variant="outline"
            onClick={() => {
              timer.stop()
              setText('')
            }}
          >
            Dừng hoạt động
          </Button>
        ) : timer.done ? null : (
          <Button onClick={() => timer.start()}>Bắt đầu 1 phút</Button>
        )}
        <Button disabled={!timer.done || complete.isPending} onClick={() => complete.mutate()}>
          Xác nhận hoàn thành
        </Button>
      </div>
      {complete.error ? <FormError>{errorMessage(complete.error)}</FormError> : null}
    </div>
  )
}

export function ExercisePage() {
  const { activity } = useParams()
  const exercise = EXERCISES.find((item) => item.slug === activity)
  if (!exercise) return <NotFound />
  return (
    <div className="grid gap-4">
      <PageTitle>{exercise.title}</PageTitle>
      {/* Đổi bài là dựng lại từ đầu: đồng hồ và chữ đã viết không mang theo. */}
      <Session key={exercise.slug} exercise={exercise} />
      <Button asChild variant="link" className="w-fit">
        <Link to="/employee/relax">← Quay lại Thư giãn</Link>
      </Button>
    </div>
  )
}
