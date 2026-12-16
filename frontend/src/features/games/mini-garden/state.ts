import { isFlowerType, type FlowerType } from '../garden/flowers'

/**
 * Hũ của Khu vườn nhỏ (FR-GAME-06). Mầm lớn qua 4 giai đoạn: 0 vừa gieo, 1 nhú mầm, 2 đang lớn,
 * 3 nở rực rỡ. Mỗi lần lớn cần đủ 3 bước theo thứ tự: thổi 3 bong bóng, rắc dinh dưỡng, bật đèn ấm.
 * Giữ ở trình duyệt theo từng tài khoản; dữ liệu hỏng thì bắt đầu một hũ mới.
 */
export const VERSION = 1
export const BLOOMED = 3
export const BUBBLES = 3

export type Stage = 0 | 1 | 2 | 3
export type Step = 'blow' | 'feed' | 'light'

export type Jar = {
  version: typeof VERSION
  species: FlowerType | null
  stage: Stage
  step: Step
  bubbles: number
}

export type Action =
  { type: 'sow'; species: FlowerType } | { type: 'bubble' } | { type: 'feed' } | { type: 'light' } | { type: 'reset' }

export const EMPTY: Jar = { version: VERSION, species: null, stage: 0, step: 'blow', bubbles: 0 }

/** Đang chăm: đã gieo và chưa nở. */
export function growing(jar: Jar): boolean {
  return jar.species !== null && jar.stage < BLOOMED
}

const STEPS_PER_STAGE = BUBBLES + 2

/** Phần trăm tiến độ gộp 3 giai đoạn thành 1 thanh (0..100), tăng dần cả lúc đang bật đèn. */
export function careProgress(jar: Jar, lightFill = 0): number {
  if (jar.species === null) return 0
  if (jar.stage >= BLOOMED) return 100
  const lightUnit = Math.min(1, Math.max(0, lightFill))
  const inStage = jar.step === 'blow' ? jar.bubbles : jar.step === 'feed' ? BUBBLES : BUBBLES + 1 + lightUnit
  const ratio = (jar.stage * STEPS_PER_STAGE + inStage) / (BLOOMED * STEPS_PER_STAGE)
  return Math.min(100, Math.round(ratio * 1000) / 10)
}

/** Bước tiếp theo của hũ. Thao tác sai thứ tự (bấm hai lần, hai thẻ cùng mở) thì bỏ qua. */
export function reduce(jar: Jar, action: Action): Jar {
  switch (action.type) {
    case 'sow':
      return jar.species === null ? { ...EMPTY, species: action.species } : jar
    case 'bubble': {
      if (!growing(jar) || jar.step !== 'blow') return jar
      const bubbles = jar.bubbles + 1
      return { ...jar, bubbles, step: bubbles >= BUBBLES ? 'feed' : 'blow' }
    }
    case 'feed':
      return growing(jar) && jar.step === 'feed' ? { ...jar, step: 'light' } : jar
    case 'light':
      return growing(jar) && jar.step === 'light'
        ? { ...jar, stage: (jar.stage + 1) as Stage, step: 'blow', bubbles: 0 }
        : jar
    case 'reset':
      return EMPTY
  }
}

const STEPS: readonly Step[] = ['blow', 'feed', 'light']

/** Đọc hũ đã lưu. Sai phiên bản, sai kiểu hay trạng thái không thể có thì trả hũ trống. */
export function parseJar(raw: unknown): Jar {
  if (typeof raw !== 'object' || raw === null) return EMPTY
  const value = raw as Record<string, unknown>
  if (value.version !== VERSION) return EMPTY
  const { species, stage, step, bubbles } = value
  if (species === null) return EMPTY
  if (!isFlowerType(species)) return EMPTY
  if (typeof stage !== 'number' || !Number.isInteger(stage) || stage < 0 || stage > BLOOMED) return EMPTY
  if (typeof step !== 'string' || !STEPS.includes(step as Step)) return EMPTY
  if (typeof bubbles !== 'number' || !Number.isInteger(bubbles) || bubbles < 0 || bubbles > BUBBLES) return EMPTY
  // Bong bóng chỉ đủ 3 khi đã qua bước thổi, và chưa đủ 3 khi còn đang thổi.
  if ((step === 'blow') !== bubbles < BUBBLES) return EMPTY
  if (stage === BLOOMED && (step !== 'blow' || bubbles !== 0)) return EMPTY
  return { version: VERSION, species, stage: stage as Stage, step: step as Step, bubbles }
}
