import { useQuery } from '@tanstack/react-query'
import { Sparkles, Volume2, VolumeX } from 'lucide-react'
import { type CSSProperties, useCallback, useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { FormField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import { formatDate, vnToday } from '@/lib/format'
import { useMotionReduced } from '@/lib/motion'
import { cn } from 'cn'

import {
  drawFortune,
  LUCKY_COLOR_HEX,
  MOODS,
  moodTipFor,
  PET_CAT_LINES,
  SEAL_TITLES,
  WORRIES,
  worryMetaFor,
  WORRY_REACTIONS,
  type Fortune,
  type Quote,
  type Worry,
} from './fortune'
import { downloadFortune, stars } from './fortuneCard'
import { FortuneCatBust, FortuneCloudWave, FortuneRoundSeal, FortuneWoodStick } from './FortuneCardArt'
import { playDrawSound, playMeowSound, playShakeSound, playStampSound } from './fortuneSound'
import { GameShell } from './GameShell'
import { lunarAnimal, zodiac } from './lunar'
import { ThayMeo, type ThayMeoStage } from './ThayMeo'

const SHAKES = 3
const REVEAL_DELAY_MS = 1100
/** Lời Thầy Mèo theo số lần đã lắc (FR-GAME-03). */
const DIALOGUE = [
  'Tập trung nghĩ về điều con muốn hỏi rồi lắc mạnh tay nha!',
  'Lạch cạch! Tín hiệu bắt đầu truyền tới vũ trụ rồi đó!',
  'Sắp rớt ra một que xịn rồi, thêm một cái nữa nào!',
  'Aaa! Quẻ của con đây rồi!',
]
const FIRST_BIRTHDAY = '1900-01-01'

type Info = { name: string; birthday: string; mood: string | null; worry: Worry | null }
type SessionDraw = { id: number; fortune: Fortune; worry: Worry | null; mood: string | null }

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
    <fieldset className="grid gap-1.5">
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(value === option.value ? null : option.value)}
            className={cn(
              'min-h-9 rounded-full border px-3.5 text-sm font-medium transition-colors',
              value === option.value
                ? 'border-primary bg-secondary text-secondary-foreground shadow-[0_2px_0_0_var(--border)]'
                : 'bg-card hover:bg-accent',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function ShakeSticksMeter({ done }: { done: number }) {
  return (
    <div
      role="status"
      aria-label={`Đã lắc ${done} trên ${SHAKES} lần`}
      className="flex items-center justify-center gap-3 py-0.5"
    >
      {Array.from({ length: SHAKES }, (_, index) => {
        const lit = index < done
        return (
          <span
            key={index}
            aria-hidden
            className={cn(
              'flex h-9 w-5 items-center justify-center rounded-full border-2 transition-all duration-300 motion-reduce:transition-none',
              lit
                ? 'scale-110 border-[#b57d2b] bg-[#f7d983] text-[#6e3532] shadow-sm'
                : 'border-border bg-muted/60 text-muted-foreground',
            )}
          >
            <span className={cn('h-1.5 w-2 rounded-sm', lit ? 'bg-[#a23b5b]' : 'bg-border')} />
          </span>
        )
      })}
    </div>
  )
}

function ResultCard({
  fortune,
  info,
  history,
  onSelectHistory,
  onAgain,
  onEditInfo,
}: {
  fortune: Fortune
  info: Info
  history: SessionDraw[]
  onSelectHistory: (item: SessionDraw) => void
  onAgain: () => void
  onEditInfo: () => void
}) {
  const activeDraw = history.find((item) => item.fortune === fortune)
  const displayWorry = activeDraw ? activeDraw.worry : info.worry
  const displayMood = activeDraw ? activeDraw.mood : info.mood
  const meta = worryMetaFor(displayWorry)
  const card = {
    ...fortune,
    date: vnToday(),
    name: info.name.trim(),
    signs: signsOf(info.birthday),
    worry: displayWorry,
  }
  const playerIdentity = [card.name, card.signs].filter(Boolean).join(' · ')
  const swatch = LUCKY_COLOR_HEX[card.color]
  const tip = moodTipFor(displayMood)

  return (
    <div className="grid justify-items-center gap-4">
      {/* Thẻ kết quả kiểu Seahorses (FR-GAME-03): giữ sắc giấy sáng ở cả hai chế độ. */}
      <section
        key={`${card.number}-${card.luck}-${card.quote}`}
        aria-label={`Quẻ số ${card.number}, ${card.seal}`}
        style={{ '--fortune-paper': meta.paper } as CSSProperties}
        className="fortune-reading motion-safe:animate-fortune-card-open"
      >
        <FortuneCloudWave className="absolute top-1 left-2 -z-10 w-[130px] opacity-48" />
        <FortuneCloudWave className="absolute right-2 bottom-2 -z-10 w-[130px] rotate-180 opacity-48" />

        <div className="fortune-reading-grid">
          <figure className="fortune-wood motion-safe:animate-fortune-wood-arrive">
            <FortuneWoodStick number={card.number} seal={card.seal} woodTag={meta.woodTag} />
          </figure>

          <div className="grid min-w-0 gap-2.5 text-left">
            <div className="fortune-banner">
              <div className="grid min-w-0 gap-2">
                <div className="flex flex-wrap gap-1.5 text-[13px] font-semibold text-[#1f5e7b]">
                  <span className="rounded-2xl bg-[#fff7dd] px-2.5 py-1">
                    Quẻ số {card.number} · {formatDate(card.date)}
                  </span>
                  {playerIdentity ? (
                    <span className="rounded-2xl bg-[#dcece7] px-2.5 py-1">{playerIdentity}</span>
                  ) : null}
                  {displayWorry ? (
                    <span className="rounded-2xl bg-[#dcece7] px-2.5 py-1">Chủ đề: {meta.label}</span>
                  ) : null}
                  {displayMood ? <span className="rounded-2xl bg-[#ffe0d5] px-2.5 py-1">{displayMood}</span> : null}
                </div>
                <h2 className="font-display text-[clamp(1.35rem,2.6vw,1.75rem)] leading-[1.14] font-extrabold text-[#1f5e7b] [overflow-wrap:anywhere]">
                  <span aria-hidden>{meta.icon}</span> Quẻ {SEAL_TITLES[card.seal]}
                </h2>
              </div>
              <FortuneCatBust />
            </div>

            <blockquote className="fortune-quote text-base leading-relaxed font-semibold sm:text-[17px]">
              {card.quote}
            </blockquote>

            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div className="min-w-0 rounded-[14px] bg-[#e3ede6] px-3 py-2.5">
                <dt className="text-xs font-bold text-[#1f5e7b]">Độ may mắn</dt>
                <dd className="mt-1 flex items-center gap-2 font-bold text-[#1f5e7b]">
                  <span>{card.luck}%</span>
                  <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#c6dbd0]">
                    <span className="block h-full rounded-full bg-[#1f5e7b]" style={{ width: `${card.luck}%` }} />
                  </span>
                </dd>
              </div>
              <div className="min-w-0 rounded-[14px] bg-[#fae3d7] px-3 py-2.5">
                <dt className="text-xs font-bold text-[#1f5e7b]">Khả năng gặp crush</dt>
                <dd className="mt-1 font-bold tracking-wide text-[#a23b5b]" aria-label={`${card.crush} trên 5 sao`}>
                  {stars(card.crush)}
                </dd>
              </div>
              <div className="min-w-0 rounded-[14px] bg-[#fae3d7] px-3 py-2.5">
                <dt className="text-xs font-bold text-[#1f5e7b]">Màu may mắn</dt>
                <dd className="mt-1 flex items-center gap-1.5 font-bold text-[#1f5e7b]">
                  {swatch ? (
                    <span
                      aria-hidden
                      className="inline-block size-3.5 shrink-0 rounded-full border border-[#8b6844]"
                      style={{ backgroundColor: swatch }}
                    />
                  ) : null}
                  <span>{card.color}</span>
                </dd>
              </div>
              <div className="min-w-0 rounded-[14px] bg-[#e3ede6] px-3 py-2.5">
                <dt className="text-xs font-bold text-[#1f5e7b]">Con số may mắn</dt>
                <dd className="mt-1 font-bold text-[#1f5e7b]">{card.luckyNumber}</dd>
              </div>
            </dl>

            <div className="fortune-bottom">
              <div className="rounded-[15px] bg-[#f9e2a2] px-3.5 py-3 text-sm leading-relaxed text-[#1f5e7b]">
                <strong className="mb-0.5 block font-bold">💡 Lời nhắn từ Thầy Mèo</strong>
                <span>{tip}</span>
              </div>
              <div className="fortune-seal">
                <FortuneRoundSeal />
              </div>
            </div>

            <div className="mt-1.5 flex flex-wrap gap-2">
              <Button
                className="rounded-full bg-[#1f5e7b] px-5 text-white hover:bg-[#17485d]"
                onClick={() =>
                  void downloadFortune(card).catch(() => toast.error('Không tạo được ảnh trên trình duyệt này.'))
                }
              >
                Tải thẻ về
              </Button>
              <Button
                variant="outline"
                className="rounded-full border-[#76939a] bg-[#fffaf0] px-4 text-[#1f5e7b] hover:bg-[#eef4f1] hover:text-[#1f5e7b]"
                onClick={onAgain}
              >
                Gieo lại
              </Button>
              <Button
                variant="outline"
                className="rounded-full border-[#76939a] bg-[#fffaf0] px-4 text-[#1f5e7b] hover:bg-[#eef4f1] hover:text-[#1f5e7b]"
                onClick={onEditInfo}
              >
                Đổi thông tin
              </Button>
            </div>
          </div>
        </div>
      </section>

      {history.length > 1 ? (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs">
          <span className="font-semibold text-muted-foreground">Các quẻ vừa xin trong phiên ({history.length}):</span>
          {history.map((item) => {
            const selected = item.fortune === fortune
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectHistory(item)}
                className={cn(
                  'rounded-full border px-3 py-1 font-semibold transition-colors',
                  selected ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-accent',
                )}
              >
                Quẻ {item.fortune.number} · {item.fortune.seal}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

type MotionPermission = { requestPermission?: () => Promise<'granted' | 'denied'> }

function formSpeechText({ petLine, info, signs }: { petLine: string | null; info: Info; signs: string }): string {
  if (petLine) return petLine
  if (info.worry) return WORRY_REACTIONS[info.worry]
  if (info.mood) return moodTipFor(info.mood)
  if (signs) {
    const who = info.name.trim() ? `${info.name.trim()} (${signs})` : `người thuộc ${signs}`
    return `À, Thầy nhận ra ${who} rồi nha! Chọn thêm tâm trạng hoặc nỗi lo bên cạnh nhé.`
  }
  return 'Thầy đang lắng nghe điều con muốn hỏi đây. Bỏ trống mục nào cũng được nha!'
}

function SoundToggle({ soundOn, onToggle, className }: { soundOn: boolean; onToggle: () => void; className?: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-pressed={soundOn}
      onClick={onToggle}
      className={cn('h-8 gap-1.5 rounded-full px-3 text-xs', className)}
    >
      {soundOn ? <Volume2 className="size-3.5" aria-hidden /> : <VolumeX className="size-3.5" aria-hidden />}
      {soundOn ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}
    </Button>
  )
}

function Teller({ quotes }: { quotes: Quote[] }) {
  const headingId = useId()
  const reducedMotion = useMotionReduced()
  const [step, setStep] = useState<ThayMeoStage>('intro')
  const [info, setInfo] = useState<Info>({ name: '', birthday: '', mood: null, worry: null })
  const [shakes, setShakes] = useState(0)
  const [sensor, setSensor] = useState(false)
  const [sensorNote, setSensorNote] = useState('')
  const [fortune, setFortune] = useState<Fortune | null>(null)
  const [history, setHistory] = useState<SessionDraw[]>([])
  const [soundOn, setSoundOn] = useState(true)
  const [petTick, setPetTick] = useState(0)
  const [petLine, setPetLine] = useState<string | null>(null)

  const revealTimerRef = useRef<number | null>(null)
  const drawCounterRef = useRef(0)
  const lastMotionRef = useRef(0)
  const canSense = typeof window.DeviceMotionEvent !== 'undefined'
  const signs = signsOf(info.birthday)

  const clearRevealTimer = useCallback(() => {
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current)
      revealTimerRef.current = null
    }
  }, [])

  useEffect(() => clearRevealTimer, [clearRevealTimer])

  const finishDraw = useCallback(
    (drawn: Fortune) => {
      clearRevealTimer()
      setStep('result')
      if (soundOn) playStampSound(drawn.seal === 'ĐẠI CÁT')
    },
    [clearRevealTimer, soundOn],
  )

  const advanceShake = useCallback(() => {
    if (step !== 'shake') return
    setPetLine(null)
    const next = shakes + 1
    if (next < SHAKES) {
      setShakes(next)
      if (soundOn) playShakeSound(next)
      return
    }

    const drawn = drawFortune(quotes, info.worry)
    drawCounterRef.current += 1
    setShakes(SHAKES)
    setFortune(drawn)
    setHistory((current) =>
      [{ id: drawCounterRef.current, fortune: drawn, worry: info.worry, mood: info.mood }, ...current].slice(0, 6),
    )

    if (reducedMotion) {
      finishDraw(drawn)
      return
    }

    if (soundOn) playDrawSound()
    setStep('revealing')
    revealTimerRef.current = window.setTimeout(() => {
      revealTimerRef.current = null
      finishDraw(drawn)
    }, REVEAL_DELAY_MS)
  }, [finishDraw, info.mood, info.worry, quotes, reducedMotion, shakes, soundOn, step])

  useEffect(() => {
    if (!sensor || step !== 'shake') return
    function onMotion(event: DeviceMotionEvent) {
      const force = event.accelerationIncludingGravity
      if (!force) return
      const now = Date.now()
      // Đứng yên là khoảng 9,8 m/s²; lắc thật mới vượt 14. Chống rung 650 ms.
      if (Math.hypot(force.x ?? 0, force.y ?? 0, force.z ?? 0) <= 14 || now - lastMotionRef.current <= 650) return
      lastMotionRef.current = now
      navigator.vibrate?.(45)
      advanceShake()
    }
    window.addEventListener('devicemotion', onMotion)
    return () => window.removeEventListener('devicemotion', onMotion)
  }, [advanceShake, sensor, step])

  async function enableSensor() {
    const motion = window.DeviceMotionEvent as unknown as MotionPermission
    try {
      // Safari trên iOS chỉ cho dùng cảm biến sau khi người dùng đồng ý.
      if (motion.requestPermission && (await motion.requestPermission()) !== 'granted') throw new Error()
      setSensor(true)
      setSensorNote('Lắc điện thoại ba lần. Nếu không thấy gì, cứ bấm “Lắc!”.')
    } catch {
      setSensorNote('Cảm biến chưa dùng được ở đây. Bạn bấm “Lắc!” nhé.')
    }
  }

  function startShakeStep() {
    clearRevealTimer()
    setShakes(0)
    setSensorNote('')
    setPetLine(null)
    setStep('shake')
  }

  function handlePetCat() {
    if (soundOn) playMeowSound()
    setPetTick((value) => value + 1)
    setPetLine(PET_CAT_LINES[petTick % PET_CAT_LINES.length]!)
  }

  const done = Math.min(shakes, SHAKES)
  const shakeLine =
    petLine ??
    (step === 'revealing'
      ? `Aaa! Que xịn số ${fortune?.number ?? ''} đang bật ra kìa!`
      : DIALOGUE[Math.min(shakes, SHAKES)]!)

  return (
    <div className="paper relative grid gap-3 p-4 sm:p-5">
      {step !== 'form' ? (
        <div className={cn('flex justify-end', step !== 'result' && 'sm:absolute sm:top-4 sm:right-4 sm:z-10')}>
          <SoundToggle soundOn={soundOn} onToggle={() => setSoundOn((value) => !value)} />
        </div>
      ) : null}

      {/* Trang 1: 1 cột căn giữa, bỏ 3 dòng hướng dẫn, Thầy Mèo cỡ lớn kín khung. */}
      {step === 'intro' ? (
        <section aria-labelledby={headingId} className="grid justify-items-center gap-3 text-center">
          <h2 id={headingId} className="sr-only">
            Gieo Quẻ Thầy Mèo
          </h2>
          <p className="text-muted-foreground">Xin một quẻ cho vui, tin một chút thôi nha.</p>
          <ThayMeo stage="intro" petTick={petTick} onPetCat={handlePetCat} className="max-w-3xl" />
          {petLine ? (
            <p className="max-w-md rounded-2xl bg-sky px-4 py-1.5 font-display text-sm font-semibold text-sky-foreground">
              {petLine}
            </p>
          ) : null}
          <Button
            className="min-h-11 px-7"
            onClick={() => {
              setPetLine(null)
              setStep('form')
            }}
          >
            Bắt đầu xin quẻ
          </Button>
        </section>
      ) : null}

      {/* Trang 2: 2 cột cân chiều cao, gọn trong 1 màn hình không trống dưới Thầy Mèo. */}
      {step === 'form' ? (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] md:items-stretch">
          <form
            className="grid content-between gap-3 rounded-2xl border bg-secondary/25 p-4"
            onSubmit={(event) => {
              event.preventDefault()
              startShakeStep()
            }}
          >
            <div className="grid gap-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="grid gap-0.5">
                  <h2 className="text-lg font-bold">Bước 1/2 · Điền thông tin</h2>
                  <p className="text-xs text-muted-foreground">
                    Mục nào cũng được bỏ trống. Chỉ dùng trong lượt chơi này.
                  </p>
                </div>
                <SoundToggle soundOn={soundOn} onToggle={() => setSoundOn((value) => !value)} className="shrink-0" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField
                  label="Tên hiển thị"
                  maxLength={32}
                  value={info.name}
                  onChange={(event) => {
                    setPetLine(null)
                    setInfo({ ...info, name: event.target.value })
                  }}
                />
                <FormField
                  label="Ngày sinh"
                  type="date"
                  min={FIRST_BIRTHDAY}
                  max={vnToday()}
                  value={info.birthday}
                  onChange={(event) => {
                    setPetLine(null)
                    setInfo({ ...info, birthday: event.target.value })
                  }}
                />
              </div>
              <p role="status" className="min-h-5 text-sm font-semibold text-primary">
                {signs}
              </p>
              <Chips
                label="Hôm nay con thấy sao?"
                options={MOODS.map((mood) => ({ value: mood, label: mood }))}
                value={info.mood}
                onChange={(mood) => {
                  setPetLine(null)
                  setInfo({ ...info, mood })
                }}
              />
              <Chips
                label="Điều con lo nhất lúc này"
                options={WORRIES}
                value={info.worry}
                onChange={(worry) => {
                  setPetLine(null)
                  setInfo({ ...info, worry })
                }}
              />
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="submit" className="min-h-11 flex-1 sm:flex-none">
                Lắc ống xăm
              </Button>
              <Button type="button" variant="ghost" className="min-h-11" onClick={() => setStep('intro')}>
                Quay lại
              </Button>
            </div>
          </form>

          <aside className="flex flex-col justify-between gap-3 rounded-2xl border bg-secondary/25 p-3.5">
            <ThayMeo
              stage="form"
              mood={info.mood}
              worry={info.worry}
              petTick={petTick}
              onPetCat={handlePetCat}
              className="my-auto"
            />
            <div className="rounded-2xl bg-sky px-4 py-2.5 text-sky-foreground">
              <p className="font-display text-sm font-semibold leading-snug">
                {formSpeechText({ petLine, info, signs })}
              </p>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Trang 3: 1 cột chính giữa như trước, phóng rộng cảnh Thầy Mèo & giữ pha cao trào 1,1s. */}
      {step === 'shake' || step === 'revealing' ? (
        <div className="grid justify-items-center gap-3 text-center">
          <h2 className="text-lg font-bold">Bước 2/2 · Lắc ống xăm</h2>
          <ThayMeo
            stage={step}
            shake={shakes}
            mood={info.mood}
            worry={info.worry}
            fortuneNumber={fortune?.number}
            petTick={petTick}
            onShakeCup={step === 'shake' ? advanceShake : undefined}
            onPetCat={handlePetCat}
            className="max-w-[700px]"
          />
          <p className="max-w-lg rounded-2xl bg-sky px-4 py-2 font-display font-semibold text-sky-foreground">
            {shakeLine}
          </p>
          <ShakeSticksMeter done={done} />
          {step === 'shake' ? (
            <>
              <div className="flex flex-wrap justify-center gap-2">
                <Button className="min-h-11 min-w-28" onClick={advanceShake}>
                  Lắc!
                </Button>
                {canSense && !sensor ? (
                  <Button variant="outline" className="min-h-11" onClick={() => void enableSensor()}>
                    Bật lắc thiết bị
                  </Button>
                ) : null}
              </div>
              <p className="min-h-5 text-xs text-muted-foreground">
                {sensorNote || 'Bạn cũng có thể chạm hoặc kéo trực tiếp ống xăm ở trên.'}
              </p>
            </>
          ) : (
            <div className="grid justify-items-center gap-2">
              <p
                role="status"
                className="inline-flex items-center gap-1.5 font-display text-base font-bold text-destructive"
              >
                <Sparkles className="size-4" aria-hidden />
                Que xịn đang bật ra…
              </p>
              {fortune ? (
                <Button size="sm" variant="outline" onClick={() => finishDraw(fortune)}>
                  Mở thẻ ngay
                </Button>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      {/* Trang 4: Thẻ kết quả nằm chính giữa, các thành phần khác ẩn đi như ban đầu. */}
      {step === 'result' && fortune ? (
        <ResultCard
          fortune={fortune}
          info={info}
          history={history}
          onSelectHistory={(item) => setFortune(item.fortune)}
          onAgain={startShakeStep}
          onEditInfo={() => setStep('form')}
        />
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
