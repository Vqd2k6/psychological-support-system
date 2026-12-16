import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { FormError } from '@/components/FormAlert'
import { Pagination } from '@/components/Pagination'
import { Loading } from '@/components/RouteStatus'
import { errorMessage } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'

import { FlowerCard } from './FlowerCard'
import { gardenKeys, myPicksQuery, PAGE_SIZE } from './queries'

/** Giỏ hoa: bông mình đã hái, để đọc lại và gửi lời đáp sau khi đóng thẻ (D51). */
export function BasketView({ canReport }: { canReport: boolean }) {
  const [page, setPage] = useState(1)
  const queryClient = useQueryClient()
  const { data, error } = useQuery(myPicksQuery(page))

  return (
    <section className="paper grid gap-3 p-4 sm:p-5" aria-labelledby="basket-title">
      <h2 id="basket-title" className="text-lg font-semibold">
        Giỏ hoa đã hái
      </h2>
      {error ? <FormError>{errorMessage(error)}</FormError> : null}
      {!data && !error ? <Loading /> : null}
      {data && data.data.length === 0 ? (
        <p className="text-muted-foreground">Bạn chưa hái bông hoa nào. Chạm vào một bông trên rạn để hái nhé.</p>
      ) : null}
      {data && data.data.length > 0 ? (
        <>
          <ul className="grid gap-2">
            {data.data.map((pick) => (
              <li key={pick.id} className="grid gap-2 rounded-lg border p-3">
                <FlowerCard
                  key={`${pick.id}-${pick.heartCount}-${pick.likedByMe}-${pick.repliedByMe}`}
                  flower={pick}
                  canReport={canReport}
                  onReported={() => void queryClient.invalidateQueries({ queryKey: gardenKeys.picks })}
                />
                <span className="text-sm text-muted-foreground">Hái lúc {formatDateTime(pick.pickedAt)}</span>
              </li>
            ))}
          </ul>
          <Pagination label="Trang giỏ hoa" page={page} limit={PAGE_SIZE} total={data.meta.total} onPage={setPage} />
        </>
      ) : null}
    </section>
  )
}
