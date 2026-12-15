import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { FormField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import { formatDate, vnToday } from '@/lib/format'
import { cn } from 'cn'

import { drawFortune, MOODS, WORRIES, type Fortune, type Quote, type Worry } from './fortune'
import { downloadFortune, stars } from './fortuneCard'
import { GameShell } from './GameShell'
import { lunarAnimal, zodiac } from './lunar'
import { ThayMeo } from './ThayMeo'

const SHAKES = 3
/** Lời Thầy Mèo theo số lần đã lắc (prototype Seahorses). */
const DIALOGUE = [
  'Tập trung nghĩ về điều con muốn hỏi rồi lắc mạnh tay nha!',
  'Lạch cạch! Tín hiệu bắt đầu truyền tới vũ trụ rồi đó!',
  'Sắp rớt ra một que xịn rồi, thêm một cái nữa nào!',
  'Aaa! Quẻ của con đây rồi!',
]
const FIRST_BIRTHDAY = '1900-01-01'

type Info = { name: string; birthday: string; mood: string | null; worry: Worry | null }

/** "Cung Sư Tử · Tuổi Thìn", hoặc rỗng khi chưa nhập ngày sinh hợp lệ. */
function signsOf(birthday: string): string {
  if (birthday < FIRST_BIRTHDAY || birthday > vnToday()) return ''
  return `Cung ${zodiac(birthday)} · Tuổi ${lunarAnimal(birthday)}`
}

/** Nhóm thẻ chọn không bắt buộc: bấm lại thẻ đang chọn để bỏ chọn. */
function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T | null
  onChange: (value: T | null) => void
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(value === option.value ? null : option.value)}
            className={cn(
              'min-h-11 rounded-full border px-4 text-sm font-medium',
              value === option.value ? 'border-primary bg-secondary text-secondary-foreground' : 'hover:bg-accent',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

type MotionPermission = { requestPermission?: () => Promise<'granted' | 'denied'> }

function Shaker({ onDone }: { onDone: () => void }) {
  const [count, setCount] = useState(0)
  const [sensor, setSensor] = useState(false)
  const [note, setNote] = useState('')
  const canSense = typeof window.DeviceMotionEvent !== 'undefined'

  useEffect(() => {
    if (count >= SHAKES) onDone()
  }, [count, onDone])

  useEffect(() => {
    if (!sensor) return
    let last = 0
    function onMotion(event: DeviceMotionEvent) {
      const force = event.accelerationIncludingGravity
      if (!force) return
      const now = Date.now()
      // Đứng yên là khoảng 9,8 m/s²; lắc thật mới vượt 14. Chống rung 650 ms.
      if (Math.hypot(force.x ?? 0, force.y ?? 0, force.z ?? 0) <= 14 || now - last <= 650) return
      last = now
      navigator.vibrate?.(45)
      setCount((value) => value + 1)
    }
    window.addEventListener('devicemotion', onMotion)
    return () => window.removeEventListener('devicemotion', onMotion)
  }, [sensor])

  async function enable() {
    const motion = window.DeviceMotionEvent as unknown as MotionPermission
    try {
      // Safari trên iOS chỉ cho dùng cảm biến sau khi người dùng đồng ý.
      if (motion.requestPermission && (await motion.requestPermission()) !== 'granted') throw new Error()
      setSensor(true)
      setNote('Lắc điện thoại ba lần. Nếu không thấy gì, cứ bấm “Lắc!”.')
    } catch {
      setNote('Cảm biến chưa dùng được ở đây. Bạn bấm “Lắc!” nhé.')
    }
  }

  const done = Math.min(count, SHAKES)
  return (
    <div className="grid justify-items-center gap-3 text-center">
      <h2 className="text-lg font-bold">Bước 2/2 · Lắc ống xăm</h2>
      <ThayMeo shake={count} />
      <p className="max-w-md rounded-2xl bg-sky px-4 py-2 font-display font-semibold text-sky-foreground">
        {DIALOGUE[done]}
      </p>
      <p role="status" aria-label={`Đã lắc ${done} trên ${SHAKES} lần`} className="text-2xl tracking-widest">
        {'●'.repeat(done) + '○'.repeat(SHAKES - done)}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button className="min-h-11 min-w-28" onClick={() => setCount((value) => value + 1)}>
          Lắc!
        </Button>
        {canSense && !sensor ? (
          <Button variant="outline" className="min-h-11" onClick={() => void enable()}>
            Bật lắc thiết bị
          </Button>
        ) : null}
      </div>
      <p className="min-h-6 text-sm text-muted-foreground">{note}</p>
    </div>
  )
}

function ResultCard({ fortune, info, onAgain }: { fortune: Fortune; info: Info; onAgain: () => void }) {
  const card = { ...fortune, date: vnToday(), name: info.name.trim(), signs: signsOf(info.birthday) }
  return (
    <div className="grid justify-items-center gap-4">
      {/* Thẻ quẻ giấy cùng màu ở cả hai chế độ, như tấm thẻ thật. */}
      <article className="grid w-full max-w-md gap-3 rounded-paper border-4 border-[#c99859] bg-[#fff6e2] p-5 text-center text-[#253d44] shadow-paper">
        <p className="font-display text-3xl font-extrabold tracking-wide text-[#a23b5b]">{card.seal}</p>
        <p className="font-semibold">
          Quẻ số {card.number} · {formatDate(card.date)}
        </p>
        {card.name || card.signs ? (
          <p className="text-sm">{[card.name, card.signs].filter(Boolean).join(' · ')}</p>
        ) : null}
        <blockquote className="text-lg font-semibold">{card.quote}</blockquote>
        <dl className="grid grid-cols-2 gap-2 border-t border-[#c99859] pt-3 text-sm">
          <div>
            <dt>Độ may mắn</dt>
            <dd className="font-bold">{card.luck}%</dd>
          </div>
          <div>
            <dt>Khả năng gặp crush</dt>
            <dd className="font-bold" aria-label={`${card.crush} trên 5 sao`}>
              {stars(card.crush)}
            </dd>
          </div>
          <div>
            <dt>Màu may mắn</dt>
            <dd className="font-bold">{card.color}</dd>
          </div>
          <div>
            <dt>Con số may mắn</dt>
            <dd className="font-bold">{card.luckyNumber}</dd>
          </div>
        </dl>
      </article>
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          onClick={() =>
            void downloadFortune(card).catch(() => toast.error('Không tạo được ảnh trên trình duyệt này.'))
          }
        >
          Tải thẻ về
        </Button>
        <Button variant="outline" onClick={onAgain}>
          Gieo lại
        </Button>
      </div>
    </div>
  )
}

function Teller({ quotes }: { quotes: Quote[] }) {
  const [step, setStep] = useState<'intro' | 'form' | 'shake' | 'result'>('intro')
  const [info, setInfo] = useState<Info>({ name: '', birthday: '', mood: null, worry: null })
  const [fortune, setFortune] = useState<Fortune | null>(null)
  const signs = signsOf(info.birthday)

  function draw() {
    setFortune(drawFortune(quotes, info.worry))
    setStep('result')
  }

  return (
    <div className="paper grid gap-4 p-4 sm:p-5">
      {step === 'intro' ? (
        <div className="grid justify-items-center gap-3 text-center">
          <h2 className="text-xl font-bold">Gieo Quẻ</h2>
          <p className="text-muted-foreground">Xin một quẻ cho vui, tin một chút thôi nha.</p>
          <ThayMeo />
          <Button className="min-h-11" onClick={() => setStep('form')}>
            Bắt đầu xin quẻ
          </Button>
        </div>
      ) : null}

      {step === 'form' ? (
        <form
          className="mx-auto grid w-full max-w-xl gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            setStep('shake')
          }}
        >
          <h2 className="text-lg font-bold">Bước 1/2 · Điền thông tin</h2>
          <p className="text-sm text-muted-foreground">Mục nào cũng được bỏ trống. Chỉ dùng trong lượt chơi này.</p>
          <FormField
            label="Tên hiển thị"
            maxLength={32}
            value={info.name}
            onChange={(event) => setInfo({ ...info, name: event.target.value })}
          />
          <FormField
            label="Ngày sinh"
            type="date"
            min={FIRST_BIRTHDAY}
            max={vnToday()}
            value={info.birthday}
            onChange={(event) => setInfo({ ...info, birthday: event.target.value })}
          />
          <p role="status" className="min-h-6 text-sm font-semibold">
            {signs}
          </p>
          <Chips
            label="Hôm nay con thấy sao?"
            options={MOODS.map((mood) => ({ value: mood, label: mood }))}
            value={info.mood}
            onChange={(mood) => setInfo({ ...info, mood })}
          />
          <Chips
            label="Điều con lo nhất lúc này"
            options={WORRIES}
            value={info.worry}
            onChange={(worry) => setInfo({ ...info, worry })}
          />
          <Button type="submit" className="min-h-11">
            Lắc ống xăm
          </Button>
        </form>
      ) : null}

      {step === 'shake' ? <Shaker onDone={draw} /> : null}

      {step === 'result' && fortune ? (
        <ResultCard fortune={fortune} info={info} onAgain={() => setStep('shake')} />
      ) : null}
    </div>
  )
}

/** SCR-EMP-08: Gieo quẻ Thầy Mèo. */
export function FortunePage() {
  const quotes = useQuery({
    queryKey: ['fortune-quotes'],
    queryFn: async () => unwrap(await api.GET('/games/fortune/quotes')).data,
  })
  return (
    <GameShell game="FORTUNE" title="Gieo quẻ Thầy Mèo" intro="Lắc ống xăm để nhận một lời nhắn vui từ Thầy Mèo.">
      {quotes.error ? <FormError>{errorMessage(quotes.error)}</FormError> : null}
      {quotes.data?.length ? <Teller quotes={quotes.data} /> : null}
      {quotes.data?.length === 0 ? <p className="text-muted-foreground">Thầy Mèo chưa có câu nào để phán.</p> : null}
      {quotes.isPending ? (
        <p role="status" className="text-muted-foreground">
          Đang mời Thầy Mèo…
        </p>
      ) : null}
    </GameShell>
  )
}
