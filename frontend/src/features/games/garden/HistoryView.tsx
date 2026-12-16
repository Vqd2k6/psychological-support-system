import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Heart, MessageCircle, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FormError } from '@/components/FormAlert'
import { Pagination } from '@/components/Pagination'
import { Loading } from '@/components/RouteStatus'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { errorMessage, unwrap } from '@/lib/api/errors'
import { formatDateTime } from '@/lib/format'
import { cn } from 'cn'

import { HIDDEN_LABEL, type MyFlower } from './flowers'
import { gardenKeys, myFlowersQuery, PAGE_SIZE } from './queries'
import { ReefFlower } from './ReefArt'

function DeleteFlower({ flower }: { flower: MyFlower }) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: async () =>
      unwrap(await api.DELETE('/games/secret-garden/flowers/{id}', { params: { path: { id: flower.id } } })),
    onSuccess: async () => {
      toast.success('Đã xóa bông hoa khỏi khu vườn.')
      await queryClient.invalidateQueries({ queryKey: gardenKeys.all })
    },
  })
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" className="min-h-11">
          <Trash2 aria-hidden />
          Xóa bông hoa này
        </Button>
      }
      title="Xóa bông hoa này?"
      description="Bông hoa sẽ rời khu vườn chung ngay và không lấy lại được."
      confirmLabel="Xóa bông hoa"
      destructive
      pending={remove.isPending}
      error={remove.error ? errorMessage(remove.error) : null}
      onReset={() => remove.reset()}
      onConfirm={() => remove.mutateAsync()}
    />
  )
}

/** Lịch sử hoa đã trồng, mới nhất trước; tác giả tự xóa được (D21). */
export function HistoryView() {
  const [page, setPage] = useState(1)
  const { data, error } = useQuery(myFlowersQuery(page))

  return (
    <section className="paper grid gap-3 p-4 sm:p-5" aria-labelledby="history-title">
      <h2 id="history-title" className="text-lg font-semibold">
        Hoa bạn đã trồng
      </h2>
      {error ? <FormError>{errorMessage(error)}</FormError> : null}
      {!data && !error ? <Loading /> : null}
      {data && data.data.length === 0 ? <p className="text-muted-foreground">Bạn chưa trồng bông hoa nào.</p> : null}
      {data && data.data.length > 0 ? (
        <>
          <ul className="grid gap-2">
            {data.data.map((flower) => (
              <li key={flower.id} className="grid gap-2 rounded-lg border p-3">
                <div className="flex items-start gap-3">
                  <ReefFlower type={flower.flowerType} className="w-12 shrink-0" />
                  <div className="grid gap-1">
                    <p className="whitespace-pre-line">{flower.content}</p>
                    {flower.status === 'VISIBLE' ? (
                      <span
                        className={cn(
                          'w-fit rounded-full px-2.5 py-0.5 text-xs font-semibold',
                          flower.picked ? 'bg-secondary text-secondary-foreground' : 'bg-sky text-sky-foreground',
                        )}
                      >
                        {flower.picked ? 'Đã có đồng nghiệp hái' : 'Đang nở trên rạn'}
                      </span>
                    ) : null}
                  </div>
                </div>
                {flower.status === 'AUTO_HIDDEN' ? (
                  <p className="rounded-md bg-muted px-3 py-2 text-sm font-medium">{HIDDEN_LABEL}</p>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                  <span className="flex items-center gap-3">
                    <span>{formatDateTime(flower.createdAt)}</span>
                    <span className="flex items-center gap-1">
                      <Heart aria-hidden className="size-4" />
                      {flower.heartCount} tim
                    </span>
                    <span className="flex items-center gap-1">
                      <MessageCircle aria-hidden className="size-4" />
                      {flower.replyCount} lời đáp
                    </span>
                  </span>
                  <DeleteFlower flower={flower} />
                </div>
              </li>
            ))}
          </ul>
          <Pagination
            label="Trang hoa đã trồng"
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
