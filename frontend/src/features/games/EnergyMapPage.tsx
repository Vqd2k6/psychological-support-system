import { useId, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { FormField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

import { AVATARS, type Avatar, type Shape } from './avatars'
import { bubbleLayout, COLORS, downloadMap, LABEL_MAX, MAX_BUBBLES, NAME_MAX, PROMPTS, type Bubble } from './energy'
import { GameShell } from './GameShell'

function ShapeNode({ shape }: { shape: Shape }) {
  return shape.kind === 'ellipse' ? (
    <ellipse cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} fill={shape.fill} />
  ) : (
    <polygon points={shape.points.map((point) => point.join(',')).join(' ')} fill={shape.fill} />
  )
}

function AvatarArt({ avatar, className }: { avatar: Avatar; className: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      {avatar.shapes.map((shape, index) => (
        <ShapeNode key={index} shape={shape} />
      ))}
    </svg>
  )
}

function MapView({
  avatar,
  name,
  bubbles,
  onPick,
}: {
  avatar: Avatar
  name: string
  bubbles: Bubble[]
  onPick: (bubble: Bubble) => void
}) {
  return (
    <div className="grid justify-items-center gap-2">
      <h2 className="text-lg font-bold">Bản Đồ Năng Lượng</h2>
      <div className="@container relative aspect-square w-full max-w-xl rounded-full bg-[#edf4dd] text-[#303d35]">
        <AvatarArt avatar={avatar} className="absolute top-1/2 left-1/2 w-[24%] -translate-x-1/2 -translate-y-1/2" />
        <ul>
          {bubbles.map((bubble, index) => {
            const { x, y, size } = bubbleLayout(index)
            return (
              <li key={bubble.id}>
                <button
                  type="button"
                  aria-label={`Chỉnh ${bubble.label}`}
                  onClick={() => onPick(bubble)}
                  className="absolute grid aspect-square -translate-x-1/2 -translate-y-1/2 place-items-center overflow-hidden rounded-full border border-black/20 p-0.5 text-center text-[clamp(8px,2.9cqw,15px)] leading-tight font-bold break-words"
                  style={{ left: `${x}%`, top: `${y}%`, width: `${size}%`, background: COLORS[bubble.color]!.value }}
                >
                  {bubble.label}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <p className="min-h-6 font-semibold">{name}</p>
    </div>
  )
}

function Suggestions({
  open,
  onClose,
  onAdd,
  full,
}: {
  open: boolean
  onClose: () => void
  onAdd: (label: string) => void
  full: boolean
}) {
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const prompt = PROMPTS[index]!

  function add(label: string) {
    onAdd(label)
    setAnswer('')
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? null : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{prompt.question}</DialogTitle>
          <DialogDescription>Bấm một gợi ý hoặc viết câu trả lời của bạn.</DialogDescription>
        </DialogHeader>
        <ul className="flex flex-wrap gap-2">
          {prompt.ideas.map((idea) => (
            <li key={idea}>
              <Button variant="secondary" disabled={full} onClick={() => add(idea)}>
                {idea}
              </Button>
            </li>
          ))}
        </ul>
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (answer.trim() && !full) add(answer.trim())
          }}
        >
          <FormField
            label="Câu trả lời của bạn"
            maxLength={LABEL_MAX}
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              // Luôn đổi sang câu khác, không trúng lại câu đang hiện.
              onClick={() => setIndex((current) => (current + 1 + Math.floor(Math.random() * 3)) % PROMPTS.length)}
            >
              Đổi câu hỏi khác
            </Button>
            <Button type="submit" disabled={full || !answer.trim()}>
              + Thêm vào bản đồ
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Board() {
  const [avatar, setAvatar] = useState(0)
  const [name, setName] = useState('')
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  const [label, setLabel] = useState('')
  const [color, setColor] = useState(0)
  const [editing, setEditing] = useState<number | null>(null)
  const [asking, setAsking] = useState(false)
  const nextId = useRef(1)
  const labelRef = useRef<HTMLInputElement>(null)
  const colorName = useId()
  const avatarName = useId()

  const full = bubbles.length >= MAX_BUBBLES

  function add(text: string, chosen: number) {
    const id = nextId.current++
    setBubbles((current) =>
      current.length >= MAX_BUBBLES ? current : [...current, { id, label: text, color: chosen }],
    )
  }

  function clearForm() {
    setEditing(null)
    setLabel('')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = label.trim()
    if (!text) return
    if (editing === null) add(text, color)
    else setBubbles((current) => current.map((item) => (item.id === editing ? { ...item, label: text, color } : item)))
    clearForm()
  }

  function reset() {
    setAvatar(0)
    setName('')
    setBubbles([])
    setColor(0)
    clearForm()
  }

  return (
    <div className="grid gap-4 rounded-xl border bg-card p-4 lg:grid-cols-[1.2fr_1fr]">
      <MapView
        avatar={AVATARS[avatar]!}
        name={name}
        bubbles={bubbles}
        onPick={(bubble) => {
          setEditing(bubble.id)
          setLabel(bubble.label)
          setColor(bubble.color)
          labelRef.current?.focus()
        }}
      />

      <div className="grid content-start gap-4">
        <fieldset className="grid gap-2">
          <legend className="mb-2 font-semibold">Nhân vật của bạn</legend>
          <div className="flex flex-wrap gap-2">
            {AVATARS.map((item, index) => (
              <label
                key={item.name}
                className="cursor-pointer rounded-lg border p-1 has-checked:border-primary has-checked:bg-secondary has-focus-visible:outline-2 has-focus-visible:outline-ring"
              >
                <input
                  type="radio"
                  name={avatarName}
                  className="sr-only"
                  checked={avatar === index}
                  onChange={() => setAvatar(index)}
                />
                <AvatarArt avatar={item} className="size-12" />
                <span className="sr-only">{item.name}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <FormField
          label="Tên hiển thị (không bắt buộc)"
          maxLength={NAME_MAX}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />

        <form onSubmit={submit} className="grid gap-3">
          <FormField
            ref={labelRef}
            label="Điều bạn yêu thích, trân trọng"
            maxLength={LABEL_MAX}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            hint={`Đã có ${bubbles.length}/${MAX_BUBBLES} bong bóng.`}
          />
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Màu bong bóng</legend>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((item, index) => (
                <label
                  key={item.name}
                  className="cursor-pointer rounded-full border-2 border-transparent p-0.5 has-checked:border-primary has-focus-visible:outline-2 has-focus-visible:outline-ring"
                >
                  <input
                    type="radio"
                    name={colorName}
                    className="sr-only"
                    checked={color === index}
                    onChange={() => setColor(index)}
                  />
                  <span
                    className="block size-9 rounded-full border border-black/20"
                    style={{ background: item.value }}
                  />
                  <span className="sr-only">{item.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            {editing === null ? (
              <Button type="submit" disabled={full || !label.trim()}>
                + Thổi bong bóng
              </Button>
            ) : (
              <>
                <Button type="submit" disabled={!label.trim()}>
                  Lưu thay đổi
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setBubbles((current) => current.filter((item) => item.id !== editing))
                    clearForm()
                  }}
                >
                  Xóa bong bóng
                </Button>
                <Button type="button" variant="ghost" onClick={clearForm}>
                  Hủy
                </Button>
              </>
            )}
            <Button type="button" variant="secondary" onClick={() => setAsking(true)}>
              Gợi ý ngẫu nhiên
            </Button>
          </div>
        </form>

        <div className="flex flex-wrap gap-2 border-t pt-3">
          <Button
            onClick={() =>
              void downloadMap(AVATARS[avatar]!, name, bubbles).catch(() =>
                toast.error('Không tạo được ảnh trên trình duyệt này.'),
              )
            }
          >
            Lưu bản đồ
          </Button>
          <Button variant="outline" onClick={reset}>
            Làm lại
          </Button>
        </div>
      </div>

      <Suggestions open={asking} onClose={() => setAsking(false)} onAdd={(text) => add(text, color)} full={full} />
    </div>
  )
}

/** SCR-EMP-10: Bản đồ năng lượng. Bản đồ chỉ ở trên màn hình cho tới khi người dùng tự lưu ảnh. */
export function EnergyMapPage() {
  return (
    <GameShell
      game="ENERGY_MAP"
      title="Bản đồ năng lượng"
      intro="Đặt tối đa 12 điều khiến bạn thấy vui hoặc có thêm sức lên bản đồ của mình."
    >
      <Board />
    </GameShell>
  )
}
