import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { FormError } from '@/components/FormAlert'
import { NotFound } from '@/components/RouteStatus'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import { useKeyFor } from '@/lib/forms'

import { EXERCISES, type Exercise } from './activities'
import { BreathStudio } from './BreathStudio'
import type { CertificatesState } from './CertificatesPage'
import { MovementStudio } from './MovementStudio'
import { certificateKeys } from './queries'
import './relax.css'
import { WaterStudio } from './WaterStudio'

function Session({ exercise }: { exercise: Exercise }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const keys = useKeyFor()
  const triggeredRef = useRef(false)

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

  const handleComplete = useCallback(() => {
    if (triggeredRef.current || complete.isPending) return
    triggeredRef.current = true
    complete.mutate()
  }, [complete])

  return (
    <div className="grid gap-4">
      {exercise.activity === 'WATER' ? (
        <WaterStudio exercise={exercise} onComplete={handleComplete} />
      ) : exercise.activity === 'BREATH' ? (
        <BreathStudio exercise={exercise} onComplete={handleComplete} />
      ) : (
        <MovementStudio exercise={exercise} onComplete={handleComplete} />
      )}

      {complete.isPending ? (
        <p role="status" className="text-center text-sm text-muted-foreground">
          Đang lưu chứng chỉ của bạn…
        </p>
      ) : null}

      {complete.error ? (
        <div className="paper grid justify-items-center gap-3 p-4 text-center">
          <FormError>{errorMessage(complete.error)}</FormError>
          <Button onClick={() => complete.mutate()} disabled={complete.isPending}>
            Thử lại
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export function ExercisePage() {
  const { activity } = useParams()
  const exercise = EXERCISES.find((item) => item.slug === activity)
  if (!exercise) return <NotFound />
  return (
    <div className="grid gap-4">
      <Session key={exercise.slug} exercise={exercise} />
      <Button asChild variant="link" className="w-fit">
        <Link to="/employee/relax">← Quay lại Thư giãn</Link>
      </Button>
    </div>
  )
}
