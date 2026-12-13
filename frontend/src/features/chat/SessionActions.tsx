import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Send, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { FormError } from '@/components/FormAlert'
import { FormField } from '@/components/FormField'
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
import { meQuery } from '@/features/auth/session'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'

import { chatKeys, type ChatSessionDetail } from './queries'

function useRefreshSession(id: string) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chatKeys.session(id) }),
      queryClient.invalidateQueries({ queryKey: chatKeys.sessions }),
    ])
}

function RenameDialog({ session }: { session: ChatSessionDetail }) {
  const [open, setOpen] = useState(false)
  const refresh = useRefreshSession(session.id)
  const rename = useMutation({
    mutationFn: async (title: string) =>
      unwrap(await api.PATCH('/chat/sessions/{id}', { params: { path: { id: session.id } }, body: { title } })),
    onSuccess: async () => {
      await refresh()
      setOpen(false)
    },
  })
  const fieldError = rename.error instanceof ApiError ? rename.error.fieldErrors().title : undefined

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        rename.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Pencil aria-hidden />
          Đổi tên
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            const title = String(new FormData(event.currentTarget).get('title') ?? '').trim()
            if (title) rename.mutate(title)
          }}
        >
          <DialogHeader>
            <DialogTitle>Đổi tên cuộc trò chuyện</DialogTitle>
            <DialogDescription>Tên chỉ để bạn dễ tìm lại, không gửi cho ai.</DialogDescription>
          </DialogHeader>
          <FormField
            label="Tên mới"
            name="title"
            defaultValue={session.title}
            maxLength={200}
            required
            error={fieldError}
          />
          {rename.isError && !fieldError ? <FormError>{errorMessage(rename.error)}</FormError> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Hủy
              </Button>
            </DialogClose>
            <Button type="submit" disabled={rename.isPending}>
              Lưu tên
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** FR-EMP-03: gửi cho Tâm lý viên chính, kèm xác nhận đồng thuận. */
function SubmitDialog({ session, disabled }: { session: ChatSessionDetail; disabled: boolean }) {
  const [open, setOpen] = useState(false)
  const { data: me } = useQuery(meQuery)
  const psychologist = me?.primaryPsychologist?.fullName
  const refresh = useRefreshSession(session.id)
  const submit = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/chat/sessions/{id}/submit', {
          params: { path: { id: session.id } },
          body: { consentConfirmed: true },
        }),
      ),
    onSuccess: async () => {
      await refresh()
      setOpen(false)
      toast.success('Đã gửi cuộc trò chuyện cho Tâm lý viên.')
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        submit.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button disabled={disabled}>
          <Send aria-hidden />
          Gửi cho Tâm lý viên
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Gửi cuộc trò chuyện cho Tâm lý viên?</DialogTitle>
          <DialogDescription>Đọc kỹ trước khi đồng ý.</DialogDescription>
        </DialogHeader>
        {psychologist ? (
          <ul className="grid list-disc gap-2 pl-5">
            <li>
              Tâm lý viên phụ trách <strong>{psychologist}</strong> sẽ đọc toàn bộ nội dung cuộc trò chuyện này.
            </li>
            <li>Sau khi gửi, cuộc trò chuyện chỉ còn để đọc, bạn không nhắn thêm được.</li>
            <li>Bạn chỉ thu hồi được khi Tâm lý viên chưa mở đọc.</li>
          </ul>
        ) : (
          <p>Bạn chưa có Tâm lý viên phụ trách nên chưa gửi được. Hãy liên hệ bộ phận nhân sự để được phân công.</p>
        )}
        {submit.isError ? <FormError>{errorMessage(submit.error)}</FormError> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Để sau</Button>
          </DialogClose>
          <Button disabled={!psychologist || submit.isPending} onClick={() => submit.mutate()}>
            Đồng ý gửi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RetractButton({ session, disabled }: { session: ChatSessionDetail; disabled: boolean }) {
  const refresh = useRefreshSession(session.id)
  const retract = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST('/chat/sessions/{id}/retract', { params: { path: { id: session.id } } })),
    onSuccess: async () => {
      await refresh()
      toast.success('Đã thu hồi. Cuộc trò chuyện trở về Lưu nội bộ.')
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.code === 'ERR-CHAT-004') {
        toast.error('Tâm lý viên đã mở đọc nên không thu hồi được nữa.')
        await refresh()
      } else {
        toast.error(errorMessage(error))
      }
    },
  })

  return (
    <Button variant="outline" disabled={disabled || retract.isPending} onClick={() => retract.mutate()}>
      <Undo2 aria-hidden />
      Thu hồi
    </Button>
  )
}

/** Xóa vĩnh viễn, xác nhận 2 bước (FR-EMP-02). */
function DeleteDialog({ session, disabled }: { session: ChatSessionDetail; disabled: boolean }) {
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const remove = useMutation({
    mutationFn: async () => {
      const result = await api.DELETE('/chat/sessions/{id}', { params: { path: { id: session.id } } })
      unwrap(result)
    },
    onSuccess: async () => {
      setStep(0)
      queryClient.removeQueries({ queryKey: chatKeys.session(session.id) })
      await queryClient.invalidateQueries({ queryKey: chatKeys.sessions })
      toast.success('Đã xóa vĩnh viễn cuộc trò chuyện.')
      await navigate('/employee/chat', { replace: true })
    },
  })

  return (
    <Dialog
      open={step > 0}
      onOpenChange={(next) => {
        setStep(next ? 1 : 0)
        remove.reset()
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" disabled={disabled}>
          <Trash2 aria-hidden />
          Xóa vĩnh viễn
        </Button>
      </DialogTrigger>
      <DialogContent>
        {step === 1 ? (
          <>
            <DialogHeader>
              <DialogTitle>Xóa cuộc trò chuyện này?</DialogTitle>
              <DialogDescription>
                Toàn bộ tin nhắn sẽ bị xóa khỏi hệ thống. Chỉ còn lại số đếm ẩn danh trong thống kê, không có nội dung.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Giữ lại</Button>
              </DialogClose>
              <Button variant="destructive" onClick={() => setStep(2)}>
                Tiếp tục
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Bạn chắc chắn chứ?</DialogTitle>
              <DialogDescription>Không khôi phục được sau khi xóa.</DialogDescription>
            </DialogHeader>
            {remove.isError ? <FormError>{errorMessage(remove.error)}</FormError> : null}
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Giữ lại</Button>
              </DialogClose>
              <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
                Xóa vĩnh viễn
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Thao tác theo trạng thái phiên. `busy`: AI đang trả lời hoặc đang xác nhận an toàn (backend trả ERR-CHAT-006). */
export function SessionActions({ session, busy }: { session: ChatSessionDetail; busy: boolean }) {
  const isPrivate = session.visibility === 'PRIVATE'
  return (
    <div className="flex flex-wrap gap-2">
      {isPrivate ? <RenameDialog session={session} /> : null}
      {isPrivate && session.messageCount > 0 ? <SubmitDialog session={session} disabled={busy} /> : null}
      {/* Phiên SOS không bao giờ có nút thu hồi (FR-EMP-03). */}
      {session.visibility === 'SUBMITTED' ? <RetractButton session={session} disabled={busy} /> : null}
      {isPrivate ? <DeleteDialog session={session} disabled={busy} /> : null}
    </div>
  )
}
