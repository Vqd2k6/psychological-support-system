import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { PageTitle } from '@/components/PageTitle'
import { Button } from '@/components/ui/button'

import { usePlay, type Game } from './usePlay'

/** Khung chung của trò chơi: tiêu đề, lời dẫn, nút quay lại; mở trang là tính một lượt chơi. */
export function GameShell({
  game,
  title,
  intro,
  children,
}: {
  game: Game
  title: string
  intro: string
  children: ReactNode
}) {
  usePlay(game)
  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <PageTitle>{title}</PageTitle>
        <p className="text-muted-foreground">{intro}</p>
      </div>
      {children}
      <Button asChild variant="link" className="w-fit">
        <Link to="/employee/relax">← Về góc thư giãn</Link>
      </Button>
    </div>
  )
}
