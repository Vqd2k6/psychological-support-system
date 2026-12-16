import { Link } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Button } from '@/components/ui/button'

import type { Exercise } from './activities'
import { useElapsedSeconds } from './useElapsedSeconds'

const ROUNDS = [
  { label: 'Xoay cổ', instruction: 'Xoay cổ nhẹ nhàng: Từ từ nghiêng đầu sang từng bên.' },
  { label: 'Xoay khớp vai', instruction: 'Thả lỏng bờ vai: Xoay tròn hai vai ra sau thật chậm.' },
  { label: 'Vươn tay', instruction: 'Vươn vai sảng khoái: Đan tay vươn cao và hít thở sâu.' },
] as const
const ROUND_SECONDS = 20
const DURATION_SECONDS = ROUNDS.length * ROUND_SECONDS

/** Hoạt động Vận động nhẹ 60 giây (3 hiệp × 20 giây) kèm minh họa cá ngựa chuyển động theo từng hiệp. */
export function MovementStudio({ exercise, onComplete }: { exercise: Exercise; onComplete: () => void }) {
  const { elapsed, finished } = useElapsedSeconds(DURATION_SECONDS, onComplete)
  const clamped = Math.min(DURATION_SECONDS - 1, elapsed)
  const phaseIndex = Math.floor(clamped / ROUND_SECONDS)
  const currentRound = ROUNDS[phaseIndex] ?? ROUNDS[0]
  const roundSecond = (clamped % ROUND_SECONDS) + 1
  const remaining = Math.max(0, DURATION_SECONDS - elapsed)

  return (
    <section className="paper grid justify-items-center gap-4 bg-[#F6EEDB] p-5 text-center text-[#1F5E7B] sm:p-8 dark:bg-card dark:text-card-foreground">
      <PageTitle className="text-[#1F5E7B] dark:text-heading">{exercise.title}</PageTitle>
      <p>{exercise.guide}</p>

      <ol className="grid w-full max-w-sm grid-cols-3 gap-2" aria-label="Ba hiệp vận động">
        {ROUNDS.map((round, index) => {
          const active = index === phaseIndex
          return (
            <li
              key={round.label}
              aria-current={active ? 'step' : undefined}
              className={
                active
                  ? 'rounded-xl border border-[#1F5E7B] bg-[#1F5E7B] px-1.5 py-2 text-xs font-bold text-[#fff9ed] shadow-[0_3px_0_#aac4bf] sm:text-sm dark:border-primary dark:bg-primary dark:text-primary-foreground dark:shadow-none'
                  : 'rounded-xl border border-[#7fa3a9] bg-[#fffaec] px-1.5 py-2 text-xs leading-snug sm:text-sm dark:border-border dark:bg-muted dark:text-foreground'
              }
            >
              Hiệp {index + 1}
              <br />
              {round.label}
            </li>
          )
        })}
      </ol>

      <svg className="movement-stage" data-phase={phaseIndex} viewBox="0 0 260 260" aria-hidden="true">
        <path
          className="move-paper"
          fill="#75aeb2"
          d="M130 11q22-7 40 7 26 1 39 23 22 10 27 35 17 16 13 42 10 22-3 43 1 25-21 40-8 24-34 30-16 18-42 15-20 12-43 2-25 4-43-15-25-5-35-28-20-14-20-39-12-20-2-44-4-25 14-42 5-25 28-35 13-22 39-23 19-14 43-11Z"
        />
        <circle className="move-paper" cx="130" cy="130" r="105" fill="#bcdbd1" />
        <circle className="move-paper" cx="130" cy="130" r="92" fill="#fff3d9" />
        <path fill="#d4e5d7" d="M45 161q33-16 75 0t95 0a92 92 0 0 1-170 0Z" />
        <path className="move-paper" fill="#eca79f" d="m83 203 37-17 66 11-32 17Z" />
        <path fill="#f8c0b6" d="m91 203 29-13 56 8-24 11Z" />
        <circle cx="71" cy="118" r="6" fill="#d3e7e0" />
        <circle cx="81" cy="100" r="3" fill="#a8d0cb" />
        <circle cx="188" cy="132" r="6" fill="#d3e7e0" />
        <circle cx="197" cy="112" r="4" fill="#a8d0cb" />
        <path
          className="move-paper"
          fill="#e6a658"
          d="M132 151q-13 21 1 33 9 7 15 1 4-5-3-7-3 0-3 4-8-5-2-11 8-5 15 3 8 13-4 22-12 10-28 1-22-12-12-42Z"
        />
        <path className="move-paper" fill="#efad9c" d="M139 115q20-16 27-3 4 13-23 30Z" />
        <path
          className="move-paper"
          fill="#f5ba72"
          d="M118 95q22-8 29 14 5 16-4 31-6 10-11 25-12 13-26-2-13-16 1-40Z"
        />
        <path fill="#ffe1a1" d="M117 106q11-3 11 8-8 16-6 26 0 12 12 19-10 14-23 4-14-13-5-34Z" />
        <path fill="none" stroke="#dfa45f" strokeWidth="1.5" d="M109 127q5 4 13 4m-17 7q6 4 17 4m-16 7q7 5 18 5" />
        <g className="move-rest" fill="none" stroke="#ecaa64" strokeWidth="10" strokeLinecap="round">
          <path className="move-arm" d="M110 122q-11 10-18 6" />
          <path className="move-arm" d="M138 122q9 7 17 2" />
        </g>
        <g className="move-head">
          <path className="move-paper" fill="#e59d58" d="m109 77 4-13 10 8 9-8 4 10 13-1-3 12 11 5-10 9Z" />
          <path
            className="move-paper"
            fill="#f8c578"
            d="M106 82q10-13 25-8 17 5 19 20 1 13-15 18-12 2-21-7l-17 2q-13 0-14-7-1-7 9-8l10-3Z"
          />
          <circle cx="119" cy="97" r="4" fill="#efa393" />
          <path d="M107 88q4-5 8 0m-23 12q4 4 8 0" fill="none" stroke="#5d4936" strokeWidth="2" strokeLinecap="round" />
        </g>
        <g className="move-reach" fill="none" stroke="#ecaa64" strokeWidth="9" strokeLinecap="round">
          <path d="M108 124Q80 96 118 57m23 67Q170 93 119 57" />
        </g>
        <g className="move-spark" fill="#e5ad49">
          <path d="M73 70l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" />
          <path d="M177 70l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" />
        </g>
      </svg>

      <p role="status" className="font-bold">
        {currentRound.instruction}
      </p>
      <p className="tabular-nums">
        {finished ? `${DURATION_SECONDS} giây • Còn 0 giây` : `${roundSecond} giây • Còn ${remaining} giây`}
      </p>

      <div>
        <Button asChild variant="outline">
          <Link to="/employee/relax">Để lúc khác</Link>
        </Button>
      </div>
    </section>
  )
}
