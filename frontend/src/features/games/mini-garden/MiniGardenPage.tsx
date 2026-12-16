import { useQuery } from '@tanstack/react-query'
import { Check, Lamp, Sparkles, Sprout, Wind } from 'lucide-react'
import { useRef, useState, type ReactNode, type RefCallback } from 'react'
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
  EMPTY,
  growing,
  parseJar,
  reduce,
  type Action,
  type Jar as JarState,
  type Step,
} from './state'
import { useHold } from './useHold'

const STORAGE = 'mini-garden'
const NO_EFFECTS: Effects = { blowing: 0, floated: 0, popped: 0, fed: 0, lit: 0 }

const STEPS: { step: Step; title: string; hint: string }[] = [
  { step: 'blow', title: 'Thổi bong bóng', hint: 'Giữ nút tới khi bong bóng đầy rồi thả tay, đủ 3 bong bóng.' },
  { step: 'feed', title: 'Rắc dinh dưỡng', hint: 'Một nhúm vụn dinh dưỡng cho mầm khỏe.' },
  { step: 'light', title: 'Bật đèn ấm', hint: 'Ánh đèn ấm giúp mầm lớn thêm một chút.' },
]

const ACTIONS: Record<Step, { label: string; hint: string; icon: ReactNode }> = {
  blow: {
    label: 'Giữ để thổi bong bóng',
    hint: 'Giữ nút tới khi bong bóng đầy rồi thả tay. Dùng bàn phím thì nhấn Enter.',
    icon: <Wind aria-hidden />,
  },
  feed: {
    label: 'Rắc dinh dưỡng',
    hint: 'Mầm đã no bong bóng. Rắc một nhúm dinh dưỡng nhé.',
    icon: <Sparkles aria-hidden />,
  },
  light: { label: 'Bật đèn ấm', hint: 'Bật đèn ấm để mầm lớn lên.', icon: <Lamp aria-hidden /> },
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

function CarePanel({ jar }: { jar: JarState }) {
  const bloomed = jar.stage === BLOOMED
  const currentIndex = STEPS.findIndex((item) => item.step === jar.step)
  return (
    <section aria-labelledby="care-title" className="paper grid gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="care-title" className="text-lg font-semibold">
          Chăm mầm {jar.species ? labelOf(jar.species) : ''}
        </h2>
        <span className="text-sm text-muted-foreground">
          {bloomed ? 'Đã nở rực rỡ' : `Lần chăm ${jar.stage + 1}/${BLOOMED}`}
        </span>
      </div>
      <div aria-hidden className="grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            className={cn('h-2 rounded-full bg-muted transition-colors', index < jar.stage && 'bg-primary')}
          />
        ))}
      </div>
      <ol aria-label="Các bước chăm mầm" className="grid gap-2">
        {STEPS.map((item, index) => {
          const done = bloomed || index < currentIndex
          const active = !bloomed && index === currentIndex
          return (
            <li
              key={item.step}
              aria-current={active ? 'step' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-xl border p-3 transition-colors',
                active ? 'border-primary bg-secondary text-secondary-foreground' : 'bg-card',
                done && 'opacity-70',
              )}
            >
              <span
                className={cn(
                  'grid size-8 shrink-0 place-items-center rounded-full border-2 font-display font-semibold',
                  done ? 'border-primary bg-primary text-primary-foreground' : 'border-primary/40',
                )}
              >
                {done ? <Check aria-hidden className="size-4" /> : index + 1}
                {done ? <span className="sr-only">Đã xong:</span> : null}
              </span>
              <span className="grid flex-1 gap-0.5">
                <span className="font-semibold">{item.title}</span>
                <span className="text-sm text-muted-foreground">{item.hint}</span>
              </span>
              {item.step === 'blow' && !bloomed ? (
                <span className="flex gap-1">
                  {Array.from({ length: BUBBLES }, (_, bubble) => (
                    <span
                      key={bubble}
                      aria-hidden
                      className={cn(
                        'size-3.5 rounded-full border-2 border-[#79adba] transition-colors',
                        (done || bubble < jar.bubbles) && 'bg-[#bfe6ee]',
                      )}
                    />
                  ))}
                  <span className="sr-only">
                    Đã thổi {done ? BUBBLES : jar.bubbles}/{BUBBLES} bong bóng
                  </span>
                </span>
              ) : null}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function Friends({ stage }: { stage: number }) {
  return (
    <section aria-labelledby="friends-title" className="paper grid gap-3 p-4 sm:p-5">
      <h2 id="friends-title" className="text-lg font-semibold">
        Bạn trong hũ
      </h2>
      <ul className="grid grid-cols-3 gap-2 text-center text-sm">
        {FRIENDS.map((friend) => {
          const arrived = stage >= friend.stage
          return (
            <li
              key={friend.name}
              className={cn(
                'grid justify-items-center gap-1 rounded-xl border bg-card p-2',
                !arrived && 'border-dashed opacity-55 grayscale',
              )}
            >
              <span className="grid h-10 place-items-center">{friend.art}</span>
              <span className="font-semibold leading-tight">{friend.name}</span>
              <span className="text-xs text-muted-foreground">{arrived ? 'Đã dọn tới' : friend.when}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** SCR-EMP-11: Khu vườn nhỏ, chọn hạt giống và chăm một mầm hoa biển trong hũ (FR-GAME-06). */
export function MiniGardenPage() {
  const navigate = useNavigate()
  const { jar, act } = useJar()
  const [effects, setEffects] = useState(NO_EFFECTS)
  const [message, setMessage] = useState('')
  const card = useRef<HTMLElement>(null)
  // Sau khi gieo, nở hoa hay gieo lại, đưa tiêu điểm tới nút kế tiếp để bàn phím đi tiếp được.
  const focusNext = useRef(false)
  const bloomed = jar.species !== null && jar.stage === BLOOMED

  const bump = (key: Exclude<keyof Effects, 'blowing'>) => setEffects((old) => ({ ...old, [key]: old[key] + 1 }))

  const hold = useHold({
    disabled: !growing(jar) || jar.step !== 'blow',
    onFull: () => {
      const next = act({ type: 'bubble' })
      bump('floated')
      setMessage(
        next.step === 'feed'
          ? 'Đủ 3 bong bóng rồi! Giờ rắc dinh dưỡng nhé.'
          : `Bong bóng ${next.bubbles}/${BUBBLES} đã bay lên.`,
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
    act({ type: 'sow', species })
    setEffects(NO_EFFECTS)
    setMessage(`Hạt ${labelOf(species)} đã nằm trong cát.`)
    focusNext.current = true
  }

  function feed() {
    if (hold.swallowClick()) return
    act({ type: 'feed' })
    bump('fed')
    setMessage('Vụn dinh dưỡng đang rơi xuống. Giờ bật đèn ấm nhé!')
  }

  function light() {
    if (hold.swallowClick()) return
    const next = act({ type: 'light' })
    bump('lit')
    setMessage(ARRIVALS[next.stage]!)
    if (next.stage === BLOOMED) focusNext.current = true
  }

  function reset() {
    act({ type: 'reset' })
    setEffects(NO_EFFECTS)
    setMessage('')
    focusNext.current = true
  }

  function plantInSecretGarden() {
    const species = jar.species
    if (!species) return
    act({ type: 'reset' })
    void navigate('/employee/games/secret-garden', { state: { plant: species } })
  }

  const action = ACTIONS[jar.step]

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
            <Jar jar={jar} effects={{ ...effects, blowing: hold.progress }} />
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
                  aria-describedby="mini-garden-hint"
                  className="relative min-w-60 touch-none overflow-hidden select-none"
                  {...(jar.step === 'blow' ? hold.handlers : { onClick: jar.step === 'feed' ? feed : light })}
                >
                  {jar.step === 'blow' ? (
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 bg-white/30"
                      style={{ width: `${hold.progress * 100}%` }}
                    />
                  ) : null}
                  {action.icon}
                  <span className="relative">{action.label}</span>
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
            <>
              <CarePanel jar={jar} />
              <Friends stage={jar.stage} />
            </>
          )}
        </div>
      </div>
    </GameShell>
  )
}
