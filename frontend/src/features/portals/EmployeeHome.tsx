import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import welcomeLg from '@/assets/seahorses/scene-welcome-1350.webp'
import welcomeSm from '@/assets/seahorses/scene-welcome-768.webp'
import { PageTitle } from '@/components/PageTitle'
import { Scene } from '@/components/Scene'
import { SeaIcon, type SeaIconName } from '@/components/SeaIcon'
import { Button } from '@/components/ui/button'
import { meQuery } from '@/features/auth/session'

const AREAS: { to: string; title: string; text: string; art: SeaIconName; tone: string }[] = [
  {
    to: '/employee/chat',
    title: 'Trò chuyện',
    text: 'Kể với trợ lý AI điều bạn đang nghĩ.',
    art: 'letter',
    tone: 'bg-secondary text-secondary-foreground',
  },
  {
    to: '/employee/assessment',
    title: 'Tự đánh giá',
    text: 'Vài câu hỏi để nhìn lại tuần làm việc.',
    art: 'scroll',
    tone: 'bg-sunny text-sunny-foreground',
  },
  {
    to: '/employee/relax',
    title: 'Thư giãn',
    text: 'Một phút hít thở, uống nước, vận động.',
    art: 'bubble',
    tone: 'bg-sky text-sky-foreground',
  },
  {
    to: '/employee/progress',
    title: 'Lịch hẹn & Tiến trình',
    text: 'Lời khuyên, lịch trao đổi và kế hoạch hỗ trợ.',
    art: 'anchor',
    tone: 'bg-peach text-peach-foreground',
  },
]

/** SCR-EMP-01: lời chào trên cảnh biển và bốn khu vực chính. Tâm lý viên phụ trách nằm ở Thông tin cá nhân. */
export function EmployeeHome() {
  const { data: me } = useQuery(meQuery)
  if (!me) return null

  return (
    <div className="grid gap-6">
      {/* Ảnh 3:2. Từ 1024 px khung 2:1 chỉ cắt bớt mép trên dưới nên cá ngựa còn nguyên, và thẻ chào
          nằm trên tờ giấy trống bên trái ảnh (tới khoảng 70% chiều ngang). Nội dung dài thì khung tự cao thêm. */}
      <Scene
        image={{ sm: welcomeSm, lg: welcomeLg }}
        className="grid px-3 pt-36 pb-3 sm:px-6 sm:pb-6 md:p-10 md:[background-position:center_22%] lg:aspect-[2/1] lg:items-center lg:p-0 lg:pl-[7%]"
      >
        <div className="paper grid max-w-md gap-3 p-5 sm:p-6 lg:max-w-[min(30rem,52%)] lg:gap-4 lg:p-8">
          <PageTitle title="Trang chủ">Chào {me.fullName}, hôm nay bạn thế nào?</PageTitle>
          <p className="text-muted-foreground">
            Dành vài phút nhìn lại ngày làm việc, hoặc chỉ cần một khoảng nghỉ nhỏ cho mình.
          </p>
          <Button asChild className="w-fit">
            <Link to="/employee/chat">Bắt đầu trò chuyện</Link>
          </Button>
        </div>
      </Scene>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {AREAS.map((area) => (
          <li key={area.to}>
            <Link
              to={area.to}
              className={`flex h-full flex-col gap-1.5 rounded-paper border border-current/15 p-5 shadow-paper transition-transform hover:-translate-y-0.5 ${area.tone}`}
            >
              <SeaIcon name={area.art} className="size-12" />
              <span className="font-display text-xl font-bold">{area.title}</span>
              <span className="text-sm">{area.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
