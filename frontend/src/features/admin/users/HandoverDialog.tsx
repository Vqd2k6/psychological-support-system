import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowRightLeft } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { SelectField } from '@/components/FormField'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'
import { useKeyFor } from '@/lib/forms'

import { psychologistsQuery, useRefreshAdmin } from '../queries'

type Assignment = 'PRIMARY' | 'BACKUP' | 'BOTH'
const ASSIGNMENT_LABEL: Record<Assignment, string> = {
  PRIMARY: 'Vai chính',
  BACKUP: 'Vai dự phòng',
  BOTH: 'Cả hai vai',
}

type Props = {
  /** Tâm lý viên đang phụ trách (lấy từ bộ lọc danh sách, nếu có). */
  fromId: string
  /** Nhân viên đã chọn; rỗng nghĩa là toàn bộ nhân viên của người này. */
  employeeIds: string[]
  onDone: () => void
}

/**
 * Chuyển nhân viên từ Tâm lý viên A sang B. Nếu B đang giữ vai còn lại của ai đó, backend trả `ERR-ADM-006`
 * kèm danh sách; khi đó cần chọn thêm người thay vào vai còn lại.
 */
export function HandoverDialog({ fromId, employeeIds, onDone }: Props) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState(fromId)
  const [to, setTo] = useState('')
  const [assignment, setAssignment] = useState<Assignment>('BOTH')
  const [fallback, setFallback] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const psychologists = useQuery({ ...psychologistsQuery, enabled: open })
  const idempotency = useKeyFor()
  const refresh = useRefreshAdmin()

  const handover = useMutation({
    mutationFn: async () => {
      const body = {
        fromPsychologistId: from,
        toPsychologistId: to,
        assignment,
        ...(employeeIds.length > 0 ? { employeeIds } : {}),
        ...(fallback ? { fallbackPsychologistId: fallback } : {}),
      }
      return unwrap(
        await api.POST('/admin/handovers', {
          params: { header: { 'Idempotency-Key': idempotency.keyFor(body) } },
          body,
        }),
      ).data
    },
    onSuccess: async (result) => {
      idempotency.reset()
      setOpen(false)
      toast.success(`Đã chuyển ${result.employeeCount} nhân viên.`)
      onDone()
      await refresh()
    },
  })
  const error = handover.error instanceof ApiError ? handover.error : null
  const blocked = error?.code === 'ERR-ADM-006' ? error.details.filter((detail) => detail.id).length : 0
  const needsFallback = blocked > 0 || fallback !== ''
  const people = psychologists.data ?? []

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setFrom(fromId)
        setTo('')
        setFallback('')
        setProblem(null)
        handover.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <ArrowRightLeft aria-hidden />
          Chuyển giao{employeeIds.length > 0 ? ` (${employeeIds.length})` : ''}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Chuyển giao Tâm lý viên</DialogTitle>
          <DialogDescription>
            {employeeIds.length > 0
              ? `Áp dụng cho ${employeeIds.length} nhân viên đã chọn.`
              : 'Áp dụng cho toàn bộ nhân viên của Tâm lý viên đang phụ trách.'}{' '}
            Hồ sơ đang mở chuyển theo người mới.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (!from || !to) return setProblem('Hãy chọn cả người đang phụ trách và người nhận.')
            if (from === to) return setProblem('Người nhận phải khác người đang phụ trách.')
            setProblem(null)
            handover.mutate()
          }}
        >
          <SelectField label="Đang phụ trách" value={from} onChange={(event) => setFrom(event.target.value)}>
            <option value="">Chọn Tâm lý viên</option>
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.fullName}
                {person.isAbsent ? ' (đang vắng mặt)' : ''}
              </option>
            ))}
          </SelectField>
          <SelectField label="Chuyển sang" value={to} onChange={(event) => setTo(event.target.value)}>
            <option value="">Chọn Tâm lý viên</option>
            {people
              .filter((person) => person.id !== from)
              .map((person) => (
                <option key={person.id} value={person.id}>
                  {person.fullName}
                </option>
              ))}
          </SelectField>
          <fieldset className="grid gap-1">
            <legend className="mb-1 font-medium">Vai được chuyển</legend>
            <RadioGroup
              value={assignment}
              onValueChange={(value) => setAssignment(value as Assignment)}
              className="gap-0"
            >
              {(Object.keys(ASSIGNMENT_LABEL) as Assignment[]).map((value) => (
                <div key={value} className="flex min-h-11 items-center gap-2">
                  <RadioGroupItem id={`${id}-${value}`} value={value} />
                  <Label htmlFor={`${id}-${value}`}>{ASSIGNMENT_LABEL[value]}</Label>
                </div>
              ))}
            </RadioGroup>
          </fieldset>
          {needsFallback ? (
            <SelectField
              label="Người thay vào vai còn lại"
              value={fallback}
              hint={
                blocked > 0
                  ? `${blocked} nhân viên đang có người nhận ở vai còn lại. Chọn một Tâm lý viên khác giữ vai đó.`
                  : undefined
              }
              onChange={(event) => setFallback(event.target.value)}
            >
              <option value="">Chọn Tâm lý viên</option>
              {people
                .filter((person) => person.id !== from && person.id !== to)
                .map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.fullName}
                  </option>
                ))}
            </SelectField>
          ) : null}
          {problem ? <FormError>{problem}</FormError> : null}
          {handover.isError ? <FormError>{errorMessage(handover.error)}</FormError> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Để sau
              </Button>
            </DialogClose>
            <Button type="submit" disabled={handover.isPending}>
              Chuyển giao
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
