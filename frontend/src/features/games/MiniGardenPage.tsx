import { useState } from 'react'

import { Button } from '@/components/ui/button'

import { GameShell } from './GameShell'

const STAGES = [
  { art: '🌱', text: 'Mầm cây đang chờ bạn' },
  { art: '🌿', text: 'Cây đã có thêm lá' },
  { art: '🪴', text: 'Cây đang lớn lên' },
  { art: '🌼', text: 'Cây đã nở hoa' },
]

function Pot() {
  const [stage, setStage] = useState(0)
  const bloomed = stage === STAGES.length - 1
  return (
    <div className="grid justify-items-center gap-4 rounded-xl border bg-card p-6 text-center">
      <p aria-hidden className="text-8xl">
        {STAGES[stage]!.art}
      </p>
      <p role="status" className="text-lg font-semibold">
        {STAGES[stage]!.text}
      </p>
      <Button className="min-h-11" onClick={() => setStage(bloomed ? 0 : stage + 1)}>
        {bloomed ? 'Trồng một cây mới' : 'Tưới nước'}
      </Button>
    </div>
  )
}

/** SCR-EMP-11: Khu vườn nhỏ. */
export function MiniGardenPage() {
  return (
    <GameShell game="MINI_GARDEN" title="Khu vườn nhỏ" intro="Tưới nước và nhìn cái cây của bạn lớn lên.">
      <Pot />
    </GameShell>
  )
}
