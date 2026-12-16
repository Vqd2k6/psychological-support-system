import { aiChatEnabled } from '@/lib/features'

export const CHAT_ARCHIVE_PATH = '/employee/chat-history'

/** Nơi xem phiên chat AI: trang chat, hoặc trang phiên cũ (chỉ đọc, xóa, thu hồi) khi chat đang ẩn. */
export function chatPath(sessionId?: string): string {
  const base = aiChatEnabled() ? '/employee/chat' : CHAT_ARCHIVE_PATH
  return sessionId ? `${base}/${sessionId}` : base
}
