import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Button } from '@/components/ui/button'

import type { Exercise } from './activities'

const BUBBLES: [number, number, number][] = [
  [36, 118, 6],
  [204, 98, 8],
  [217, 72, 4],
  [47, 76, 4],
  [191, 52, 5],
  [65, 50, 5],
  [205, 141, 5],
]
const BUBBLE_COUNTS = [0, 3, 4, 7] as const
const MOODS = [
  'Hơi khát nước',
  'Mỉm cười sau ngụm đầu tiên',
  'Vui vẻ vẫy đuôi',
  'Vui vẻ bơi giữa những bong bóng',
] as const

const FINISH_DELAY_MS = 1900

/** Hoạt động Uống nước: uống 3 ngụm tương tác cùng cá ngựa, tự hoàn thành sau ngụm thứ 3. */
export function WaterStudio({ exercise, onComplete }: { exercise: Exercise; onComplete: () => void }) {
  const [sips, setSips] = useState(0)
  const timerRef = useRef<number | null>(null)
  const onCompleteRef = useRef(onComplete)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  function drinkSip() {
    if (sips >= 3) return
    const next = sips + 1
    setSips(next)
    if (next === 3) {
      timerRef.current = window.setTimeout(() => {
        onCompleteRef.current()
      }, FINISH_DELAY_MS)
    }
  }

  const mood = MOODS[sips] ?? MOODS[3]
  const bubbles = BUBBLES.slice(0, BUBBLE_COUNTS[sips] ?? 7)

  return (
    <section className="paper grid justify-items-center gap-4 bg-[#fff5df] p-5 text-center text-[#03465d] sm:p-8 dark:bg-card dark:text-card-foreground">
      <PageTitle>{exercise.title}</PageTitle>
      <p>{exercise.guide}</p>

      <div className="water-drops flex justify-center gap-3.5" data-sips={sips} aria-hidden="true">
        {[1, 2, 3].map((number) => (
          <svg key={number} className={`water-drop ${number <= sips ? 'is-filled' : ''}`} viewBox="0 0 32 40">
            <path d="M16 2C12 10 2 19 2 26a14 12 0 0 0 28 0C30 19 20 10 16 2Z" />
            <path className="drop-shine" d="M8 24q0 5 4 7" />
          </svg>
        ))}
      </div>

      <svg
        className="water-stage"
        data-sips={sips}
        viewBox="0 0 250 250"
        role="img"
        aria-label={`Cá ngựa nhỏ. ${mood}.`}
      >
        <path className="water-paper" fill="#a9d7e5" d="M0 61Q54 91 118 59T250 54V250H0Z" />
        <path className="water-paper" fill="#6cacc6" d="M0 141Q72 104 130 144T250 134V250H0Z" />
        <path className="water-paper" fill="#24799e" d="M0 183Q53 148 121 172T250 159V250H0Z" />
        <path className="water-paper" fill="#eecca1" d="M0 215Q66 187 137 215T250 209V250H0Z" />
        <path fill="#f8e4c3" d="M0 229Q72 207 144 232T250 226V250H0Z" />
        <path className="water-paper" fill="#bed5af" d="M30 207q12-20 4-50 22 15 11 38 12-9 16-28 12 21-20 43Z" />
        <path
          className="water-paper"
          fill="#f2a492"
          d="M208 211q-20-17-17-33 3-9 8 0l6 15q3-10-2-28-1-10 6-8 8 8 5 32l10-11q8-4 7 4-7 13-15 18l-1 12Z"
        />
        {bubbles.map(([x, y, r]) => (
          <circle
            key={`${x}-${y}`}
            className="water-bubble"
            cx={x}
            cy={y}
            r={r}
            fill="#f9f6ee"
            stroke="#70aec1"
            strokeWidth="1.5"
          />
        ))}
        <g className="water-horse">
          <path
            className="water-paper water-tail"
            fill="#e7a451"
            d="M134 143q-10 22-2 37 9 14 20 7 8-6 1-11-5-3-6 3-7-2-4-9 4-6 13-2 16 8 7 23-10 15-28 9-25-8-22-43Z"
          />
          <path
            className="water-paper"
            fill="#d89455"
            d="m126 70 9-13 7 11 10-9 4 14 11-2-2 13 10 4-8 9 8 8-11 8 5 9-13 3 2 10-15 1Z"
          />
          <path
            className="water-paper"
            fill="#f6cb82"
            d="M150 117q15-19 29-14 8 1 4 10l-9 6q9 1 7 7-3 7-21 9 12 4 8 9-7 5-21-4Z"
          />
          <path fill="none" stroke="#dca05e" strokeWidth="1.4" d="m152 130 23-20m-24 23 23-6m-25 9 15 5" />
          <path
            className="water-paper"
            fill="#f7bf73"
            d="M109 76q15-17 34-7 22 11 17 36-2 13-11 23-6 7-11 28-11 15-25 5-12-10-7-32l9-22-23 3q-14 0-16-10-1-8 9-7l14-3Z"
          />
          <path fill="#fae0a6" d="M117 109q8-1 16-5-3 14-9 24-8 17 6 32-11 8-20-3-7-11-1-28Z" />
          <path fill="none" stroke="#dba464" strokeWidth="1.5" d="M113 120q5 3 13 3m-17 10q6 4 13 4m-15 10q8 5 17 3" />
          <circle cx="120" cy="98" r="5" fill="#ed9b87" />
          <path
            fill="none"
            stroke="#594333"
            strokeLinecap="round"
            strokeWidth="2.2"
            d={sips ? 'M104 88q5-6 10 0M88 101q6 6 12 0' : 'M104 87q4 5 10 2M89 102q4-3 8 0'}
          />
        </g>
      </svg>

      <p role="status" className="min-h-6 font-semibold">
        {sips === 3 ? 'Đã nạp đủ nước tươi mát!' : `${sips} / 3 ngụm`}
      </p>

      <div className="flex flex-wrap justify-center gap-2">
        {sips < 3 ? <Button onClick={drinkSip}>Uống ngụm {sips + 1}</Button> : null}
        <Button asChild variant="outline">
          <Link to="/employee/relax">Để lúc khác</Link>
        </Button>
      </div>
    </section>
  )
}
