import type { components } from '@/lib/api/schema'

export type RelaxActivity = components['schemas']['RelaxActivity']
export type Certificate = components['schemas']['RelaxCertificate']

export type ActiveRelaxActivity = 'WATER' | 'BREATH' | 'MOVE'

export type Exercise = {
  activity: ActiveRelaxActivity
  /** Phần cuối của đường dẫn `/employee/relax/...`. */
  slug: 'water' | 'breath' | 'move'
  title: string
  guide: string
  /** Nhãn nhịp hoạt động ngắn hiển thị trên thẻ bài tập. */
  rhythm: string
  durationHint: string
  badge: string
  wish: string
  tone: string
}

/** Ba hoạt động thư giãn hiện hành (FR-RLX-01, giao diện Seahorses). */
export const EXERCISES: Exercise[] = [
  {
    activity: 'WATER',
    slug: 'water',
    title: 'Uống nước',
    guide: 'Dành khoảng một phút để uống ba ngụm nước.',
    rhythm: '3 ngụm tương tác',
    durationHint: 'Khoảng 1 phút',
    badge: 'Giọt nước tươi mát',
    wish: 'Chúc bạn có một khoảng nghỉ dễ chịu.',
    tone: 'bg-secondary text-secondary-foreground',
  },
  {
    activity: 'BREATH',
    slug: 'breath',
    title: 'Hít thở',
    guide: 'Hít vào, giữ hơi, thở ra rồi thả lỏng. Mỗi nhịp kéo dài 4 giây.',
    rhythm: '4 nhịp × 4 giây',
    durationHint: '48 giây',
    badge: 'Nhịp thở dịu êm',
    wish: 'Chúc bạn giữ được nhịp điệu phù hợp với mình.',
    tone: 'bg-sky text-sky-foreground',
  },
  {
    activity: 'MOVE',
    slug: 'move',
    title: 'Vận động nhẹ',
    guide: 'Dành một phút để thả lỏng cổ, vai và cánh tay.',
    rhythm: '3 hiệp × 20 giây',
    durationHint: 'Khoảng 1 phút',
    badge: 'Cá ngựa vươn vai',
    wish: 'Cảm ơn bạn đã dành thời gian chăm sóc cơ thể.',
    tone: 'bg-sunny text-sunny-foreground',
  },
]

const LEGACY_TITLES: Partial<Record<RelaxActivity, string>> = {
  SENSES: 'Để ý xung quanh',
  WRITING: 'Viết tự do',
}

const ACTIVE_SET = new Set<RelaxActivity>(EXERCISES.map((item) => item.activity))

export function activityMeta(activity: RelaxActivity): Exercise | undefined {
  return EXERCISES.find((item) => item.activity === activity)
}

export function activityTitle(activity: RelaxActivity): string {
  return activityMeta(activity)?.title ?? LEGACY_TITLES[activity] ?? activity
}

/** Tập các hoạt động hiện hành đã hoàn thành trong ngày hôm nay (giờ VN). */
export function completedActivitiesToday(certificates: Certificate[], today: string): Set<ActiveRelaxActivity> {
  const done = new Set<ActiveRelaxActivity>()
  for (const item of certificates) {
    if (item.completedDate === today && ACTIVE_SET.has(item.activityType)) {
      done.add(item.activityType as ActiveRelaxActivity)
    }
  }
  return done
}

/** Đếm số hoạt động hiện hành (trong 3 bài) đã hoàn thành trong ngày hôm nay (giờ VN). */
export function countCompletedToday(certificates: Certificate[], today: string): number {
  return completedActivitiesToday(certificates, today).size
}
