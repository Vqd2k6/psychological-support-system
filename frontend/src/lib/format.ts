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

/** Ngày dạng `YYYY-MM-DD` (không giờ) sang "14/12/2026". */
export function formatDate(date: string): string {
  const [year, month, day] = date.split('-')
  return year && month && day ? `${day}/${month}/${year}` : date
}

const VN_OFFSET = '+07:00'
const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: VN_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Mốc thời gian sang giá trị của ô `datetime-local` theo giờ Việt Nam ("2026-12-14T09:30"). */
export function toVnLocalInput(iso: string): string {
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.formatToParts(new Date(iso)).find((part) => part.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}

/** Giá trị ô `datetime-local` (người dùng nhập theo giờ Việt Nam) sang ISO có múi giờ, hoặc `null` nếu sai dạng. */
export function fromVnLocalInput(value: string): string | null {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? `${value}:00${VN_OFFSET}` : null
}

/** Ngày hôm nay theo giờ Việt Nam, dạng `YYYY-MM-DD`. */
export function vnToday(now: Date = new Date()): string {
  return toVnLocalInput(now.toISOString()).slice(0, 10)
}
