import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { TextareaField } from '@/components/FormField'
import { Pagination } from '@/components/Pagination'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { formLevelError, useKeyFor } from '@/lib/forms'

import { ActiveLabel, AddButton, EditButton, FormDialog } from '../FormDialog'
import { adminKeys, useRefreshAdmin, type FortuneQuote } from '../queries'
import { changedFields } from './ordering'

const QUOTE_MAX = 300
const PAGE_SIZE = 20

const QUOTE_GROUPS: Record<number, string> = {
  1: 'Đại Cát',
  2: 'Trung Cát, Cát',
  3: 'Tình duyên, crush',
  4: 'Công việc, học tập, ví tiền',
}

type Values = { groupNumber: number; content: string; isActive: boolean }

/** Thêm hoặc sửa một câu luận quẻ. Sửa thì chỉ gửi trường đã đổi. */
function QuoteDialog({ quote, group }: { quote?: FortuneQuote; group: number }) {
  const initial: Values = {
    groupNumber: quote?.groupNumber ?? group,
    content: quote?.content ?? '',
    isActive: quote?.isActive ?? true,
  }
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState(initial)
  const [problem, setProblem] = useState('')
  const idempotency = useKeyFor()
  const refresh = useRefreshAdmin()

  const save = useMutation({
    mutationFn: async () => {
      const full = { groupNumber: values.groupNumber, content: values.content.trim() }
      if (quote) {
        const body = changedFields({ ...full, isActive: values.isActive }, quote)
        return unwrap(await api.PATCH('/admin/fortune-quotes/{id}', { params: { path: { id: quote.id } }, body }))
      }
      return unwrap(
        await api.POST('/admin/fortune-quotes', {
          params: { header: { 'Idempotency-Key': idempotency.keyFor(full) } },
          body: full,
        }),
      )
    },
    onSuccess: async () => {
      idempotency.reset()
      setOpen(false)
      toast.success(quote ? 'Đã lưu câu luận quẻ.' : 'Đã thêm câu luận quẻ.')
      await refresh()
    },
  })

  const fieldErrors = save.error instanceof ApiError ? save.error.fieldErrors() : {}

  return (
    <FormDialog
      trigger={quote ? <EditButton name={quote.content} /> : <AddButton>Thêm câu luận quẻ</AddButton>}
      title={quote ? 'Sửa câu luận quẻ' : 'Thêm câu luận quẻ'}
      description="Lời Thầy Mèo phán trong trò Gieo quẻ. Viết vui, nhẹ nhàng, không chê trách người chơi."
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setValues(initial)
        setProblem('')
        save.reset()
      }}
      pending={save.isPending}
      submitLabel={quote ? 'Lưu' : 'Thêm'}
      error={formLevelError(save.error, ['content'])}
      onSubmit={() => {
        const found = values.content.trim() ? '' : 'Hãy nhập câu luận quẻ.'
        setProblem(found)
        if (!found) save.mutate()
      }}
    >
      <label className="grid gap-1.5 text-sm font-medium">
        Nhóm quẻ
        <select
          className="h-11 rounded-md border border-input bg-card px-3 text-base font-normal"
          value={values.groupNumber}
          onChange={(event) => setValues({ ...values, groupNumber: Number(event.target.value) })}
        >
          {Object.entries(QUOTE_GROUPS).map(([number, name]) => (
            <option key={number} value={number}>
              {number}. {name}
            </option>
          ))}
        </select>
      </label>
      <TextareaField
        label="Câu luận quẻ"
        value={values.content}
        maxLength={QUOTE_MAX}
        rows={4}
        hint={`${values.content.length}/${QUOTE_MAX} ký tự`}
        error={problem || fieldErrors.content}
        onChange={(event) => setValues({ ...values, content: event.target.value })}
      />
      {quote ? (
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            className="size-5"
            checked={values.isActive}
            onChange={(event) => setValues({ ...values, isActive: event.target.checked })}
          />
          Đang bật
        </label>
      ) : null}
    </FormDialog>
  )
}

/** Ngân hàng câu luận quẻ, xem theo từng nhóm. */
export function QuotesTab() {
  const [group, setGroup] = useState(1)
  const [page, setPage] = useState(1)
  const list = useQuery({
    queryKey: [...adminKeys.fortuneQuotes, group, page],
    queryFn: async () =>
      unwrap(
        await api.GET('/admin/fortune-quotes', {
          params: { query: { groupNumber: group, page, limit: PAGE_SIZE } },
        }),
      ),
    placeholderData: keepPreviousData,
  })

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid gap-1.5 text-sm font-medium">
          Xem nhóm
          <select
            className="h-11 rounded-md border border-input bg-card px-3 text-base font-normal"
            value={group}
            onChange={(event) => {
              setGroup(Number(event.target.value))
              setPage(1)
            }}
          >
            {Object.entries(QUOTE_GROUPS).map(([number, name]) => (
              <option key={number} value={number}>
                {number}. {name}
              </option>
            ))}
          </select>
        </label>
        <QuoteDialog key={group} group={group} />
      </div>

      {list.isPending ? (
        <p role="status" className="text-muted-foreground">
          Đang tải…
        </p>
      ) : null}
      {list.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(list.error)}
        </p>
      ) : null}
      {list.data?.data.length === 0 ? <p className="text-muted-foreground">Nhóm này chưa có câu nào.</p> : null}
      {list.data && list.data.data.length > 0 ? (
        <>
          <ul className="grid gap-2">
            {list.data.data.map((quote) => (
              <li key={quote.id} className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4">
                <span className="grid gap-1">
                  <span>{quote.content}</span>
                  <span className="text-sm">
                    <ActiveLabel active={quote.isActive} />
                  </span>
                </span>
                <QuoteDialog quote={quote} group={group} />
              </li>
            ))}
          </ul>
          <Pagination
            label="Trang câu luận quẻ"
            page={page}
            limit={PAGE_SIZE}
            total={list.data.meta.total}
            onPage={setPage}
          />
        </>
      ) : null}
    </div>
  )
}
