import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { FormError } from '@/components/FormAlert'
import { Pagination } from '@/components/Pagination'
import { Loading } from '@/components/RouteStatus'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { errorMessage } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'

import { ReportDialog } from './Dialogs'
import { HIDDEN_LABEL } from './flowers'
import { gardenKeys, inboxQuery, PAGE_SIZE, type Box } from './queries'

/** Hộp thư lời đáp: lời người khác gửi cho hoa của mình và lời mình đã gửi (kèm nhãn bị ẩn, D12). */
export function InboxView({ canReport }: { canReport: boolean }) {
  const [box, setBox] = useState<Box>('RECEIVED')
  const [page, setPage] = useState(1)
  const queryClient = useQueryClient()
  const { data, error } = useQuery(inboxQuery(box, page))

  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4" aria-labelledby="inbox-title">
      <h2 id="inbox-title" className="text-lg font-semibold">
        Hộp thư lời đáp
      </h2>
      <Tabs
        value={box}
        onValueChange={(value) => {
          setBox(value as Box)
          setPage(1)
        }}
      >
        <TabsList>
          <TabsTrigger value="RECEIVED">Nhận được</TabsTrigger>
          <TabsTrigger value="SENT">Đã gửi</TabsTrigger>
        </TabsList>
      </Tabs>
      {error ? <FormError>{errorMessage(error)}</FormError> : null}
      {!data && !error ? <Loading /> : null}
      {data && data.data.length === 0 ? (
        <p className="text-muted-foreground">
          {box === 'RECEIVED' ? 'Chưa có lời đáp nào cho hoa của bạn.' : 'Bạn chưa gửi lời đáp nào.'}
        </p>
      ) : null}
      {data && data.data.length > 0 ? (
        <>
          <ul className="grid gap-2">
            {data.data.map((reply) => (
              <li key={reply.id} className="grid gap-1 rounded-lg border p-3">
                <span className="text-sm text-muted-foreground">Về bông hoa: “{reply.flowerExcerpt}”</span>
                <p className="whitespace-pre-line">{reply.content}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                  <span>{formatDateTime(reply.createdAt)}</span>
                  {reply.status === 'AUTO_HIDDEN' ? <span className="font-medium">{HIDDEN_LABEL}</span> : null}
                  {box === 'RECEIVED' ? (
                    <ReportDialog
                      target="REPLY"
                      targetId={reply.id}
                      canReport={canReport}
                      onReported={() => void queryClient.invalidateQueries({ queryKey: gardenKeys.inbox })}
                    />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          <Pagination
            label="Trang hộp thư lời đáp"
            page={page}
            limit={PAGE_SIZE}
            total={data.meta.total}
            onPage={setPage}
          />
        </>
      ) : null}
    </section>
  )
}
