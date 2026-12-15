import { Award, Gamepad2 } from 'lucide-react'
import { Link } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'

import { EXERCISES } from './activities'

/** SCR-EMP-05: ba bài thư giãn một phút. Trò chơi có trang riêng (/employee/games, D50). */
export function RelaxPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <PageTitle>Thư giãn</PageTitle>
        <p className="text-muted-foreground">Dành một khoảng nghỉ cho mình.</p>
      </div>

      <Panel title="Bài thư giãn một phút">
        <ul className="grid gap-3 md:grid-cols-3">
          {EXERCISES.map((exercise) => (
            <li key={exercise.slug}>
              <Link
                to={`/employee/relax/${exercise.slug}`}
                className="flex h-full flex-col gap-1 rounded-lg border p-4 hover:bg-accent"
              >
                <span className="text-lg font-semibold">{exercise.title}</span>
                <span className="text-sm text-muted-foreground">{exercise.guide}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Button asChild variant="outline" className="w-fit">
          <Link to="/employee/certificates">
            <Award aria-hidden />
            Chứng chỉ của mình
          </Link>
        </Button>
      </Panel>

      <Panel title="Muốn chơi một trò nhẹ nhàng?">
        <p className="text-muted-foreground">Sáu trò chơi ngắn đang chờ bạn ở mục Trò chơi.</p>
        <Button asChild variant="outline" className="w-fit">
          <Link to="/employee/games">
            <Gamepad2 aria-hidden />
            Mở Trò chơi
          </Link>
        </Button>
      </Panel>
    </div>
  )
}
