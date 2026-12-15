import { Link } from 'react-router'

import gamesScene from '@/assets/seahorses/scene-games-768.webp'
import { PageTitle } from '@/components/PageTitle'
import { Scene } from '@/components/Scene'
import { SeaIcon } from '@/components/SeaIcon'

import { GAMES, type GameCard } from './catalog'

function GameTile({ game }: { game: GameCard }) {
  const body = (
    <>
      <SeaIcon name={game.art} className="size-14" />
      <span className="font-display text-xl font-bold">{game.title}</span>
      <span className="text-sm">{game.text}</span>
    </>
  )
  const layout = `flex h-full flex-col gap-1.5 rounded-paper border border-current/15 p-5 shadow-paper ${game.tone}`
  if (game.to) {
    return (
      <Link to={game.to} className={`${layout} transition-transform hover:-translate-y-0.5`}>
        {body}
        <span className="mt-auto w-fit rounded-lg bg-card px-3 py-1 font-display font-semibold text-card-foreground shadow-[0_2px_0_0_var(--border)]">
          Chơi
        </span>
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

/** Trang Trò chơi của Nhân viên (SCR-EMP-05, tách khỏi Thư giãn theo D50): sáu trò chơi ngắn. */
export function GamesPage() {
  return (
    <Scene image={{ sm: gamesScene }} className="grid gap-6 p-4 sm:p-8">
      <div className="paper grid max-w-xl gap-1 p-5">
        <PageTitle>Trò chơi</PageTitle>
        <p className="text-muted-foreground">Chọn một trò chơi ngắn cho khoảng nghỉ trong ngày làm việc.</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {GAMES.map((game) => (
          <li key={game.code}>
            <GameTile game={game} />
          </li>
        ))}
      </ul>
    </Scene>
  )
}
