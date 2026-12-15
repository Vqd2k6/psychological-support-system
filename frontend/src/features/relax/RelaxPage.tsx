import { Award } from 'lucide-react'
import { Link } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { GAMES, type GameCard } from '@/features/games/catalog'

import { EXERCISES } from './activities'

function GameTile({ game }: { game: GameCard }) {
  const body = (
    <>
      <game.icon className="size-6" aria-hidden />
      <span className="text-lg font-semibold">{game.title}</span>
      <span className="text-sm">{game.text}</span>
    </>
  )
  const layout = `flex h-full flex-col gap-2 rounded-xl p-4 ${game.tone}`
  if (game.to) {
    return (
      <Link to={game.to} className={layout}>
        {body}
      </Link>
    )
  }
  return (
    <div className={layout}>
      {body}
      <span className="mt-auto w-fit rounded-full border border-current px-2 py-0.5 text-xs font-semibold">Sắp có</span>
    </div>
  )
}

/** SCR-EMP-05: ba bài thư giãn một phút và sáu trò chơi. */
export function RelaxPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <PageTitle>Thư giãn và trò chơi</PageTitle>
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

      <Panel title="Trò chơi">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {GAMES.map((game) => (
            <li key={game.code}>
              <GameTile game={game} />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  )
}
