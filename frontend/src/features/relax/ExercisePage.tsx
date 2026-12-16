import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { FormError } from '@/components/FormAlert'
import { TextareaField } from '@/components/FormField'
import breathLg from '@/assets/seahorses/scene-breath-1350.webp'
import breathSm from '@/assets/seahorses/scene-breath-768.webp'
import { PageTitle } from '@/components/PageTitle'
import { NotFound } from '@/components/RouteStatus'
import { Scene } from '@/components/Scene'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import { useKeyFor } from '@/lib/forms'
import { formatCountdown, useCountdown } from '@/lib/useCountdown'

import { EXERCISES, type Exercise } from './activities'
import type { CertificatesState } from './CertificatesPage'
import { certificateKeys } from './queries'

const SECONDS = 60

function Session({ exercise }: { exercise: Exercise }) {
  const timer = useCountdown(SECONDS)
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
    onSuccess: async (created) => {
      keys.reset()
      await queryClient.invalidateQueries({ queryKey: certificateKeys.all })
      // Trang chứng chỉ bắn pháo hoa cá ngựa và mở ngay chứng chỉ vừa nhận.
      const state: CertificatesState = { celebrate: created.data }
      await navigate('/employee/certificates', { state })
    },
  })

  return (
    <div className="paper grid justify-items-center gap-4 p-4 text-center sm:p-6">
      <p>{exercise.guide}</p>

      {exercise.activity === 'BREATH' ? (
        // Vòng thở nằm đúng giữa khung bong bóng của ảnh cảnh Seahorses.
        <Scene image={{ sm: breathSm, lg: breathLg }} className="grid aspect-[3/2] w-full max-w-xl place-items-center">
          <div aria-hidden className="grid aspect-square w-[34%] place-items-center">
            <div
              className={`size-full rounded-full border-4 border-card bg-secondary/85 shadow-paper ${timer.running ? 'animate-breathe motion-reduce:animate-none' : 'scale-75'}`}
            />
          </div>
        </Scene>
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
        {formatCountdown(timer.left)}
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
