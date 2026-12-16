import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Award, CheckCircle2, Clock, Gamepad2 } from 'lucide-react'
import { useId } from 'react'
import { Link } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { vnToday } from '@/lib/format'

import { type ActiveRelaxActivity, completedActivitiesToday, EXERCISES } from './activities'
import { certificatesQuery } from './queries'
import { RelaxCardArt } from './RelaxCardArt'
import './relax.css'

/** SCR-EMP-05: 3 hoạt động thư giãn hiện hành, tiến độ trong ngày và liên kết chứng chỉ. */
export function RelaxPage() {
  const progressId = useId()
  const { data } = useQuery(certificatesQuery(1))
  const doneToday = data ? completedActivitiesToday(data.data, vnToday()) : new Set<ActiveRelaxActivity>()
  const completedToday = doneToday.size

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <PageTitle>Thư giãn</PageTitle>
        <p className="text-muted-foreground">Nạp lại năng lượng trong vài phút từ những việc nhỏ.</p>
      </div>

      <div className="paper grid gap-2.5 p-4 sm:p-5">
        <label htmlFor={progressId} className="font-semibold">
          Hôm nay bạn đã hoàn thành {completedToday} / {EXERCISES.length} hoạt động
        </label>
        <progress id={progressId} max={EXERCISES.length} value={completedToday} className="relax-progress" />
      </div>

      <Panel
        title="Hoạt động thư giãn"
        action={
          <Button asChild variant="outline" className="w-fit">
            <Link to="/employee/certificates">
              <Award aria-hidden />
              Chứng chỉ của mình
            </Link>
          </Button>
        }
      >
        <ul className="grid gap-4 md:grid-cols-3">
          {EXERCISES.map((exercise) => {
            const done = doneToday.has(exercise.activity)
            return (
              <li key={exercise.slug}>
                <Link
                  to={`/employee/relax/${exercise.slug}`}
                  data-activity={exercise.activity}
                  className={`relax-card group flex h-full flex-col overflow-hidden rounded-paper border border-current/15 shadow-paper transition-transform duration-200 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${exercise.tone}`}
                >
                  <div className="relax-card-stage relative h-44 w-full overflow-hidden">
                    <div className="relative z-10 flex items-start justify-between gap-2 px-3.5 pt-3">
                      <span className="rounded-full border border-border/80 bg-card/95 px-2.5 py-0.5 text-xs font-semibold text-card-foreground shadow-xs">
                        {exercise.rhythm}
                      </span>
                      {done ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground shadow-xs">
                          <CheckCircle2 aria-hidden className="size-3.5 shrink-0" />
                          Đã xong hôm nay
                        </span>
                      ) : null}
                    </div>

                    <div className="pointer-events-none absolute inset-x-2 top-4 bottom-1">
                      <RelaxCardArt activity={exercise.activity} />
                    </div>

                    <svg
                      viewBox="0 0 320 22"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-5 w-full"
                    >
                      <path className="relax-card-wave" d="M0 12Q46 1 94 11t96 1q48-11 86-1t44 2v9H0Z" />
                    </svg>
                  </div>

                  <div className="flex flex-1 flex-col gap-2 px-5 pt-2 pb-5">
                    <span className="font-display text-xl font-bold">{exercise.title}</span>
                    <span className="text-sm leading-relaxed">{exercise.guide}</span>
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <Clock aria-hidden className="size-3.5 shrink-0" />
                        {exercise.durationHint}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-card px-3.5 py-1.5 font-display text-sm font-semibold text-card-foreground shadow-[0_3px_0_0_var(--border)] transition-colors group-hover:bg-accent group-hover:text-accent-foreground">
                        {done ? 'Làm lại' : 'Bắt đầu'}
                        <ArrowRight
                          aria-hidden
                          className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
                        />
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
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
