/**
 * Âm thanh nhẹ cho Gieo quẻ Thầy Mèo bằng Web Audio API (0 asset ngoài).
 * Tạo tiếng tre lắc, rút que và đóng mộc êm dịu; tự bỏ qua nếu trình duyệt không hỗ trợ.
 */

type AudioConstructor = typeof AudioContext

let sharedContext: AudioContext | null = null

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const globalAudio = window as unknown as { AudioContext?: AudioConstructor; webkitAudioContext?: AudioConstructor }
  const Ctor = globalAudio.AudioContext ?? globalAudio.webkitAudioContext
  if (!Ctor) return null
  try {
    if (!sharedContext || sharedContext.state === 'closed') sharedContext = new Ctor()
    if (sharedContext.state === 'suspended') void sharedContext.resume().catch(() => {})
    return sharedContext
  } catch {
    return null
  }
}

function scheduleTone(
  ctx: AudioContext,
  frequencyStart: number,
  frequencyEnd: number,
  duration: number,
  gainPeak: number,
  offset = 0,
  type: OscillatorType = 'sine',
) {
  const start = ctx.currentTime + offset
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(frequencyStart, start)
  osc.frequency.exponentialRampToValueAtTime(Math.max(frequencyEnd, 20), start + duration)

  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)

  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(start)
  osc.stop(start + duration + 0.02)
}

function scheduleClack(ctx: AudioContext, offset: number, pitch: number) {
  const start = ctx.currentTime + offset
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.04))
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25))
  }

  const noise = ctx.createBufferSource()
  noise.buffer = buffer

  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(pitch, start)
  filter.Q.setValueAtTime(4.5, start)

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.16, start)
  gain.gain.exponentialRampToValueAtTime(0.001, start + 0.04)

  noise.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  noise.start(start)

  scheduleTone(ctx, pitch * 0.45, pitch * 0.28, 0.045, 0.07, offset, 'triangle')
}

export function playShakeSound(intensity = 1) {
  const ctx = audioContext()
  if (!ctx) return
  try {
    const hits = Math.min(3, Math.max(2, intensity))
    for (let i = 0; i < hits; i++) {
      scheduleClack(ctx, i * 0.07, 1150 + i * 190 + intensity * 70)
    }
  } catch {
    // Bỏ qua khi trình duyệt chưa cấp quyền phát âm thanh.
  }
}

export function playDrawSound() {
  const ctx = audioContext()
  if (!ctx) return
  try {
    scheduleTone(ctx, 523.25, 523.25, 0.24, 0.08, 0, 'sine')
    scheduleTone(ctx, 659.25, 659.25, 0.26, 0.08, 0.07, 'sine')
    scheduleTone(ctx, 783.99, 783.99, 0.38, 0.09, 0.14, 'sine')
  } catch {
    // Bỏ qua lỗi audio runtime.
  }
}

export function playStampSound(isGrand = false) {
  const ctx = audioContext()
  if (!ctx) return
  try {
    scheduleTone(ctx, 150, 58, 0.09, 0.16, 0, 'triangle')
    if (isGrand) {
      scheduleTone(ctx, 880, 880, 0.34, 0.07, 0.09, 'sine')
      scheduleTone(ctx, 1046.5, 1046.5, 0.42, 0.07, 0.17, 'sine')
    } else {
      scheduleTone(ctx, 659.25, 659.25, 0.3, 0.06, 0.09, 'sine')
    }
  } catch {
    // Bỏ qua lỗi audio runtime.
  }
}

export function playMeowSound() {
  const ctx = audioContext()
  if (!ctx) return
  try {
    const start = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(460, start)
    osc.frequency.exponentialRampToValueAtTime(650, start + 0.08)
    osc.frequency.exponentialRampToValueAtTime(400, start + 0.23)

    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.linearRampToValueAtTime(0.08, start + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.25)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + 0.27)
  } catch {
    // Bỏ qua lỗi audio runtime.
  }
}
