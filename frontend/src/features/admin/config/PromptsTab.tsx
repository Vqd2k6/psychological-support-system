import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'

import { FormField, TextareaField } from '@/components/FormField'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { formLevelError, useKeyFor } from '@/lib/forms'

import { ActiveLabel, AddButton, EditButton, FormDialog } from '../FormDialog'
import { promptsQuery, useRefreshAdmin, type QuickPrompt } from '../queries'
import { changedFields, sortOrderProblem } from './ordering'

const PROMPT_MAX = 300

type Values = { topicCode: string; promptText: string; sortOrder: string; isActive: boolean }

/** Thêm hoặc sửa một câu gợi ý ở khung chat AI. Sửa thì chỉ gửi trường đã đổi. */
function PromptDialog({ prompt, nextOrder }: { prompt?: QuickPrompt; nextOrder: number }) {
  const initial: Values = {
    topicCode: prompt?.topicCode ?? '',
    promptText: prompt?.promptText ?? '',
    sortOrder: String(prompt?.sortOrder ?? nextOrder),
    isActive: prompt?.isActive ?? true,
  }
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState(initial)
  const [problems, setProblems] = useState<Record<string, string>>({})
  const idempotency = useKeyFor()
  const refresh = useRefreshAdmin()

  const save = useMutation({
    mutationFn: async () => {
      const full = {
        topicCode: values.topicCode.trim(),
        promptText: values.promptText.trim(),
        sortOrder: Number(values.sortOrder),
      }
      if (prompt) {
        const body = changedFields({ ...full, isActive: values.isActive }, prompt)
        return unwrap(await api.PATCH('/admin/quick-prompts/{id}', { params: { path: { id: prompt.id } }, body }))
      }
      return unwrap(
        await api.POST('/admin/quick-prompts', {
          params: { header: { 'Idempotency-Key': idempotency.keyFor(full) } },
          body: full,
        }),
      )
    },
    onSuccess: async () => {
      idempotency.reset()
      setOpen(false)
      toast.success(prompt ? 'Đã lưu câu gợi ý.' : 'Đã thêm câu gợi ý.')
      await refresh()
    },
  })

  const fieldErrors = save.error instanceof ApiError ? save.error.fieldErrors() : {}

  return (
    <FormDialog
      trigger={prompt ? <EditButton name={prompt.promptText} /> : <AddButton>Thêm câu gợi ý</AddButton>}
      title={prompt ? 'Sửa câu gợi ý' : 'Thêm câu gợi ý'}
      description="Nhân viên bấm câu gợi ý để bắt đầu trò chuyện với AI. Viết ở ngôi thứ nhất, trung tính."
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setValues(initial)
        setProblems({})
        save.reset()
      }}
      pending={save.isPending}
      submitLabel={prompt ? 'Lưu' : 'Thêm'}
      error={formLevelError(save.error, ['topicCode', 'promptText', 'sortOrder'])}
      onSubmit={() => {
        const found: Record<string, string> = {}
        if (!values.topicCode.trim()) found.topicCode = 'Hãy nhập mã chủ đề.'
        if (!values.promptText.trim()) found.promptText = 'Hãy nhập câu gợi ý.'
        const order = sortOrderProblem(values.sortOrder)
        if (order) found.sortOrder = order
        setProblems(found)
        if (Object.keys(found).length === 0) save.mutate()
      }}
    >
      <FormField
        label="Mã chủ đề"
        value={values.topicCode}
        maxLength={40}
        autoCapitalize="characters"
        hint="Ví dụ: WORKLOAD, MOTIVATION"
        error={problems.topicCode ?? fieldErrors.topicCode}
        onChange={(event) => setValues({ ...values, topicCode: event.target.value.toUpperCase() })}
      />
      <TextareaField
        label="Câu gợi ý"
        value={values.promptText}
        maxLength={PROMPT_MAX}
        rows={3}
        hint={`${values.promptText.length}/${PROMPT_MAX} ký tự`}
        error={problems.promptText ?? fieldErrors.promptText}
        onChange={(event) => setValues({ ...values, promptText: event.target.value })}
      />
      <FormField
        label="Thứ tự"
        type="number"
        inputMode="numeric"
        min={0}
        max={10000}
        className="max-w-32"
        value={values.sortOrder}
        hint="Số nhỏ hiện trước."
        error={problems.sortOrder ?? fieldErrors.sortOrder}
        onChange={(event) => setValues({ ...values, sortOrder: event.target.value })}
      />
      {prompt ? (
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

/** Câu hỏi gợi mở nhanh ở khung chat AI, theo thứ tự hiển thị. */
export function PromptsTab() {
  const list = useQuery(promptsQuery)
  if (list.isPending)
    return (
      <p role="status" className="text-muted-foreground">
        Đang tải…
      </p>
    )
  if (list.isError)
    return (
      <p role="alert" className="text-destructive">
        {errorMessage(list.error)}
      </p>
    )
  const nextOrder = Math.max(0, ...list.data.map((item) => item.sortOrder + 1))

  return (
    <div className="grid gap-3">
      <div className="flex justify-end">
        <PromptDialog nextOrder={nextOrder} />
      </div>
      {list.data.length === 0 ? (
        <p className="text-muted-foreground">Chưa có câu gợi ý nào.</p>
      ) : (
        <ol className="grid gap-2">
          {list.data.map((prompt) => (
            <li key={prompt.id} className="flex items-start justify-between gap-3 rounded-xl border bg-card p-4">
              <span className="grid gap-1">
                <span>{prompt.promptText}</span>
                <span className="text-sm text-muted-foreground">
                  {prompt.topicCode} · thứ tự {prompt.sortOrder} · <ActiveLabel active={prompt.isActive} />
                </span>
              </span>
              <PromptDialog prompt={prompt} nextOrder={nextOrder} />
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
