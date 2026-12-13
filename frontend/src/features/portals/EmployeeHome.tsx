import { useQuery } from '@tanstack/react-query'
import { Leaf, MessageCircle, NotebookText, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { meQuery } from '@/features/auth/session'

const AREAS: { to: string; title: string; text: string; icon: LucideIcon; tone: string }[] = [
  {
    to: '/employee/chat',
    title: 'Trò chuyện & Tự đánh giá',
    text: 'Trò chuyện với trợ lý AI hoặc làm bài tự đánh giá.',
    icon: MessageCircle,
    tone: 'bg-secondary text-secondary-foreground',
  },
  {
    to: '/employee/relax',
    title: 'Thư giãn & Trò chơi',
    text: 'Một phút hít thở, vài trò chơi nhẹ nhàng.',
    icon: Leaf,
    tone: 'bg-peach text-peach-foreground',
  },
  {
    to: '/employee/progress',
    title: 'Lịch hẹn & Tiến trình',
    text: 'Lời khuyên, lịch trao đổi và kế hoạch hỗ trợ.',
    icon: NotebookText,
    tone: 'bg-lavender text-lavender-foreground',
  },
]

/** SCR-EMP-01 (bản khung): lời chào, ba khu vực chính và Tâm lý viên phụ trách. */
export function EmployeeHome() {
  const { data: me } = useQuery(meQuery)
  if (!me) return null

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <PageTitle title="Trang chủ">Chào {me.fullName}, hôm nay bạn thế nào?</PageTitle>
        <p className="text-muted-foreground">Chọn điều bạn muốn làm hôm nay.</p>
      </div>

      <ul className="grid gap-4 md:grid-cols-3">
        {AREAS.map((area) => (
          <li key={area.to}>
            <Link to={area.to} className={`flex h-full flex-col gap-2 rounded-xl p-5 ${area.tone}`}>
              <area.icon className="size-6" aria-hidden />
              <span className="text-lg font-semibold">{area.title}</span>
              <span className="text-sm">{area.text}</span>
            </Link>
          </li>
        ))}
      </ul>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Tâm lý viên của bạn</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          <p>
            Tâm lý viên chính: <strong>{me.primaryPsychologist?.fullName ?? 'Chưa được phân công'}</strong>
          </p>
          <p>
            Tâm lý viên dự phòng: <strong>{me.backupPsychologist?.fullName ?? 'Chưa được phân công'}</strong>
          </p>
          <p className="text-sm text-muted-foreground">
            Tâm lý viên dự phòng chỉ thấy phiên khẩn cấp được chuyển tới mình, trừ khi công ty chính thức chuyển giao.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
