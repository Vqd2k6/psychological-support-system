/**
 * Chat với trợ lý AI đang tạm ẩn theo yêu cầu khách hàng (D52): mã và API còn nguyên, chỉ giao diện không
 * mở. Build với VITE_AI_CHAT có giá trị thì hiện lại. Là hàm chứ không là hằng để test đổi được cờ.
 */
export function aiChatEnabled(): boolean {
  return Boolean(import.meta.env.VITE_AI_CHAT)
}
