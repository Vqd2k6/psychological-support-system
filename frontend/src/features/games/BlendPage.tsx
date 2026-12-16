import { useId, useRef, useState } from 'react'

import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { formatCountdown, useCountdown } from '@/lib/useCountdown'

import { BlendScene, FruitIcon } from './BlendArt'
import { blendIntensity, blendRecipe, FRUITS, mixSmoothieColors, type BowlPiece, type Fruit } from './fruits'
import { GameShell } from './GameShell'

const SECONDS = 60

function Blender() {
  const timer = useCountdown(SECONDS)
  const [moods, setMoods] = useState<Record<string, string>>({})
  const [pieces, setPieces] = useState<BowlPiece[]>([])
  const [hits, setHits] = useState(0)
  const [caughtCount, setCaughtCount] = useState(0)
  const [announcement, setAnnouncement] = useState('')
  const pieceSeq = useRef(1)
  const id = useId()

  const picked = FRUITS.filter((fruit) => fruit.id in moods)
  const counts = pieces.reduce<Record<string, number>>((acc, piece) => {
    acc[piece.fruit.id] = (acc[piece.fruit.id] ?? 0) + 1
    return acc
  }, {})

  // Nước cốt dâng theo số lần dầm và trái cây ném thêm, tối đa 90%.
  const level = timer.done ? 90 : hits === 0 ? 0 : Math.min(90, 10 + hits * 2 + caughtCount * 4)
  const choosing = !timer.running && !timer.done
  const hasMoodText = picked.some((fruit) => Boolean(moods[fruit.id]?.trim()))
  const recipe = blendRecipe(picked, hasMoodText, hits, pieces)
  const { stops } = mixSmoothieColors(pieces.map((piece) => piece.fruit))
  const ribbonGradient = `linear-gradient(90deg, ${stops[0]}, ${stops[1]}, ${stops[2]})`

  function toggle(fruit: Fruit, checked: boolean) {
    setMoods((current) => {
      const next = { ...current }
      if (checked) next[fruit.id] = ''
      else delete next[fruit.id]
      return next
    })
    setPieces((current) => {
      if (checked) {
        if (current.some((piece) => piece.fruit.id === fruit.id)) return current
        return [...current, { key: `${fruit.id}-${pieceSeq.current++}`, fruit, addedAtHit: 0 }]
      }
      return current.filter((piece) => piece.fruit.id !== fruit.id)
    })
  }

  function press() {
    if (choosing) timer.start()
    setHits((value) => value + 1)
  }

  function catchFruit(fruit: Fruit) {
    setMoods((current) => (fruit.id in current ? current : { ...current, [fruit.id]: '' }))
    setPieces((current) => [...current, { key: `${fruit.id}-${pieceSeq.current++}`, fruit, addedAtHit: hits }])
    setCaughtCount((value) => value + 1)
    setAnnouncement(`Đã thêm ${fruit.name} vào ly sinh tố.`)
  }

  function reset() {
    timer.stop()
    setMoods({})
    setPieces([])
    setHits(0)
    setCaughtCount(0)
    setAnnouncement('')
  }

  const leftWidth = choosing ? 'md:w-[48%]' : timer.running ? 'md:w-52' : 'md:w-[44%]'

  return (
    <div className="paper flex flex-col gap-5 p-4 sm:p-5 md:flex-row md:items-start md:gap-6">
      <div
        data-testid="blend-left-column"
        className={cn(
          'grid w-full shrink-0 content-start gap-3 transition-[width] duration-500 ease-out motion-reduce:transition-none',
          leftWidth,
        )}
      >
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
          <section aria-labelledby={`${id}-list`} className="grid gap-3">
            <h2 id={`${id}-list`} className="text-lg font-bold">
              {timer.done ? 'Ly sinh tố của bạn' : 'Đang dầm'}
            </h2>
            {timer.done ? (
              <div className="overflow-hidden rounded-2xl border bg-secondary/45">
                <div className="h-2 w-full" style={{ background: ribbonGradient }} aria-hidden />
                <div className="grid gap-2.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-display text-xl font-bold text-heading">{recipe.title}</p>
                    <span className="rounded-full bg-card px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                      {hits} nhịp · {recipe.intensity}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-foreground/90">{recipe.message}</p>
                  <ul className="grid gap-1.5 border-t pt-2.5">
                    {picked.map((fruit) => {
                      const count = counts[fruit.id] ?? 1
                      return (
                        <li
                          key={fruit.id}
                          className="flex items-center justify-between gap-2 rounded-xl border bg-card/85 px-3 py-1.5 text-sm"
                        >
                          <span className="flex items-center gap-2">
                            <FruitIcon fruit={fruit} />
                            <span>
                              {fruit.name}
                              {moods[fruit.id]?.trim() ? ` · ${moods[fruit.id]}` : ''}
                            </span>
                          </span>
                          {count > 1 ? (
                            <span className="text-xs font-semibold text-muted-foreground">×{count}</span>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="grid gap-2">
                <ul className="flex flex-wrap gap-1.5 md:grid">
                  {picked.map((fruit) => {
                    const count = counts[fruit.id] ?? 1
                    return (
                      <li
                        key={fruit.id}
                        className="flex items-center justify-between gap-2 rounded-xl border bg-card px-2.5 py-1.5 text-sm"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <FruitIcon fruit={fruit} className="size-6" />
                          <span className="truncate">
                            {fruit.name}
                            {moods[fruit.id]?.trim() ? ` · ${moods[fruit.id]}` : ''}
                          </span>
                        </span>
                        {count > 1 ? (
                          <span className="shrink-0 text-xs font-semibold text-muted-foreground">×{count}</span>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
                <p className="text-xs text-muted-foreground">
                  Kéo hoặc chạm hoa quả trôi trong nước để ném thêm vào ly!
                </p>
              </div>
            )}
          </section>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col items-center gap-3">
        <p
          role="timer"
          aria-label="Thời gian còn lại"
          className="font-display text-3xl font-bold text-heading tabular-nums"
        >
          {formatCountdown(timer.left)}
        </p>
        <div
          data-testid="blend-stage"
          className={cn(
            'w-full transition-[max-width] duration-500 ease-out motion-reduce:transition-none',
            choosing ? 'max-w-sm' : 'max-w-xl',
          )}
        >
          <BlendScene
            fruits={picked}
            pieces={pieces}
            hits={hits}
            splashCount={hits + caughtCount}
            level={level}
            done={timer.done}
            running={timer.running}
            onCatchFruit={catchFruit}
          />
        </div>
        <div role="status" className="min-h-6 text-center text-sm text-muted-foreground">
          {timer.done ? 'Xong rồi. Mời bạn một ly!' : timer.running ? `${hits} nhịp · ${blendIntensity(hits)}` : ''}
        </div>
        <div aria-live="polite" className="sr-only">
          {announcement}
        </div>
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
