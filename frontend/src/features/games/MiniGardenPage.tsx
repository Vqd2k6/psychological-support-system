import { useState } from 'react'

import { Button } from '@/components/ui/button'

import { GameShell } from './GameShell'

/** 4 giai đoạn của mầm san hô (FR-GAME-06). Mỗi giai đoạn vẽ thêm nhánh lên giai đoạn trước. */
const STAGES = [
  {
    text: 'Mầm san hô đang chờ bạn',
    branches: 'M100 184q-2-12 1-22',
  },
  {
    text: 'San hô đã nhú thêm nhánh',
    branches: 'M101 168q-13-5-17-19m18 13q11-6 15-19',
  },
  {
    text: 'San hô đang lớn lên',
    branches: 'M101 162q-1-20 3-38m-20 24q-12-6-13-22m48 12q10-10 9-26m-34 22q-5-12-1-26',
  },
  {
    text: 'San hô đã nở rực rỡ',
    branches: 'M117 146q15-4 21-18m-55 6q-14 0-21-14m34-12q3-10 12-14',
  },
] as const

/** Đầu nhánh nở polyp ở giai đoạn cuối. */
const POLYPS = [
  [104, 122],
  [84, 125],
  [118, 120],
  [88, 107],
  [138, 128],
  [62, 120],
  [119, 106],
] as const

function Jar({ stage }: { stage: number }) {
  const bloomed = stage === STAGES.length - 1
  return (
    <svg viewBox="0 0 200 220" aria-hidden className="w-full max-w-64">
      {/* Nền nước phía sau hũ, theo màu sky của chế độ sáng hoặc tối. */}
      <circle cx="100" cy="120" r="92" className="fill-sky" />
      <rect x="48" y="36" width="104" height="18" rx="7" fill="#c99859" stroke="#885e39" strokeWidth="2" />
      <path d="M58 44h84" stroke="#ecc182" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M54 54h92v10q14 6 14 22v100q0 16-16 16H56q-16 0-16-16V86q0-16 14-22Z"
        fill="#e7f5f4"
        fillOpacity=".7"
        stroke="#7caaa5"
        strokeWidth="3"
      />
      <path d="M44 96q0-14 13-20h86q13 6 13 20v90q0 12-12 12H56q-12 0-12-12Z" fill="#bfe3e8" fillOpacity=".75" />
      <path d="M44 178q28-8 56-2t56-2v12q0 12-12 12H56q-12 0-12-12Z" fill="#e8c893" />
      <g fill="#f4d8a4">
        <ellipse cx="60" cy="190" rx="5" ry="2.5" />
        <ellipse cx="134" cy="191" rx="8" ry="3.5" />
      </g>
      <ellipse cx="100" cy="185" rx="15" ry="6" fill="#9aa9a0" />

      <g fill="none" stroke="#df777a" strokeWidth="7" strokeLinecap="round">
        {STAGES.slice(0, stage + 1).map((item) => (
          <path key={item.text} d={item.branches} />
        ))}
      </g>
      {stage >= 2 ? (
        <path
          d="M62 184q-6-22 4-40m70 40q8-18 0-34"
          fill="none"
          stroke="#729e87"
          strokeWidth="5"
          strokeLinecap="round"
        />
      ) : null}
      {bloomed ? (
        <>
          <g fill="#fac1ac" stroke="#df777a" strokeWidth="1.5">
            {POLYPS.map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="4.5" />
            ))}
          </g>
          {/* Một chú cá nhỏ và sao biển ghé thăm. */}
          <g transform="translate(112 84)">
            <path d="M0 0q10-9 20 0-10 9-20 0Z" fill="#f5cb66" />
            <path d="M20 0l7-6v12Z" fill="#ef9a62" />
            <circle cx="5" cy="-1" r="1.6" fill="#253d44" />
          </g>
          <path d="M80 180l3 5 6 1-4 4 1 6-6-3-5 3 1-6-4-4 6-1Z" fill="#ef9a62" />
        </>
      ) : null}

      {/* Mặt kính bóng. */}
      <path d="M52 96v70" stroke="#fff" strokeOpacity=".7" strokeWidth="4" strokeLinecap="round" />

      {/* Bong bóng dinh dưỡng nổi lên sau mỗi lần thả; đổi `key` để chạy lại. */}
      {stage > 0 ? (
        <g key={stage} fill="#f9f6e9" stroke="#79adba" className="motion-reduce:hidden">
          {[
            [88, 168, 4, 0],
            [104, 172, 3, 0.25],
            [114, 166, 5, 0.5],
          ].map(([x, y, r, delay]) => (
            <circle
              key={x}
              cx={x}
              cy={y}
              r={r}
              className="animate-rise opacity-0"
              style={{ animationDelay: `${delay}s` }}
            />
          ))}
        </g>
      ) : null}
    </svg>
  )
}

function Garden() {
  const [stage, setStage] = useState(0)
  const bloomed = stage === STAGES.length - 1
  return (
    <div className="paper grid justify-items-center gap-4 p-6 text-center">
      <Jar stage={stage} />
      <p role="status" className="font-display text-lg font-semibold text-heading">
        {STAGES[stage]!.text}
      </p>
      <Button className="min-h-11" onClick={() => setStage(bloomed ? 0 : stage + 1)}>
        {bloomed ? 'Gieo một mầm mới' : 'Thả bong bóng dinh dưỡng'}
      </Button>
    </div>
  )
}

/** SCR-EMP-11: Khu vườn nhỏ, một mầm san hô trong hũ thủy tinh. */
export function MiniGardenPage() {
  return (
    <GameShell
      game="MINI_GARDEN"
      title="Khu vườn nhỏ"
      intro="Thả bong bóng dinh dưỡng và nhìn mầm san hô của bạn lớn lên."
    >
      <Garden />
    </GameShell>
  )
}
