import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { formatCountdown, useCountdown } from '@/lib/useCountdown'

import { GameShell } from './GameShell'

const SECONDS = 60

const FRUITS = [
  { id: 'strawberry', icon: '🍓', name: 'Dâu', color: '#f07998' },
  { id: 'banana', icon: '🍌', name: 'Chuối', color: '#f6db79' },
  { id: 'mango', icon: '🥭', name: 'Xoài', color: '#f7b555' },
  { id: 'pineapple', icon: '🍍', name: 'Dứa', color: '#f0cf77' },
  { id: 'blueberry', icon: '🫐', name: 'Việt quất', color: '#9994ce' },
  { id: 'orange', icon: '🍊', name: 'Cam', color: '#f5a062' },
] as const

type Fruit = (typeof FRUITS)[number]

function blendColor(fruits: Fruit[]): string {
  const colors = fruits.map((fruit) => fruit.color)
  if (colors.length === 0) return 'transparent'
  if (colors.length === 1) return colors[0]!
  return `linear-gradient(130deg, ${colors.join(', ')})`
}

function Jar({ fruits, hits, done }: { fruits: Fruit[]; hits: number; done: boolean }) {
  // Mực sinh tố dâng theo số lần dầm, tối đa 90%; miếng trái cây mờ dần như bị nghiền nhỏ.
  const level = done ? 90 : hits === 0 ? 0 : Math.min(90, 10 + hits * 2)
  return (
    <div
      aria-hidden
      className="relative mx-auto h-56 w-44 overflow-hidden rounded-t-2xl rounded-b-[3rem] border-4 border-primary bg-card"
    >
      <div
        data-testid="blend-fill"
        className="absolute inset-x-0 bottom-0 transition-[height] duration-200 motion-reduce:transition-none"
        style={{ height: `${level}%`, background: blendColor(fruits) }}
      />
      {done ? (
        <span className="absolute inset-0 grid place-items-center text-6xl">🥤</span>
      ) : (
        <>
          {/* Đổi `key` mỗi lần bấm để hoạt ảnh chạy lại. */}
          <span
            key={hits}
            className={`absolute inset-x-0 top-3 text-center text-5xl ${hits ? 'animate-stir motion-reduce:animate-none' : ''}`}
          >
            🥄
          </span>
          <span
            className="absolute inset-x-0 bottom-3 flex flex-wrap justify-center gap-1 px-2 text-2xl"
            style={{ opacity: Math.max(0.08, 1 - hits / 45) }}
          >
            {fruits.map((fruit) => (
              <span key={fruit.id}>{fruit.icon}</span>
            ))}
          </span>
        </>
      )}
    </div>
  )
}

function Blender() {
  const timer = useCountdown(SECONDS)
  const [moods, setMoods] = useState<Record<string, string>>({})
  const [hits, setHits] = useState(0)
  const id = useId()

  const picked = FRUITS.filter((fruit) => fruit.id in moods)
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
    <div className="grid gap-4 rounded-xl border bg-card p-4 md:grid-cols-2">
      <div className="grid content-start gap-3">
        {choosing ? (
          <fieldset className="grid gap-2">
            <legend className="mb-2 font-semibold">Chọn trái cây</legend>
            {FRUITS.map((fruit) => (
              <div key={fruit.id} className="grid gap-1.5 rounded-lg border p-2">
                <label className="flex min-h-11 items-center gap-2">
                  <Checkbox
                    checked={fruit.id in moods}
                    onCheckedChange={(checked) => toggle(fruit, checked === true)}
                  />
                  <span className="size-4 rounded-full" style={{ background: fruit.color }} aria-hidden />
                  <span aria-hidden>{fruit.icon}</span>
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
                <li key={fruit.id}>
                  <span aria-hidden>{fruit.icon} </span>
                  {fruit.name}
                  {moods[fruit.id]?.trim() ? ` · ${moods[fruit.id]}` : ''}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="grid content-start justify-items-center gap-3">
        <p role="timer" aria-label="Thời gian còn lại" className="text-3xl font-bold tabular-nums">
          {formatCountdown(timer.left)}
        </p>
        <Jar fruits={picked} hits={hits} done={timer.done} />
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
