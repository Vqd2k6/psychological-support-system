import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { formatCountdown, useCountdown } from '@/lib/useCountdown'

import { BlendScene, FruitIcon } from './BlendArt'
import { FRUITS, type Fruit } from './fruits'
import { GameShell } from './GameShell'

const SECONDS = 60

function Blender() {
  const timer = useCountdown(SECONDS)
  const [moods, setMoods] = useState<Record<string, string>>({})
  const [hits, setHits] = useState(0)
  const id = useId()

  const picked = FRUITS.filter((fruit) => fruit.id in moods)
  // Nước cốt dâng theo số lần dầm, tối đa 90%.
  const level = timer.done ? 90 : hits === 0 ? 0 : Math.min(90, 10 + hits * 2)
  const choosing = !timer.running && !timer.done

  function toggle(fruit: Fruit, checked: boolean) {
    setMoods((current) => {
      const next = { ...current }
      if (checked) next[fruit.id] = ''
      else delete next[fruit.id]
      return next
    })
  }

  function press() {
    if (choosing) timer.start()
    setHits((value) => value + 1)
  }

  function reset() {
    timer.stop()
    setMoods({})
    setHits(0)
  }

  return (
    <div className="paper grid gap-4 p-4 sm:p-5 md:grid-cols-2">
      <div className="grid content-start gap-3">
        {choosing ? (
          <fieldset className="grid gap-2">
            <legend className="mb-2 font-semibold">Chọn trái cây</legend>
            {FRUITS.map((fruit) => (
              <div key={fruit.id} className="grid gap-1.5 rounded-xl border bg-card p-2">
                <label className="flex min-h-11 items-center gap-2">
                  <Checkbox
                    checked={fruit.id in moods}
                    onCheckedChange={(checked) => toggle(fruit, checked === true)}
                  />
                  <FruitIcon fruit={fruit} />
                  {fruit.name}
                </label>
                {fruit.id in moods ? (
                  <Input
                    aria-label={`Cảm xúc gắn với ${fruit.name}`}
                    placeholder="Cảm xúc của bạn..."
                    maxLength={50}
                    value={moods[fruit.id]}
                    onChange={(event) => setMoods((current) => ({ ...current, [fruit.id]: event.target.value }))}
                  />
                ) : null}
              </div>
            ))}
          </fieldset>
        ) : (
          <section aria-labelledby={`${id}-list`} className="grid gap-2">
            <h2 id={`${id}-list`} className="text-lg font-bold">
              {timer.done ? 'Ly sinh tố của bạn' : 'Đang dầm trái cây'}
            </h2>
            <ul className="grid gap-1">
              {picked.map((fruit) => (
                <li key={fruit.id} className="flex items-center gap-2">
                  <FruitIcon fruit={fruit} />
                  {fruit.name}
                  {moods[fruit.id]?.trim() ? ` · ${moods[fruit.id]}` : ''}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="grid content-start justify-items-center gap-3">
        <p
          role="timer"
          aria-label="Thời gian còn lại"
          className="font-display text-3xl font-bold text-heading tabular-nums"
        >
          {formatCountdown(timer.left)}
        </p>
        <BlendScene fruits={picked} hits={hits} level={level} done={timer.done} />
        <p role="status" className="min-h-6 text-sm text-muted-foreground">
          {timer.done ? 'Xong rồi. Mời bạn một ly!' : ''}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {timer.done ? (
            <Button onClick={reset}>Làm ly khác</Button>
          ) : (
            // Cùng một nút từ START tới Dầm tiếp nên con trỏ bàn phím ở nguyên, dầm tiếp bằng Space.
            <Button className="h-14 min-w-36 text-lg" disabled={picked.length === 0} onClick={press}>
              {timer.running ? 'Dầm tiếp' : 'START'}
            </Button>
          )}
          {timer.running ? (
            <Button variant="outline" onClick={reset}>
              Dừng và làm lại
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/** SCR-EMP-07: Sinh tố cảm xúc. Không gửi gì lên server ngoài một lượt chơi. */
export function BlendPage() {
  return (
    <GameShell
      game="BLEND_YOUR_MOOD"
      title="Sinh tố cảm xúc"
      intro="Chọn trái cây, đặt tên cảm xúc rồi dầm trong một phút. Những gì bạn viết chỉ ở trên màn hình."
    >
      <Blender />
    </GameShell>
  )
}
