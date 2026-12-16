import { useQuery } from '@tanstack/react-query'
import { Lamp, Sparkles, Sprout, Wind } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefCallback } from 'react'
import { useNavigate } from 'react-router'

import { Button } from '@/components/ui/button'
import { meQuery } from '@/features/auth/session'
import { motionReduced } from '@/lib/motion'
import { readUserItem, writeUserItem } from '@/lib/userStorage'
import { cn } from 'cn'

import { Crab, Fish, Seahorse, Snail } from '../garden/creatures'
import { FLOWERS, labelOf, type FlowerType } from '../garden/flowers'
import { ReefFlower } from '../garden/ReefArt'
import { GameShell } from '../GameShell'
import { Jar, type Effects } from './Jar'
import {
  BLOOMED,
  BUBBLES,
  careProgress,
  EMPTY,
  growing,
  parseJar,
  reduce,
  type Action,
  type Jar as JarState,
  type Step,
} from './state'
import { useHold } from './useHold'

import './miniGarden.css'

const STORAGE = 'mini-garden'
const NO_EFFECTS: Effects = { blowing: 0, floated: 0, popped: 0, fed: 0, lit: 0 }

/** Thời gian đèn sưởi ấm cho mầm rồi tự tắt, đồng bộ với tốc độ thanh tiến độ (ms). */
const LIGHT_MS = 2200
const LAMP_FIRST_HINT_MS = 900
const LAMP_HINT_CYCLE_MS = 5200
const LAMP_HINT_SHOW_MS = 3200

const LAMP_REMINDERS = [
  'Hãy bật đèn cho cây mau lớn nhé',
  'Mầm đang chờ chút nắng ấm nè!',
  'Chạm vào bóng đèn hoặc bấm nút bên dưới nha',
] as const

const ACTIONS: Record<Step, { label: string; hint: string; icon: ReactNode }> = {
  blow: {
    label: 'Giữ để thổi bong bóng',
    hint: 'Giữ nút tới khi bong bóng đầy rồi thả tay. Mỗi lần nổi 3 bọt khí. Bàn phím dùng Enter.',
    icon: <Wind aria-hidden />,
  },
  feed: {
    label: 'Rắc dinh dưỡng',
    hint: 'Hộp đồ ăn đã xuất hiện trên hũ — chạm, kéo thả vào hũ hoặc bấm nút để rắc nhé.',
    icon: <Sparkles aria-hidden />,
  },
  light: {
    label: 'Bật đèn ấm',
    hint: 'Bật đèn cho mầm tắm nắng một lát, đèn sẽ tự tắt khi mầm lớn thêm.',
    icon: <Lamp aria-hidden />,
  },
}

/** Ai dọn tới ở cùng, từ giai đoạn nào. */
const FRIENDS = [
  { stage: 1, name: 'Ốc sên nhỏ', when: 'Tới khi mầm nhú', art: <Snail className="w-10" /> },
  { stage: 2, name: 'Cua đỏ', when: 'Tới khi mầm lớn', art: <Crab className="w-10" /> },
  {
    stage: 3,
    name: 'Cá ngựa và cá vàng',
    when: 'Tới khi hoa nở',
    art: (
      <span className="flex items-end gap-1">
        <Seahorse className="w-5" />
        <Fish className="w-8" />
      </span>
    ),
  },
] as const

const ARRIVALS = [
  '',
  'Một chú ốc sên đã dọn tới ở cùng!',
  'Một bạn cua đỏ đã dọn tới!',
  'Cá ngựa và cá vàng đã dọn tới. Hoa đã nở!',
]

function stageText(jar: JarState): string {
  if (jar.species === null) return 'Hũ đang chờ một hạt giống'
  const label = labelOf(jar.species)
  return [`Mầm ${label} đang chờ bạn`, `${label} đã nhú mầm`, `${label} đang lớn lên`, `${label} đã nở rực rỡ`][
    jar.stage
  ]!
}

function storyOf(jar: JarState, lighting: boolean): { chapter: string; upcoming: string; cue: string } {
  const name = jar.species ? labelOf(jar.species) : 'mầm hoa'
  const chapter = [
    `Hạt ${name} đã ngủ yên dưới lớp cát biển mịn, chỉ chờ một hơi thở dịu dàng để tỉnh giấc.`,
    `Chú Ốc sên nhỏ đã dọn tới nằm cạnh gốc ${name}, nghe từng nhịp bọt nước trong hũ.`,
    `Bạn Cua đỏ đã ghé gõ càng chào Ốc sên! Cả khu vườn nhỏ bắt đầu rộn ràng hơn hẳn.`,
    `Cả hũ thủy tinh đang lung linh cùng Ốc sên nhỏ, Cua đỏ, Cá ngựa và Cá vàng bên bông ${name} rực rỡ!`,
  ][jar.stage]!

  const upcoming = [
    'Sắp tới bạn Ốc sên nhỏ sẽ ghé thăm ngay khi mầm xanh nhú lên đó!',
    'Nghe đâu sắp tới bạn Cua đỏ tinh nghịch sẽ ghé thăm nếu mầm lớn thêm một bậc.',
    'Chỉ một chặng nữa thôi là đôi Cá ngựa và Cá vàng sẽ bơi vào đón hoa nở rực rỡ!',
    'Cả gia đình san hô đã sum vầy đủ mặt — bạn có thể mang hoa sang Khu vườn bí mật hoặc gieo mầm mới.',
  ][jar.stage]!

  const cue =
    jar.stage === BLOOMED
      ? 'Chúc mừng bạn đã chăm mầm lớn thành công!'
      : lighting
        ? 'Ánh đèn ấm đang nhẹ nhàng đánh thức mầm lớn lên từng chút một…'
        : jar.step === 'blow'
          ? 'Thổi đủ 3 lượt bọt khí dịu dàng để rễ mầm thêm khỏe nhé.'
          : jar.step === 'feed'
            ? 'Hộp đồ ăn vừa xuất hiện! Chạm hoặc kéo hộp đồ ăn vào hũ để rắc dinh dưỡng nha.'
            : 'Hãy bật đèn ấm để mầm sưởi nắng một đoạn rồi tự lớn thêm nhé.'

  return { chapter, upcoming, cue }
}

/** Hũ của tài khoản đang đăng nhập, lưu ngay sau mỗi thao tác. */
function useJar() {
  const { data: me } = useQuery(meQuery)
  const userId = me?.id ?? null
  const [jar, setJar] = useState(() => (userId ? parseJar(readUserItem(userId, STORAGE)) : EMPTY))
  const current = useRef(jar)
  const act = (action: Action): JarState => {
    const next = reduce(current.current, action)
    current.current = next
    setJar(next)
    if (userId) writeUserItem(userId, STORAGE, next)
    return next
  }
  return { jar, act }
}

function SeedPicker({
  onSow,
  focusRef,
}: {
  onSow: (type: FlowerType) => void
  focusRef: RefCallback<HTMLButtonElement>
}) {
  return (
    <section aria-labelledby="seed-title" className="paper grid gap-3 p-4 sm:p-5">
      <h2 id="seed-title" className="text-lg font-semibold">
        Chọn hạt giống
      </h2>
      <p className="text-sm text-muted-foreground">
        Mỗi hạt lớn thành một loài hoa biển. Khi hoa nở, bạn mang được bông hoa sang Khu vườn bí mật.
      </p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
        {FLOWERS.map((flower, index) => (
          <li key={flower.type}>
            <button
              type="button"
              ref={index === 0 ? focusRef : undefined}
              aria-label={`Gieo hạt ${flower.label}`}
              aria-describedby={`seed-${flower.type}`}
              className="grid h-full w-full grid-cols-[auto_1fr] items-center gap-x-3 rounded-xl border-2 border-dashed border-primary/25 bg-card p-2.5 text-left transition-[translate,box-shadow] outline-none hover:-translate-y-0.5 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => onSow(flower.type)}
            >
              <span className="row-span-2 grid size-12 place-items-center rounded-full bg-sky">
                <ReefFlower type={flower.type} className="size-10" />
              </span>
              <span className="font-display leading-tight font-semibold text-heading">{flower.label}</span>
              <span id={`seed-${flower.type}`} className="text-xs leading-snug text-muted-foreground">
                {flower.blurb}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Bảng Kể chuyện duy nhất bên phải (gộp tiến độ 1 thanh + truyện đang diễn ra + bạn trong hũ). */
function StoryPanel({ jar, lighting, lightFill }: { jar: JarState; lighting: boolean; lightFill: number }) {
  const bloomed = jar.stage === BLOOMED
  const progress = careProgress(jar, lightFill)
  const percent = Math.round(progress)
  const story = storyOf(jar, lighting)

  return (
    <section aria-labelledby="care-title" className="paper grid gap-4 p-4 sm:p-5">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="care-title" className="text-lg font-semibold">
            Chăm mầm {jar.species ? labelOf(jar.species) : ''}
          </h2>
          <span className="text-sm font-medium text-muted-foreground">
            {bloomed ? 'Đã nở rực rỡ · 100%' : `Lần chăm ${jar.stage + 1}/${BLOOMED} · ${percent}%`}
          </span>
        </div>
        <progress aria-labelledby="care-title" max={100} value={progress} className="mini-garden-progress" />
      </div>

      {/* Câu chuyện theo chặng & hé lộ bạn mới sắp ghé thăm. */}
      <div className="grid gap-2.5 rounded-2xl border bg-secondary/35 p-4">
        <p className="font-display text-base leading-relaxed font-semibold text-heading">{story.chapter}</p>
        <p className="rounded-xl bg-sky/75 px-3 py-2 text-sm font-medium text-sky-foreground">{story.upcoming}</p>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <p className="text-sm text-muted-foreground">{story.cue}</p>
          {!bloomed && jar.step === 'blow' ? (
            <span className="flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1">
              {Array.from({ length: BUBBLES }, (_, bubble) => (
                <span
                  key={bubble}
                  aria-hidden
                  className={cn(
                    'size-3.5 rounded-full border-2 border-[#79adba] transition-colors',
                    bubble < jar.bubbles && 'bg-[#bfe6ee]',
                  )}
                />
              ))}
              <span className="sr-only">
                Đã thổi {jar.bubbles}/{BUBBLES} bong bóng
              </span>
            </span>
          ) : null}
        </div>
      </div>

      {/* Các người bạn đồng hành trong hành trình câu chuyện. */}
      <div className="grid gap-2">
        <h3 id="friends-title" className="text-sm font-semibold text-heading">
          Bạn đồng hành trong hũ
        </h3>
        <ul aria-labelledby="friends-title" className="grid grid-cols-3 gap-2 text-center text-sm">
          {FRIENDS.map((friend) => {
            const arrived = jar.stage >= friend.stage
            const nextUp = jar.stage + 1 === friend.stage
            return (
              <li
                key={friend.name}
                className={cn(
                  'grid justify-items-center gap-1 rounded-xl border bg-card p-2 transition-colors',
                  nextUp && 'border-dashed border-primary/50 bg-secondary/20',
                  !arrived && !nextUp && 'border-dashed opacity-55 grayscale',
                )}
              >
                <span className={cn('grid h-10 place-items-center', nextUp && 'opacity-70 grayscale-[45%]')}>
                  {friend.art}
                </span>
                <span className="leading-tight font-semibold">{friend.name}</span>
                <span className="text-xs text-muted-foreground">
                  {arrived ? 'Đã dọn tới' : nextUp ? 'Sắp ghé thăm' : friend.when}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

/** SCR-EMP-11: Khu vườn nhỏ, chọn hạt giống và chăm một mầm hoa biển trong hũ (FR-GAME-06). */
export function MiniGardenPage() {
  const navigate = useNavigate()
  const { jar, act } = useJar()
  const [effects, setEffects] = useState(NO_EFFECTS)
  const [message, setMessage] = useState('')
  const [lighting, setLighting] = useState(false)
  const [lightFill, setLightFill] = useState(0)
  const [lampHintIndex, setLampHintIndex] = useState<number | null>(null)
  const card = useRef<HTMLElement>(null)
  const lightTimerRef = useRef<number | null>(null)
  const lightIntervalRef = useRef<number | null>(null)
  // Sau khi gieo, nở hoa hay gieo lại, đưa tiêu điểm tới nút kế tiếp để bàn phím đi tiếp được.
  const focusNext = useRef(false)
  const bloomed = jar.species !== null && jar.stage === BLOOMED

  const clearLightingTimers = useCallback(() => {
    if (lightTimerRef.current !== null) {
      window.clearTimeout(lightTimerRef.current)
      lightTimerRef.current = null
    }
    if (lightIntervalRef.current !== null) {
      window.clearInterval(lightIntervalRef.current)
      lightIntervalRef.current = null
    }
  }, [])

  useEffect(() => clearLightingTimers, [clearLightingTimers])

  // Lâu lâu bóng đèn hiện lời nhắc ở bước bật đèn, và tắt khi bật đèn hoặc chuyển bước.
  useEffect(() => {
    if (!growing(jar) || jar.step !== 'light' || lighting) {
      return
    }
    let hintStep = 0
    let hideTimer: number | null = null
    let cycleInterval: number | null = null

    const showHint = () => {
      setLampHintIndex(hintStep % LAMP_REMINDERS.length)
      hintStep += 1
      if (hideTimer !== null) window.clearTimeout(hideTimer)
      hideTimer = window.setTimeout(() => setLampHintIndex(null), LAMP_HINT_SHOW_MS)
    }

    const firstTimer = window.setTimeout(() => {
      showHint()
      cycleInterval = window.setInterval(showHint, LAMP_HINT_CYCLE_MS)
    }, LAMP_FIRST_HINT_MS)

    return () => {
      window.clearTimeout(firstTimer)
      if (hideTimer !== null) window.clearTimeout(hideTimer)
      if (cycleInterval !== null) window.clearInterval(cycleInterval)
    }
  }, [jar, lighting])

  const bump = (key: Exclude<keyof Effects, 'blowing'>) => setEffects((old) => ({ ...old, [key]: old[key] + 1 }))

  const hold = useHold({
    disabled: !growing(jar) || jar.step !== 'blow',
    onFull: () => {
      const next = act({ type: 'bubble' })
      bump('floated')
      setMessage(
        next.step === 'feed'
          ? 'Đủ 3 lượt bong bóng rồi! Hộp đồ ăn đã xuất hiện bên hũ đó.'
          : `3 bọt khí đợt ${next.bubbles}/${BUBBLES} đã bay lên.`,
      )
    },
    onShort: () => {
      bump('popped')
      setMessage('Giữ lâu hơn một chút nhé')
    },
  })

  /** Gắn vào nút sẽ nhận tiêu điểm. `showJar`: cuộn để thấy cả hũ, không chỉ riêng nút. */
  const focusOnMount =
    (showJar: boolean): RefCallback<HTMLButtonElement> =>
    (node) => {
      if (!node || !focusNext.current) return
      focusNext.current = false
      node.focus({ preventScroll: showJar })
      if (showJar) card.current?.scrollIntoView?.({ block: 'nearest', behavior: motionReduced() ? 'auto' : 'smooth' })
    }

  function sow(species: FlowerType) {
    clearLightingTimers()
    setLighting(false)
    setLightFill(0)
    setLampHintIndex(null)
    act({ type: 'sow', species })
    setEffects(NO_EFFECTS)
    setMessage(`Hạt ${labelOf(species)} đã nằm trong cát.`)
    focusNext.current = true
  }

  function feed(directFromJar = false) {
    if (!directFromJar && hold.swallowClick()) return
    if (!growing(jar) || jar.step !== 'feed') return
    act({ type: 'feed' })
    bump('fed')
    setMessage('Vụn dinh dưỡng đang rơi xuống. Giờ bật đèn ấm nhé!')
  }

  function light(directFromJar = false) {
    if (!directFromJar && hold.swallowClick()) return
    if (lighting || !growing(jar) || jar.step !== 'light') return
    setLampHintIndex(null)
    bump('lit')

    if (motionReduced()) {
      const next = act({ type: 'light' })
      setLightFill(0)
      setMessage(ARRIVALS[next.stage]!)
      if (next.stage === BLOOMED) focusNext.current = true
      return
    }

    setLighting(true)
    setLightFill(0.1)
    setMessage('Đèn đang sưởi ấm cho mầm lớn lên…')

    const stepMs = 100
    let elapsed = 0
    lightIntervalRef.current = window.setInterval(() => {
      elapsed += stepMs
      setLightFill(Math.min(1, 0.1 + 0.9 * (elapsed / LIGHT_MS)))
    }, stepMs)

    lightTimerRef.current = window.setTimeout(() => {
      clearLightingTimers()
      setLighting(false)
      setLightFill(0)
      const next = act({ type: 'light' })
      setMessage(ARRIVALS[next.stage]!)
      if (next.stage === BLOOMED) focusNext.current = true
    }, LIGHT_MS)
  }

  function reset() {
    clearLightingTimers()
    setLighting(false)
    setLightFill(0)
    setLampHintIndex(null)
    act({ type: 'reset' })
    setEffects(NO_EFFECTS)
    setMessage('')
    focusNext.current = true
  }

  function plantInSecretGarden() {
    const species = jar.species
    if (!species) return
    clearLightingTimers()
    act({ type: 'reset' })
    void navigate('/employee/games/secret-garden', { state: { plant: species } })
  }

  const action = ACTIONS[jar.step]
  const activeLampHint =
    growing(jar) && jar.step === 'light' && !lighting && lampHintIndex !== null ? LAMP_REMINDERS[lampHintIndex]! : null

  return (
    <GameShell
      game="MINI_GARDEN"
      title="Khu vườn nhỏ"
      intro="Chọn một hạt giống, chăm mầm qua từng bước và đón những người bạn nhỏ dọn vào hũ."
    >
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <section
          ref={card}
          aria-labelledby="jar-status"
          className="paper scroll-mt-20 scroll-mb-24 overflow-hidden p-0 md:scroll-mb-4"
        >
          <div className="relative bg-[linear-gradient(180deg,#e4f4f3_0%,#c3e5ea_100%)] px-4 pt-6 pb-1">
            <Jar
              jar={jar}
              effects={{ ...effects, blowing: hold.progress }}
              lighting={lighting}
              lampHint={activeLampHint}
              onFeed={() => feed(true)}
              onLight={() => light(true)}
            />
          </div>
          <div className="grid justify-items-center gap-3 p-4 text-center sm:p-5">
            <p id="jar-status" role="status" className="font-display text-lg font-semibold text-heading">
              {stageText(jar)}
            </p>
            {jar.species === null ? (
              <p className="text-sm text-muted-foreground">Chọn một hạt giống để gieo vào hũ.</p>
            ) : bloomed ? (
              <div className="flex flex-wrap justify-center gap-2">
                <Button ref={focusOnMount(true)} className="min-h-11" onClick={plantInSecretGarden}>
                  <Sprout aria-hidden />
                  Trồng sang Khu vườn bí mật
                </Button>
                <Button variant="outline" className="min-h-11" onClick={reset}>
                  Gieo một mầm mới
                </Button>
              </div>
            ) : (
              <>
                <Button
                  ref={focusOnMount(true)}
                  size="lg"
                  disabled={lighting}
                  aria-describedby="mini-garden-hint"
                  className="relative min-w-60 touch-none overflow-hidden select-none"
                  {...(jar.step === 'blow'
                    ? hold.handlers
                    : { onClick: () => (jar.step === 'feed' ? feed(false) : light(false)) })}
                >
                  {jar.step === 'blow' ? (
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 bg-white/30"
                      style={{ width: `${hold.progress * 100}%` }}
                    />
                  ) : null}
                  {action.icon}
                  <span className="relative">{lighting ? 'Đèn đang sưởi ấm…' : action.label}</span>
                </Button>
                <p id="mini-garden-hint" className="text-sm text-muted-foreground">
                  {action.hint}
                </p>
              </>
            )}
            <p role="status" className="min-h-6 text-sm font-medium text-heading">
              {message}
            </p>
          </div>
        </section>

        <div className="grid gap-4">
          {jar.species === null ? (
            <SeedPicker onSow={sow} focusRef={focusOnMount(false)} />
          ) : (
            <StoryPanel jar={jar} lighting={lighting} lightFill={lightFill} />
          )}
        </div>
      </div>
    </GameShell>
  )
}
