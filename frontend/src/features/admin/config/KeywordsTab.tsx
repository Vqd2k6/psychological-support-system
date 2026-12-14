import { useMutation, useQuery } from '@tanstack/react-query'
import { Search, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'

import { FormField, SelectField } from '@/components/FormField'
import { Pagination } from '@/components/Pagination'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { formLevelError, useKeyFor } from '@/lib/forms'

import { ActiveLabel, AddButton, EditButton, FormDialog } from '../FormDialog'
import { CHANNEL_LABEL, KEYWORD_GROUP_LABEL } from '../labels'
import { keywordsQuery, PAGE_SIZE, useRefreshAdmin, type BannedKeyword, type BannedKeywordChannel } from '../queries'

const GROUPS = [1, 2, 3, 4, 5]
const CHANNELS: BannedKeywordChannel[] = ['AI_CHAT', 'ASSESSMENT', 'SECRET_GARDEN']
/** Nhóm 2–5 chỉ áp dụng cho Khu vườn bí mật (D31); backend từ chối kênh khác. */
const GARDEN_ONLY: BannedKeywordChannel[] = ['SECRET_GARDEN']

type Values = {
  groupNumber: number
  term: string
  matchUndiacritized: boolean
  channels: BannedKeywordChannel[]
  isActive: boolean
}

function sameChannels(left: BannedKeywordChannel[], right: BannedKeywordChannel[]) {
  return [...left].sort().join() === [...right].sort().join()
}

/**
 * Thêm hoặc sửa một từ. Sửa hoặc tắt từ Nhóm 1 (kích hoạt SOS) phải qua bước xác nhận thứ hai rồi gửi
 * `confirmed: true`; bật lại thì không cần, vì chỉ làm hệ thống an toàn hơn.
 */
function KeywordDialog({ keyword, group }: { keyword?: BannedKeyword; group?: number }) {
  const initial: Values = {
    groupNumber: keyword?.groupNumber ?? group ?? 1,
    term: keyword?.term ?? '',
    matchUndiacritized: keyword?.matchUndiacritized ?? true,
    channels: keyword?.channels ?? [...CHANNELS],
    isActive: keyword?.isActive ?? true,
  }
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState(initial)
  /** Khi tạo: chỉ gửi "khớp không dấu" nếu người dùng tự đổi, để backend áp quy tắc mặc định theo nhóm. */
  const [touchedMatch, setTouchedMatch] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [problems, setProblems] = useState<Record<string, string>>({})
  const idempotency = useKeyFor()
  const refresh = useRefreshAdmin()
  const channels = values.groupNumber === 1 ? values.channels : GARDEN_ONLY
  // Mặc định của backend khi tạo: Nhóm 1 luôn khớp không dấu; nhóm khác chỉ với cụm từ hai chữ trở lên.
  const shownMatch =
    keyword || touchedMatch
      ? values.matchUndiacritized
      : values.groupNumber === 1 || values.term.trim().split(/\s+/).length >= 2

  const changes = keyword
    ? {
        ...(values.term.trim() !== keyword.term ? { term: values.term.trim() } : {}),
        ...(values.matchUndiacritized !== keyword.matchUndiacritized
          ? { matchUndiacritized: values.matchUndiacritized }
          : {}),
        ...(!sameChannels(channels, keyword.channels) ? { channels } : {}),
        ...(values.isActive !== keyword.isActive ? { isActive: values.isActive } : {}),
      }
    : {}
  const onlyEnabling = Object.keys(changes).length === 1 && 'isActive' in changes && values.isActive
  const needsConfirm = keyword?.groupNumber === 1 && Object.keys(changes).length > 0 && !onlyEnabling

  const save = useMutation({
    mutationFn: async (confirmed: boolean) => {
      if (keyword) {
        return unwrap(
          await api.PATCH('/admin/banned-keywords/{id}', {
            params: { path: { id: keyword.id } },
            body: { ...changes, ...(confirmed ? { confirmed: true } : {}) },
          }),
        )
      }
      const body = {
        groupNumber: values.groupNumber,
        term: values.term.trim(),
        channels,
        ...(touchedMatch ? { matchUndiacritized: values.matchUndiacritized } : {}),
      }
      return unwrap(
        await api.POST('/admin/banned-keywords', {
          params: { header: { 'Idempotency-Key': idempotency.keyFor(body) } },
          body,
        }),
      )
    },
    onSuccess: async () => {
      idempotency.reset()
      setOpen(false)
      toast.success(keyword ? 'Đã lưu từ khóa.' : 'Đã thêm từ khóa.')
      await refresh()
    },
    // Backend vẫn đòi xác nhận (ví dụ nhóm của từ khác với giao diện đang biết): hỏi lại.
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'ERR-ADM-011') setConfirming(true)
    },
  })

  const error = save.error instanceof ApiError ? save.error : null
  const fieldErrors = error?.fieldErrors() ?? {}
  const formError = error?.code === 'ERR-ADM-011' ? null : formLevelError(save.error, ['term', 'channels'])

  return (
    <FormDialog
      trigger={keyword ? <EditButton name={keyword.term} /> : <AddButton>Thêm từ khóa</AddButton>}
      title={keyword ? `Sửa từ “${keyword.term}”` : 'Thêm từ khóa'}
      description={
        confirming
          ? 'Từ này giúp phát hiện nguy cơ an toàn. Sửa hoặc tắt có thể khiến hệ thống bỏ sót một ca SOS.'
          : 'Từ được so khớp trong tin nhắn, bài tự đánh giá hoặc bài ở Khu vườn bí mật, tùy kênh.'
      }
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setValues(initial)
        setTouchedMatch(false)
        setConfirming(false)
        setProblems({})
        save.reset()
      }}
      pending={save.isPending}
      submitLabel={confirming ? 'Tôi chắc chắn, lưu thay đổi' : keyword ? 'Lưu' : 'Thêm'}
      error={formError}
      onSubmit={() => {
        if (confirming) return save.mutate(true)
        const found: Record<string, string> = {}
        if (!values.term.trim()) found.term = 'Hãy nhập từ hoặc cụm từ.'
        if (channels.length === 0) found.channels = 'Chọn ít nhất một kênh.'
        setProblems(found)
        if (Object.keys(found).length > 0) return
        if (keyword && Object.keys(changes).length === 0) return setOpen(false)
        if (needsConfirm) return setConfirming(true)
        save.mutate(false)
      }}
    >
      {confirming ? (
        <div role="alert" className="flex gap-3 rounded-lg border-2 border-sos p-3">
          <ShieldAlert aria-hidden className="size-6 shrink-0 text-sos" />
          <p>
            Bạn đang thay đổi một từ <strong>Nhóm 1</strong> (kích hoạt SOS). Hãy chắc chắn rằng đây là điều bạn muốn
            trước khi lưu.
          </p>
        </div>
      ) : (
        <>
          {keyword ? (
            <p className="text-sm">{KEYWORD_GROUP_LABEL[keyword.groupNumber]}</p>
          ) : (
            <SelectField
              label="Nhóm"
              value={values.groupNumber}
              onChange={(event) => setValues({ ...values, groupNumber: Number(event.target.value) })}
            >
              {GROUPS.map((number) => (
                <option key={number} value={number}>
                  {KEYWORD_GROUP_LABEL[number]}
                </option>
              ))}
            </SelectField>
          )}
          <FormField
            label="Từ hoặc cụm từ"
            value={values.term}
            maxLength={150}
            required
            error={problems.term ?? fieldErrors.term}
            onChange={(event) => setValues({ ...values, term: event.target.value })}
          />
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={shownMatch}
              onChange={(event) => {
                setTouchedMatch(true)
                setValues({ ...values, matchUndiacritized: event.target.checked })
              }}
            />
            Khớp cả khi viết không dấu
          </label>
          {values.groupNumber === 1 ? (
            <fieldset className="grid gap-1">
              <legend className="mb-1 text-sm font-medium">Kênh áp dụng</legend>
              {CHANNELS.map((channel) => (
                <label key={channel} className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={values.channels.includes(channel)}
                    onChange={(event) =>
                      setValues({
                        ...values,
                        channels: event.target.checked
                          ? [...values.channels, channel]
                          : values.channels.filter((item) => item !== channel),
                      })
                    }
                  />
                  {CHANNEL_LABEL[channel]}
                </label>
              ))}
              {(problems.channels ?? fieldErrors.channels) ? (
                <p className="text-sm text-destructive">{problems.channels ?? fieldErrors.channels}</p>
              ) : null}
            </fieldset>
          ) : (
            <p className="text-sm text-muted-foreground">Nhóm 2–5 chỉ áp dụng cho Khu vườn bí mật.</p>
          )}
          {keyword ? (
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
        </>
      )}
    </FormDialog>
  )
}

/** Từ khóa nguy hiểm theo 5 nhóm. Nhóm 1 kích hoạt SOS. */
export function KeywordsTab() {
  const [params, setParams] = useSearchParams()
  const rawGroup = Number(params.get('group'))
  const groupNumber = GROUPS.includes(rawGroup) ? rawGroup : undefined
  const q = params.get('q') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [draft, setDraft] = useState(q)
  const list = useQuery(keywordsQuery({ page, ...(groupNumber ? { groupNumber } : {}), ...(q ? { q } : {}) }))
  const go = (next: { group?: number | undefined; q?: string; page?: number }) => {
    const group = 'group' in next ? next.group : groupNumber
    const search = next.q ?? q
    setParams({
      tab: 'keywords',
      ...(group ? { group: String(group) } : {}),
      ...(search ? { q: search } : {}),
      ...((next.page ?? 1) > 1 ? { page: String(next.page) } : {}),
    })
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <SelectField
            label="Nhóm"
            value={groupNumber ?? ''}
            onChange={(event) => go({ group: Number(event.target.value) || undefined })}
          >
            <option value="">Tất cả nhóm</option>
            {GROUPS.map((number) => (
              <option key={number} value={number}>
                {KEYWORD_GROUP_LABEL[number]}
              </option>
            ))}
          </SelectField>
          <form
            role="search"
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              go({ q: draft.trim() })
            }}
          >
            <Input
              aria-label="Tìm từ khóa"
              placeholder="Tìm từ"
              value={draft}
              maxLength={100}
              onChange={(event) => setDraft(event.target.value)}
            />
            <Button type="submit" variant="outline">
              <Search aria-hidden />
              Tìm
            </Button>
          </form>
        </div>
        <KeywordDialog key={groupNumber ?? 0} {...(groupNumber ? { group: groupNumber } : {})} />
      </div>
      {list.isPending ? (
        <p role="status" className="text-muted-foreground">
          Đang tải…
        </p>
      ) : list.isError ? (
        <p role="alert" className="text-destructive">
          {errorMessage(list.error)}
        </p>
      ) : list.data.data.length === 0 ? (
        <p className="text-muted-foreground">Không có từ khóa nào khớp.</p>
      ) : (
        <>
          <ul className="grid gap-2 md:grid-cols-2">
            {list.data.data.map((keyword) => (
              <li key={keyword.id} className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4">
                <span className="grid gap-1">
                  <span className="font-semibold">{keyword.term}</span>
                  <span className="text-sm text-muted-foreground">{KEYWORD_GROUP_LABEL[keyword.groupNumber]}</span>
                  <span className="text-sm text-muted-foreground">
                    {keyword.channels.map((channel) => CHANNEL_LABEL[channel]).join(', ')}
                    {keyword.matchUndiacritized ? ' · khớp cả không dấu' : ''}
                  </span>
                  <span className="text-sm">
                    <ActiveLabel active={keyword.isActive} />
                  </span>
                </span>
                <KeywordDialog keyword={keyword} />
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            limit={PAGE_SIZE}
            total={list.data.meta.total}
            onPage={(value) => go({ page: value })}
            label="Trang từ khóa"
          />
        </>
      )}
    </div>
  )
}
