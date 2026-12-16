import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cn } from 'cn'
import { Ellipsis, Pencil, Send, Trash2, Undo2 } from 'lucide-react'
import { useRef, useState } from 'react'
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
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { meQuery } from '@/features/auth/session'
import { api } from '@/lib/api/client'
import { ApiError, errorMessage, unwrap } from '@/lib/api/errors'

import { chatPath } from './paths'
import { chatKeys, type ChatSessionDetail } from './queries'

/** Đủ để đổi tên hoặc xóa: dùng được cho cả phiên đang mở và một mục trong lịch sử. */
type SessionRef = { id: string; title: string }

type ControlledDialog = { session: SessionRef; open: boolean; onOpenChange: (open: boolean) => void }

function useRefreshSession(id: string) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chatKeys.session(id) }),
      queryClient.invalidateQueries({ queryKey: chatKeys.sessions }),
    ])
}

function RenameDialog({ session, open, onOpenChange }: ControlledDialog) {
  const refresh = useRefreshSession(session.id)
  const rename = useMutation({
    mutationFn: async (title: string) =>
      unwrap(await api.PATCH('/chat/sessions/{id}', { params: { path: { id: session.id } }, body: { title } })),
    onSuccess: async () => {
      await refresh()
      onOpenChange(false)
    },
  })
  const fieldError = rename.error instanceof ApiError ? rename.error.fieldErrors().title : undefined

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        rename.reset()
      }}
    >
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
        <Button size="sm" disabled={disabled}>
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
    <Button size="sm" variant="outline" disabled={disabled || retract.isPending} onClick={() => retract.mutate()}>
      <Undo2 aria-hidden />
      Thu hồi
    </Button>
  )
}

/**
 * Xóa vĩnh viễn, xác nhận 2 bước (FR-EMP-02). Chỉ quay về trang chat mới khi xóa đúng phiên đang mở;
 * xóa một mục khác trong lịch sử thì cuộc trò chuyện đang mở giữ nguyên.
 */
function DeleteDialog({ session, open, onOpenChange, activeId }: ControlledDialog & { activeId: string | undefined }) {
  const [confirmed, setConfirmed] = useState(false)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const remove = useMutation({
    mutationFn: async () => {
      const result = await api.DELETE('/chat/sessions/{id}', { params: { path: { id: session.id } } })
      unwrap(result)
    },
    onSuccess: async () => {
      setConfirmed(false)
      onOpenChange(false)
      queryClient.removeQueries({ queryKey: chatKeys.session(session.id) })
      await queryClient.invalidateQueries({ queryKey: chatKeys.sessions })
      toast.success('Đã xóa vĩnh viễn cuộc trò chuyện.')
      if (session.id === activeId) await navigate(chatPath(), { replace: true })
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setConfirmed(false)
        remove.reset()
        onOpenChange(next)
      }}
    >
      <DialogContent>
        {confirmed ? (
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
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Xóa “{session.title}”?</DialogTitle>
              <DialogDescription>
                Toàn bộ tin nhắn sẽ bị xóa khỏi hệ thống. Chỉ còn lại số đếm ẩn danh trong thống kê, không có nội dung.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Giữ lại</Button>
              </DialogClose>
              <Button variant="destructive" onClick={() => setConfirmed(true)}>
                Tiếp tục
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

const MENU_ITEM =
  'flex h-11 w-full items-center gap-2 rounded-md px-3 text-left font-display font-semibold hover:bg-accent hover:text-accent-foreground'

/**
 * Nút "⋯" mở Đổi tên và Xóa vĩnh viễn cho một phiên Lưu nội bộ. Hộp thoại nằm ngoài menu,
 * để menu đóng mà hộp thoại vẫn mở và focus quay về nút "⋯" khi đóng hộp thoại.
 */
export function SessionMenu({
  session,
  activeId,
  disabled = false,
  label = 'Tùy chọn cuộc trò chuyện',
  className,
}: {
  session: SessionRef
  activeId: string | undefined
  disabled?: boolean
  label?: string
  className?: string
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [dialog, setDialog] = useState<'rename' | 'delete' | null>(null)
  const opening = useRef(false)

  function choose(next: 'rename' | 'delete') {
    opening.current = true
    setMenuOpen(false)
    setDialog(next)
  }

  return (
    <>
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            disabled={disabled}
            aria-label={label}
            className={cn('shrink-0', className)}
          >
            <Ellipsis aria-hidden className="size-5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="paper w-52 p-1"
          onCloseAutoFocus={(event) => {
            // Hộp thoại sắp mở tự giữ focus; đừng kéo focus về nút "⋯" giữa chừng.
            if (opening.current) {
              event.preventDefault()
              opening.current = false
            }
          }}
        >
          <ul className="grid gap-0.5">
            <li>
              <button type="button" className={MENU_ITEM} onClick={() => choose('rename')}>
                <Pencil aria-hidden className="size-4" />
                Đổi tên
              </button>
            </li>
            <li>
              <button type="button" className={cn(MENU_ITEM, 'text-destructive')} onClick={() => choose('delete')}>
                <Trash2 aria-hidden className="size-4" />
                Xóa vĩnh viễn
              </button>
            </li>
          </ul>
        </PopoverContent>
      </Popover>
      <RenameDialog
        session={session}
        open={dialog === 'rename'}
        onOpenChange={(open) => setDialog(open ? 'rename' : null)}
      />
      <DeleteDialog
        session={session}
        activeId={activeId}
        open={dialog === 'delete'}
        onOpenChange={(open) => setDialog(open ? 'delete' : null)}
      />
    </>
  )
}

/**
 * Thao tác trên thanh tiêu đề của phiên đang mở. `busy`: AI đang trả lời hoặc đang xác nhận an toàn
 * (backend trả ERR-CHAT-006). Phiên SOS không có thao tác nào, kể cả thu hồi (FR-EMP-03).
 */
export function SessionHeaderActions({ session, busy }: { session: ChatSessionDetail; busy: boolean }) {
  const isPrivate = session.visibility === 'PRIVATE'
  return (
    <div className="flex items-center gap-1.5">
      {isPrivate && session.messageCount > 0 ? <SubmitDialog session={session} disabled={busy} /> : null}
      {session.visibility === 'SUBMITTED' ? <RetractButton session={session} disabled={busy} /> : null}
      {isPrivate ? <SessionMenu session={session} activeId={session.id} disabled={busy} /> : null}
    </div>
  )
}
