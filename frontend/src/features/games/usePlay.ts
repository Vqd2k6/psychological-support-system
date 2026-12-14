import { useEffect } from 'react'

import { api } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

export type Game = components['schemas']['GamePlayRequest']['game']

/**
 * Báo một lượt mở trò chơi để thống kê ẩn danh. Server tự đếm mỗi người một lần mỗi trò mỗi ngày;
 * `sessionStorage` chỉ để không gửi lại khi chuyển qua lại giữa các trang. Lỗi thì bỏ qua: số đếm
 * không được cản người dùng chơi.
 */
export function usePlay(game: Game): void {
  useEffect(() => {
    const key = `ww-played-${game}-${new Date().toDateString()}`
    if (sessionStorage.getItem(key)) return
    sessionStorage.setItem(key, '1')
    void api
      .POST('/games/plays', { body: { game } })
      .then(({ response }) => {
        if (!response.ok) sessionStorage.removeItem(key)
      })
      .catch(() => sessionStorage.removeItem(key))
  }, [game])
}
