import type { CSSProperties } from 'react'
import { Link } from 'react-router'

import breathLg from '@/assets/seahorses/scene-breath-1350.webp'
import breathSm from '@/assets/seahorses/scene-breath-768.webp'
import { PageTitle } from '@/components/PageTitle'
import { Scene } from '@/components/Scene'
import { Button } from '@/components/ui/button'

import type { Exercise } from './activities'
import { useElapsedSeconds } from './useElapsedSeconds'

const PHASES = ['Hít vào', 'Giữ hơi', 'Thở ra', 'Thả lỏng'] as const
const PHASE_SECONDS = 4
const ROUNDS = 3
const CYCLE_SECONDS = PHASES.length * PHASE_SECONDS
const DURATION_SECONDS = CYCLE_SECONDS * ROUNDS

/** Hoạt động Hít thở 48 giây (3 vòng × 4 nhịp × 4 giây) trên khung ảnh Seahorses. */
export function BreathStudio({ exercise, onComplete }: { exercise: Exercise; onComplete: () => void }) {
  const { elapsed, finished } = useElapsedSeconds(DURATION_SECONDS, onComplete)
  const clamped = Math.min(DURATION_SECONDS - 1, elapsed)
  const phase = PHASES[Math.floor(clamped / PHASE_SECONDS) % PHASES.length] ?? PHASES[0]
  const phaseSecond = (clamped % PHASE_SECONDS) + 1
  const remaining = Math.max(0, DURATION_SECONDS - elapsed)

  const circleStyle = {
    '--breath-cycle': `${CYCLE_SECONDS}s`,
    '--breath-repeats': ROUNDS,
  } as CSSProperties

  return (
    <Scene image={{ sm: breathSm, lg: breathLg }} className="breath-studio border border-border shadow-paper">
      <div className="breath-studio-head grid justify-items-center gap-1.5">
        <PageTitle className="text-[#175854] dark:text-heading">{exercise.title}</PageTitle>
        <p className="max-w-lg text-sm text-[#235052] sm:text-base dark:text-foreground">{exercise.guide}</p>
      </div>

      <div className={`breath-circle ${finished ? '' : 'is-running'}`} style={circleStyle}>
        <div className="breath-circle-inner grid justify-items-center gap-1">
          <p role="status" className="breath-status-pill font-display text-2xl font-bold sm:text-3xl">
            {finished ? 'Hoàn thành' : phase}
          </p>
          <p className="text-[clamp(0.76rem,0.55rem+1cqw,1rem)] font-bold whitespace-nowrap text-[#023b55] tabular-nums dark:text-heading">
            {finished ? `${DURATION_SECONDS} giây • Còn 0 giây` : `${phaseSecond} giây • Còn ${remaining} giây`}
          </p>
        </div>
      </div>

      <div className="breath-studio-actions">
        <Button asChild variant="outline">
          <Link to="/employee/relax">Để lúc khác</Link>
        </Button>
      </div>
    </Scene>
  )
}
