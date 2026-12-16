import { useId, useRef, useState } from 'react'

import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'

import { BlendScene, FruitIcon } from './BlendArt'
import {
  blendIntensity,
  blendRecipe,
  FRUITS,
  HITS_PER_EXTRA_FRUIT,
  MIN_MASH_HITS,
  mixSmoothieColors,
  targetMashHits,
  type BowlPiece,
  type Fruit,
} from './fruits'
import { GameShell } from './GameShell'

function Blender() {
  const [started, setStarted] = useState(false)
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

  const targetHits = targetMashHits(pieces.length)
  const done = started && hits >= targetHits
  const running = started && !done
  const choosing = !started && !done

  // Nước cốt dâng theo tiến độ số lần dầm cho tới khi đủ nhịp (tối đa 90%).
  const level = done ? 90 : hits === 0 ? 0 : Math.min(90, Math.round(12 + (hits / targetHits) * 78))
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
    const nextHits = hits + 1
    if (choosing) setStarted(true)
    setHits(nextHits)
    if (nextHits >= targetHits) {
      setAnnouncement(`Đã dầm đủ ${targetHits} lần và rót xong ly sinh tố.`)
    }
  }

  function catchFruit(fruit: Fruit) {
    const nextTarget = targetMashHits(pieces.length + 1)
    setMoods((current) => (fruit.id in current ? current : { ...current, [fruit.id]: '' }))
    setPieces((current) => [...current, { key: `${fruit.id}-${pieceSeq.current++}`, fruit, addedAtHit: hits }])
    setCaughtCount((value) => value + 1)
    setAnnouncement(`Đã thêm ${fruit.name} vào ly sinh tố. Mục tiêu tăng thành ${nextTarget} lần dầm.`)
  }

  function reset() {
    setStarted(false)
    setMoods({})
    setPieces([])
    setHits(0)
    setCaughtCount(0)
    setAnnouncement('')
  }

  const leftWidth = choosing ? 'md:w-[48%]' : running ? 'md:w-52' : 'md:w-[44%]'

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
              {done ? 'Ly sinh tố của bạn' : 'Đang dầm'}
            </h2>
            {done ? (
              <div className="overflow-hidden rounded-2xl border bg-secondary/45">
                <div className="h-2 w-full" style={{ background: ribbonGradient }} aria-hidden />
                <div className="grid gap-2.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-display text-xl font-bold text-heading">{recipe.title}</p>
                    <span className="rounded-full bg-card px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                      {hits} lần dầm · {recipe.intensity}
                    </span>
                  </div>
                  <div
                    data-testid="blend-wish"
                    className="rounded-xl border border-primary/25 bg-card p-3 shadow-xs motion-safe:animate-wish-reveal motion-reduce:animate-none"
                  >
                    <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-primary uppercase">
                      <svg viewBox="0 0 16 16" className="size-3.5 shrink-0 fill-current" aria-hidden>
                        <path d="M8 1.5c1.8 2.6 4 5.2 4 7.7a4 4 0 1 1-8 0c0-2.5 2.2-5.1 4-7.7Zm-1.4 8.2c0 1 .7 1.8 1.6 2-.5-.8-.6-1.7-.3-2.9-.5.3-.9.6-1.3.9Z" />
                      </svg>
                      Lời chúc tươi mát
                    </p>
                    <p className="mt-1 text-sm leading-relaxed font-medium text-card-foreground">
                      {recipe.refreshingWish}
                    </p>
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
        <div className="flex w-full max-w-xs flex-col items-center gap-1.5 text-center">
          <label
            htmlFor={`${id}-progress`}
            className="font-display text-2xl font-bold text-heading tabular-nums sm:text-3xl"
          >
            {hits} / {targetHits} lần dầm
          </label>
          <progress
            id={`${id}-progress`}
            className="blend-progress"
            max={targetHits}
            value={Math.min(hits, targetHits)}
          />
          {!done ? (
            <p className="text-xs text-muted-foreground">
              {picked.length === 0
                ? `Tối thiểu ${MIN_MASH_HITS} lần dầm · Mỗi trái cây thêm +${HITS_PER_EXTRA_FRUIT}`
                : `Gồm ${pieces.length} phần trái cây · Mỗi phần thêm +${HITS_PER_EXTRA_FRUIT} lần dầm`}
            </p>
          ) : null}
        </div>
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
            targetHits={targetHits}
            splashCount={hits + caughtCount}
            level={level}
            done={done}
            running={running}
            onCatchFruit={catchFruit}
          />
        </div>
        <div role="status" className="min-h-6 text-center text-sm text-muted-foreground">
          {done
            ? 'Rót đầy ly rồi. Mời bạn thưởng thức!'
            : running
              ? `${hits}/${targetHits} lần dầm · ${blendIntensity(hits, targetHits)}`
              : ''}
        </div>
        <div aria-live="polite" className="sr-only">
          {announcement}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {done ? (
            <Button onClick={reset}>Làm ly khác</Button>
          ) : (
            // Cùng một nút từ START tới Dầm tiếp nên con trỏ bàn phím ở nguyên, dầm tiếp bằng Space.
            <Button className="h-14 min-w-36 text-lg" disabled={picked.length === 0} onClick={press}>
              {running ? 'Dầm tiếp' : 'START'}
            </Button>
          )}
          {running ? (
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
      intro="Chọn trái cây, đặt tên cảm xúc rồi dầm cho đủ nhịp để rót ra ly. Những gì bạn viết chỉ ở trên màn hình."
    >
      <Blender />
    </GameShell>
  )
}
