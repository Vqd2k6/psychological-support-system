/** Mọi mốc giờ hiển thị theo giờ Việt Nam, bất kể máy người dùng đặt múi giờ nào. */
export const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh'

const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VN_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** Ví dụ "14/12/2026, 09:30" (giờ Việt Nam). */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso))
}
