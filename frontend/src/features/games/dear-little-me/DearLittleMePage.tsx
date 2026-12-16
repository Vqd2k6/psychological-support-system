import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Eye, ImagePlus, Palette, RotateCcw, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ApiError, errorMessage } from '@/lib/api/errors'
import { cn } from 'cn'

import { GameShell } from '../GameShell'
import { ConsentDialog } from './ConsentDialog'
import { DecorEditor, type PostcardBase } from './DecorEditor'
import { StickerDisplay } from './Decoration'
import { TAPE_CHOICES, defaultDecor, tapeBackground, type Decor, type Tape } from './decor'
import { savePostcard } from './postcard'
import { PostcardPreview, type PostcardDraft } from './PostcardPreview'
import {
  ACCEPT_ATTRIBUTE,
  dlmKeys,
  generateChildPhoto,
  giveConsent,
  photoProblem,
  quotaQuery,
  withdrawConsent,
} from './queries'

const MAX_MESSAGE = 600
const DELETED_NOTICE = 'Ảnh của bạn được tự động xóa khỏi máy chủ tối đa sau 15 phút.'

export function DearLittleMePage() {
  return (
    <GameShell game="DEAR_LITTLE_ME" title="Dear Little Me" intro="Gửi vài dòng cho em của ngày bé.">
      <Album />
    </GameShell>
  )
}

/** Một ô chọn ảnh: nút bấm mở hộp chọn tệp ẩn; ảnh chỉ đọc trong trình duyệt. */
function PhotoPicker({
  label,
  onPick,
  children,
  disabled,
}: {
  label: string
  onPick: (file: File) => void
  children: ReactNode
  disabled?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={ACCEPT_ATTRIBUTE}
        aria-label={label}
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) onPick(file)
        }}
      />
      <Button variant="outline" className="min-h-11" disabled={disabled} onClick={() => input.current?.click()}>
        <ImagePlus aria-hidden />
        {children}
      </Button>
    </>
  )
}

function Polaroid({ src, caption, tilt, tape }: { src: string | null; caption: string; tilt: string; tape: Tape }) {
  return (
    <figure
      className={cn(
        'relative mx-auto w-full max-w-72 bg-[#fffdf8] p-3 pb-2 shadow-[3px_4px_0_#bfae8d,6px_7px_0_#dcc8a5]',
        tilt,
      )}
    >
      {tape === 'none' ? null : (
        // Băng keo giấy sọc, màu theo lựa chọn ở phần Hoàn thiện.
        <span
          aria-hidden
          className="absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 -rotate-3"
          style={{ background: tapeBackground(tape) }}
        />
      )}
      {src ? (
        <img src={src} alt={caption} className="aspect-square w-full object-cover" />
      ) : (
        <div className="grid aspect-square w-full place-items-center bg-[#dfeddd] p-4 text-center text-sm text-[#3f5a5e]">
          Chưa có ảnh
        </div>
      )}
      <figcaption className="pt-2 text-center font-hand text-2xl text-[#23434f]">{caption}</figcaption>
    </figure>
  )
}

/** Một dòng tóm tắt trang trí đang dùng, hiện dưới các nút Hoàn thiện. */
function decorSummary(decor: Decor): string {
  const tape = TAPE_CHOICES.find((choice) => choice.value === decor.tape)?.label ?? ''
  if (decor.stickers.length === 0 && decor.tape === 'none')
    return 'Chưa trang trí. Bấm "Trang trí" để dán sticker và băng keo.'
  return `Đang dùng ${decor.stickers.length} sticker, băng keo ${decor.tape === 'none' ? 'không dán' : tape}.`
}

function Album() {
  const queryClient = useQueryClient()
  const { data: quota, error: quotaError } = useQuery(quotaQuery)
  const [now, setNow] = useState<{ url: string; file: File } | null>(null)
  const [child, setChild] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [decor, setDecor] = useState<Decor>(defaultDecor)
  const [draft, setDraft] = useState<PostcardDraft | null>(null)
  // Ảnh và lời nhắn lúc mở cửa sổ trang trí; giữ nguyên object để nền bưu thiếp không vẽ lại liên tục.
  const [editing, setEditing] = useState<PostcardBase | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [consentOpen, setConsentOpen] = useState(false)
  const [declined, setDeclined] = useState(false)
  const [progress, setProgress] = useState(0)
  const controller = useRef<AbortController | null>(null)
  // Mọi blob: URL đã tạo, để thu hồi khi thay ảnh, làm lại hay rời trang.
  const urls = useRef(new Set<string>())
  const photos = { child, now: now?.url ?? null }

  const track = (blob: Blob) => {
    const url = URL.createObjectURL(blob)
    urls.current.add(url)
    return url
  }
  const release = (url: string | null | undefined) => {
    if (!url) return
    URL.revokeObjectURL(url)
    urls.current.delete(url)
  }

  useEffect(() => {
    const created = urls.current
    return () => {
      controller.current?.abort()
      for (const url of created) URL.revokeObjectURL(url)
    }
  }, [])

  const refreshQuota = () => queryClient.invalidateQueries({ queryKey: dlmKeys.quota })

  const generate = useMutation({
    onMutate: () => setProgress(5),
    mutationFn: async (file: File) => {
      controller.current = new AbortController()
      return generateChildPhoto(file, controller.current.signal)
    },
    onSuccess: (blob) => {
      setChild((old) => {
        release(old)
        return track(blob)
      })
    },
    onError: (error) => {
      if (error instanceof DOMException && error.name === 'AbortError') {
        toast('Đã hủy tạo ảnh.')
        return
      }
      if (error instanceof ApiError && error.code === 'ERR-GAME-001') setConsentOpen(true)
    },
    onSettled: async () => {
      controller.current = null
      await refreshQuota()
    },
  })

  const consent = useMutation({
    mutationFn: async () => giveConsent(quota?.consentVersion ?? 'v1'),
    onSuccess: async () => {
      setConsentOpen(false)
      await refreshQuota()
      if (now) generate.mutate(now.file)
    },
  })

  const withdraw = useMutation({
    mutationFn: withdrawConsent,
    onSuccess: async () => {
      toast.success('Đã rút lại đồng ý xử lý ảnh.')
      await refreshQuota()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const postcard = useMutation({
    mutationFn: () => savePostcard(photos, message, decor),
    onSuccess: () => toast.success('Đã lưu bưu thiếp dear-little-me.png.'),
  })

  // Thanh tiến trình chạy chậm dần tới 90% trong lúc chờ AI (mục tiêu 30 giây).
  useEffect(() => {
    if (!generate.isPending) return
    const timer = setInterval(() => setProgress((value) => Math.min(90, value + (90 - value) * 0.08)), 1000)
    return () => clearInterval(timer)
  }, [generate.isPending])

  function pick(file: File, apply: (url: string) => void) {
    const issue = photoProblem(file)
    setProblem(issue)
    if (!issue) apply(track(file))
  }

  function startAi() {
    if (!now) {
      setProblem('Chọn ảnh hiện tại của bạn trước, AI sẽ vẽ ảnh lúc nhỏ từ ảnh đó.')
      return
    }
    setProblem(null)
    if (quota?.consentRequired) {
      consent.reset()
      setConsentOpen(true)
      return
    }
    generate.mutate(now.file)
  }

  function decline() {
    setConsentOpen(false)
    setDeclined(true)
  }

  function reset() {
    controller.current?.abort()
    for (const url of urls.current) URL.revokeObjectURL(url)
    urls.current.clear()
    setNow(null)
    setChild(null)
    setMessage('')
    setDecor(defaultDecor())
    setDraft(null)
    setEditing(null)
    setProblem(null)
    setDeclined(false)
    generate.reset()
    postcard.reset()
  }

  const aiEnabled = quota?.aiEnabled ?? false
  const remaining = quota?.remaining ?? 0
  const generateError =
    generate.error && !(generate.error instanceof DOMException && generate.error.name === 'AbortError')
      ? errorMessage(generate.error)
      : null

  return (
    <div className="grid gap-4">
      <section
        aria-label="Album kỷ niệm"
        className="dlm-paper relative grid gap-6 overflow-hidden rounded-paper p-5 pb-16 text-[#23434f] shadow-paper sm:p-8 sm:pb-20"
      >
        {/* Dải sóng biển ở đáy album. */}
        <svg
          aria-hidden
          viewBox="0 0 400 40"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-12 w-full sm:h-16"
        >
          <path fill="#afcedb" d="M0 14q50-14 100 0t100 0 100 0 100 0v26H0Z" />
          <path fill="#8eb9b6" d="M0 24q40-10 80 0t80 0 80 0 80 0 80 0v16H0Z" />
          <path fill="#729eb8" d="M0 33q60-8 130 0t140 0 130 0v7H0Z" />
          <g fill="#f9f6e9" stroke="#79adba" strokeWidth=".8">
            <circle cx="34" cy="8" r="2.5" />
            <circle cx="40" cy="2.5" r="1.5" />
            <circle cx="352" cy="9" r="2.2" />
          </g>
        </svg>
        <div className="grid gap-8 sm:grid-cols-2">
          <Polaroid src={child} caption="Ảnh lúc nhỏ" tilt="-rotate-2" tape={decor.tape} />
          <Polaroid src={now?.url ?? null} caption="Ảnh hiện tại" tilt="rotate-2" tape={decor.tape} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="dlm-message" className="text-[#23434f]">
            Lời nhắn
          </Label>
          <Textarea
            id="dlm-message"
            value={message}
            maxLength={MAX_MESSAGE}
            rows={5}
            placeholder="Gửi em của ngày bé…"
            aria-describedby="dlm-message-count"
            onChange={(event) => setMessage(event.target.value)}
            className="border-[#6d8a86] bg-[#fffaf0] font-hand dark:bg-[#fffaf0] text-2xl leading-snug md:text-2xl text-[#23434f] placeholder:text-[#4f6a6e]"
          />
          <p id="dlm-message-count" className="text-sm text-[#3f5a5e]">
            {message.length}/{MAX_MESSAGE} ký tự
          </p>
        </div>
        <StickerDisplay stickers={decor.stickers} />
      </section>

      {problem ? <FormError>{problem}</FormError> : null}
      {quotaError ? <FormError>{errorMessage(quotaError)}</FormError> : null}

      <section aria-labelledby="dlm-photos" className="paper grid gap-3 p-4 sm:p-5">
        <h2 id="dlm-photos" className="text-lg font-semibold">
          Ảnh
        </h2>
        <div className="flex flex-wrap gap-2">
          <PhotoPicker
            label="Chọn ảnh hiện tại"
            disabled={generate.isPending}
            onPick={(file) =>
              pick(file, (url) => {
                release(now?.url)
                setNow({ url, file })
              })
            }
          >
            Chọn ảnh hiện tại
          </PhotoPicker>
          <PhotoPicker
            label="Tải ảnh ngày bé từ thiết bị"
            disabled={generate.isPending}
            onPick={(file) =>
              pick(file, (url) => {
                release(child)
                setChild(url)
              })
            }
          >
            Tải ảnh ngày bé từ thiết bị
          </PhotoPicker>
        </div>
        <p className="text-sm text-muted-foreground">
          JPEG, PNG hoặc WebP, tối đa 10 MB. Tự tải thì ảnh không rời khỏi trình duyệt.
        </p>

        {quota && !aiEnabled ? (
          <p className="text-sm text-muted-foreground">Tạo ảnh bằng AI hiện chưa bật. Bạn tự tải 2 ảnh nhé.</p>
        ) : null}
        {aiEnabled ? (
          <div className="grid gap-2 border-t pt-3">
            <div className="flex flex-wrap items-center gap-3">
              <Button className="min-h-11" onClick={startAi} disabled={generate.isPending || remaining === 0}>
                <Sparkles aria-hidden />
                Tạo ảnh lúc nhỏ bằng AI
              </Button>
              <span className="text-sm">
                Còn {remaining}/{quota?.limit ?? 0} lượt tạo ảnh AI hôm nay
              </span>
            </div>
            {declined ? (
              <p role="status" className="text-sm">
                Bạn chưa đồng ý gửi ảnh cho AI, nên không có ảnh nào được gửi đi. Hãy bấm "Tải ảnh ngày bé từ thiết bị".
              </p>
            ) : null}
            {generate.isPending ? (
              <div className="grid gap-2">
                <div className="flex items-center gap-3">
                  <progress
                    max={100}
                    value={Math.round(progress)}
                    aria-label="Đang tạo ảnh lúc nhỏ"
                    className="h-2 w-full max-w-sm"
                  />
                  <Button variant="outline" size="sm" onClick={() => controller.current?.abort()}>
                    <X aria-hidden />
                    Hủy
                  </Button>
                </div>
                <p role="status" className="text-sm text-muted-foreground">
                  Đang tạo ảnh lúc nhỏ, thường mất khoảng nửa phút…
                </p>
              </div>
            ) : null}
            {generateError ? <FormError>{generateError}</FormError> : null}
            <p className="text-sm text-muted-foreground">{DELETED_NOTICE}</p>
            {quota && !quota.consentRequired ? (
              <Button
                variant="link"
                className="h-auto w-fit p-0 text-sm"
                disabled={withdraw.isPending}
                onClick={() => withdraw.mutate()}
              >
                Rút lại đồng ý xử lý ảnh
              </Button>
            ) : null}
          </div>
        ) : null}
      </section>

      {child || now ? (
        <section aria-labelledby="dlm-finish" className="paper grid gap-3 p-4 sm:p-5">
          <h2 id="dlm-finish" className="text-lg font-semibold">
            Hoàn thiện
          </h2>
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-11" onClick={() => setEditing({ photos, message })}>
              <Palette aria-hidden />
              Trang trí
            </Button>
            <Button variant="outline" className="min-h-11" onClick={() => setDraft({ photos, message, decor })}>
              <Eye aria-hidden />
              Xem trước bưu thiếp
            </Button>
            <Button
              variant="outline"
              className="min-h-11"
              disabled={postcard.isPending}
              onClick={() => postcard.mutate()}
            >
              <Download aria-hidden />
              Tải bưu thiếp PNG
            </Button>
            <Button variant="outline" className="min-h-11" onClick={reset}>
              <RotateCcw aria-hidden />
              Làm lại
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">{decorSummary(decor)}</p>
          {postcard.error ? <FormError>{errorMessage(postcard.error)}</FormError> : null}
          <p className="text-sm text-muted-foreground">{DELETED_NOTICE}</p>
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">Chọn ít nhất 1 ảnh để trang trí, xem trước và tải bưu thiếp.</p>
      )}

      <DecorEditor base={editing} decor={decor} onChange={setDecor} onClose={() => setEditing(null)} />
      <PostcardPreview draft={draft} onClose={() => setDraft(null)} />

      <ConsentDialog
        open={consentOpen}
        pending={consent.isPending}
        error={consent.error ? errorMessage(consent.error) : null}
        onAccept={() => consent.mutate()}
        onDecline={decline}
      />
    </div>
  )
}
