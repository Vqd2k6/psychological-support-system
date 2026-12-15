import { FormError } from '@/components/FormAlert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

/** Bản build của máy demo chạy AI gói miễn phí (VITE_FREE_AI_NOTICE, đi cùng `ALLOW_GEMINI_API_KEY`). */
const FREE_AI = Boolean(import.meta.env.VITE_FREE_AI_NOTICE)

type Props = {
  open: boolean
  pending: boolean
  error: string | null
  onAccept: () => void
  onDecline: () => void
  /** Cho test chọn bản build; mặc định đọc từ biến môi trường lúc build. */
  freeAi?: boolean
}

/**
 * Đồng thuận riêng trước khi gửi ảnh khuôn mặt tới nhà cung cấp AI (FR-GAME-01 bước 0, D7).
 * Đóng hộp thoại bằng Esc hay bấm ra ngoài cũng là không đồng ý: không gửi gì đi.
 */
export function ConsentDialog({ open, pending, error, onAccept, onDecline, freeAi = FREE_AI }: Props) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onDecline())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Trước khi tạo ảnh bằng AI</DialogTitle>
          <DialogDescription>
            Đọc kỹ năm điều dưới đây rồi chọn. Bạn rút lại đồng ý được bất cứ lúc nào.
          </DialogDescription>
        </DialogHeader>
        <ol className="grid list-[lower-alpha] gap-2 pl-6 text-sm">
          <li>Ảnh khuôn mặt là dữ liệu nhạy cảm.</li>
          <li>Ảnh hiện tại của bạn được gửi tới nhà cung cấp dịch vụ tạo ảnh AI bên ngoài (Google).</li>
          {freeAi ? (
            <li className="rounded-md bg-sunny p-2 text-sunny-foreground">
              <strong>Bản thử nghiệm:</strong> ảnh được gửi tới gói miễn phí của Google, Google có thể lưu và xem ảnh.
              Chỉ dùng ảnh khuôn mặt tổng hợp, không dùng ảnh thật.
            </li>
          ) : (
            <li>Nhà cung cấp bị ràng buộc không lưu và không dùng ảnh để huấn luyện AI.</li>
          )}
          <li>Ảnh trên máy chủ Seahorses tự xóa sau tối đa 15 phút, hoặc ngay khi ảnh đã về máy bạn.</li>
          <li>Bạn có thể không đồng ý mà vẫn chơi, bằng cách tự tải 2 ảnh. Khi đó ảnh không rời khỏi trình duyệt.</li>
        </ol>
        {error ? <FormError>{error}</FormError> : null}
        <DialogFooter>
          <Button variant="outline" onClick={onDecline} disabled={pending}>
            Không đồng ý — tự tải 2 ảnh
          </Button>
          <Button onClick={onAccept} disabled={pending}>
            Đồng ý và tiếp tục
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
