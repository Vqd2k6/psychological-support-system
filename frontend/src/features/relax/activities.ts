import type { SeaIconName } from '@/components/SeaIcon'
import type { components } from '@/lib/api/schema'

export type RelaxActivity = components['schemas']['RelaxActivity']
export type Certificate = components['schemas']['RelaxCertificate']

export type Exercise = {
  activity: RelaxActivity
  /** Phần cuối của đường dẫn `/employee/relax/...`. */
  slug: string
  title: string
  guide: string
  /** Icon giấy cắt trên thẻ bài tập (giao diện Seahorses). */
  art: SeaIconName
  tone: string
}

/** Ba bài tập một phút (FR-RLX-01). */
export const EXERCISES: Exercise[] = [
  {
    activity: 'BREATH',
    slug: 'breath',
    title: 'Thở chậm',
    guide: 'Hít vào và thở ra nhẹ nhàng theo nhịp thấy thoải mái.',
    art: 'bubble',
    tone: 'bg-sky text-sky-foreground',
  },
  {
    activity: 'SENSES',
    slug: 'senses',
    title: 'Để ý xung quanh',
    guide: 'Từ từ để ý một thứ bạn nhìn thấy, một âm thanh và cảm giác bàn chân chạm sàn.',
    art: 'shell',
    tone: 'bg-peach text-peach-foreground',
  },
  {
    activity: 'WRITING',
    slug: 'writing',
    title: 'Viết tự do',
    guide: 'Viết bất cứ điều gì đang ở trong đầu bạn. Không ai đọc được.',
    art: 'letter',
    tone: 'bg-sunny text-sunny-foreground',
  },
]

export function activityTitle(activity: RelaxActivity): string {
  return EXERCISES.find((item) => item.activity === activity)?.title ?? activity
}
