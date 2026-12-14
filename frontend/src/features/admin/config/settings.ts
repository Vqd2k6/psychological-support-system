/**
 * Thông số vận hành: nhãn, đơn vị và giới hạn, khớp `backend/app/modules/configuration/registry.py`.
 * Khóa không có ở đây thì giao diện chỉ hiện giá trị, không cho sửa.
 */

export type IntSetting = { kind: 'int'; label: string; hint: string; min: number; max: number; unit: string }
export type Setting =
  | IntSetting
  | { kind: 'workingHours'; label: string; hint: string }
  | { kind: 'times'; label: string; hint: string; max: number }
  | { kind: 'choice'; label: string; hint: string; choices: Record<string, string> }

const int = (label: string, hint: string, min: number, max: number, unit: string): IntSetting => ({
  kind: 'int',
  label,
  hint,
  min,
  max,
  unit,
})

export const SETTINGS: Record<string, Setting> = {
  working_hours: {
    kind: 'workingHours',
    label: 'Giờ làm việc',
    hint: 'Dùng để tính thời gian chờ của ca SOS và câu báo ngoài giờ ở màn hình SOS.',
  },
  sos_escalation_step_minutes: int(
    'Bước leo thang SOS',
    'Sau mỗi khoảng này (tính trong giờ làm việc) mà ca SOS chưa được tiếp nhận, hệ thống báo người kế tiếp: Tâm lý viên dự phòng, rồi Quản trị.',
    5,
    240,
    'phút',
  ),
  sos_ai_confirm_timeout_action: {
    kind: 'choice',
    label: 'Khi AI không xác nhận kịp ca SOS',
    hint: 'Do đội kỹ thuật quản lý.',
    choices: { SEND_TO_PSYCHOLOGIST: 'Gửi thẳng cho Tâm lý viên' },
  },
  email_digest_times: {
    kind: 'times',
    label: 'Giờ gửi email đầu ca',
    hint: 'Các mốc trong ngày gửi email tổng hợp (nội dung trung tính) cho Tâm lý viên.',
    max: 6,
  },
  k_anonymity_threshold: int(
    'Ngưỡng ẩn danh (k)',
    'Nhóm ít hơn k người thì dashboard Quản lý ẩn số liệu, để không chỉ ra được một cá nhân.',
    5,
    100,
    'người',
  ),
  offboarding_retention_months: int(
    'Giữ hồ sơ sau khi nghỉ việc',
    'Hồ sơ của người đã nghỉ việc được đóng băng, hết thời hạn này thì tự xóa dữ liệu định danh và nội dung.',
    1,
    120,
    'tháng',
  ),
  erasure_legal_retention_months: int(
    'Giữ dấu vết ca SOS theo luật',
    'Khi xóa sớm, metadata leo thang SOS vẫn được giữ trong thời hạn này.',
    24,
    120,
    'tháng',
  ),
  erasure_due_hours: int('Hạn xử lý yêu cầu xóa sớm', 'Tính từ lúc Quản trị tạo yêu cầu.', 24, 720, 'giờ'),
  max_chat_turns_per_session: int(
    'Số lượt tối đa mỗi phiên chat AI',
    'Đủ lượt thì nhân viên mở phiên mới.',
    1,
    200,
    'lượt',
  ),
  dear_little_me_daily_quota: int('Lượt Dear Little Me mỗi ngày', 'Mỗi nhân viên.', 0, 20, 'lượt'),
  dear_little_me_image_ttl_seconds: int(
    'Thời gian giữ ảnh khuôn mặt',
    'Ảnh bị xóa sau khoảng này, tối đa 15 phút (900 giây).',
    60,
    900,
    'giây',
  ),
  secret_garden_daily_flower_limit: int('Số hoa được trồng mỗi ngày', 'Mỗi nhân viên.', 1, 50, 'bông'),
  secret_garden_daily_reply_limit: int('Số lời đáp mỗi ngày', 'Mỗi nhân viên.', 1, 100, 'lời đáp'),
  secret_garden_auto_hide_reports: int(
    'Số báo cáo để tự ẩn bài',
    'Bông hoa hoặc lời đáp bị ẩn khi đủ số người khác nhau báo cáo.',
    1,
    50,
    'báo cáo',
  ),
  secret_garden_abuse_same_author_24h: int(
    'Báo cáo nhắm vào cùng một tác giả trong 24 giờ',
    'Một người gửi đủ số báo cáo này thì bị tạm khóa quyền Báo cáo.',
    1,
    50,
    'báo cáo',
  ),
  secret_garden_abuse_total_1h: int(
    'Báo cáo bất kỳ trong 1 giờ',
    'Một người gửi đủ số báo cáo này thì bị tạm khóa quyền Báo cáo.',
    1,
    50,
    'báo cáo',
  ),
  secret_garden_abuse_lock_days: int(
    'Thời gian tạm khóa quyền Báo cáo',
    'Áp dụng khi chạm một trong hai ngưỡng trên.',
    1,
    90,
    'ngày',
  ),
}

export const SETTING_GROUPS: { title: string; keys: string[] }[] = [
  {
    title: 'SOS và giờ làm việc',
    keys: ['working_hours', 'sos_escalation_step_minutes', 'sos_ai_confirm_timeout_action', 'email_digest_times'],
  },
  {
    title: 'Dữ liệu và dashboard',
    keys: [
      'k_anonymity_threshold',
      'offboarding_retention_months',
      'erasure_legal_retention_months',
      'erasure_due_hours',
    ],
  },
  {
    title: 'Chat AI và Dear Little Me',
    keys: ['max_chat_turns_per_session', 'dear_little_me_daily_quota', 'dear_little_me_image_ttl_seconds'],
  },
  {
    title: 'Khu vườn bí mật',
    keys: [
      'secret_garden_daily_flower_limit',
      'secret_garden_daily_reply_limit',
      'secret_garden_auto_hide_reports',
      'secret_garden_abuse_same_author_24h',
      'secret_garden_abuse_total_1h',
      'secret_garden_abuse_lock_days',
    ],
  },
]

export function intProblem(setting: IntSetting, raw: string): string | null {
  if (!/^\d+$/.test(raw.trim())) return 'Hãy nhập một số nguyên.'
  const value = Number(raw)
  if (value < setting.min || value > setting.max) return `Nhập từ ${setting.min} đến ${setting.max} ${setting.unit}.`
  return null
}

export type WorkingHours = { timezone: string; days: number[]; shifts: [string, string][]; holidays: string[] }

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/
const DAY = /^\d{4}-\d{2}-\d{2}$/

export function isWorkingHours(value: unknown): value is WorkingHours {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return (
    typeof item.timezone === 'string' &&
    Array.isArray(item.days) &&
    item.days.every((day) => Number.isInteger(day)) &&
    Array.isArray(item.shifts) &&
    item.shifts.every(
      (shift) => Array.isArray(shift) && shift.length === 2 && shift.every((t) => typeof t === 'string'),
    ) &&
    Array.isArray(item.holidays) &&
    item.holidays.every((day) => typeof day === 'string')
  )
}

export function isTimes(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

/** Thứ Hai = 1 … Chủ Nhật = 7 (ISO), như backend. */
export const WEEKDAYS: [number, string][] = [
  [1, 'Thứ Hai'],
  [2, 'Thứ Ba'],
  [3, 'Thứ Tư'],
  [4, 'Thứ Năm'],
  [5, 'Thứ Sáu'],
  [6, 'Thứ Bảy'],
  [7, 'Chủ Nhật'],
]

/** Lỗi theo ô của giờ làm việc; rỗng là hợp lệ. Khóa `shift-i` gắn vào ca thứ i. */
export function workingHoursProblems(value: WorkingHours): Record<string, string> {
  const found: Record<string, string> = {}
  if (value.days.length === 0) found.days = 'Hãy chọn ít nhất một ngày làm việc.'
  if (value.shifts.length === 0) found.shifts = 'Cần ít nhất một ca.'
  value.shifts.forEach(([start, end], index) => {
    if (!CLOCK.test(start) || !CLOCK.test(end)) found[`shift-${index}`] = 'Hãy nhập đủ giờ bắt đầu và kết thúc.'
    else if (start >= end) found[`shift-${index}`] = 'Giờ bắt đầu phải trước giờ kết thúc.'
    else if (index > 0) {
      const previous = value.shifts[index - 1]
      if (previous && previous[1] > start) found[`shift-${index}`] = 'Ca này phải bắt đầu sau khi ca trước kết thúc.'
    }
  })
  if (value.holidays.some((day) => !DAY.test(day))) found.holidays = 'Có ngày nghỉ không hợp lệ.'
  return found
}

/** Mốc giờ gửi email: sắp xếp tăng dần trước khi gửi; trùng hoặc trống thì báo lỗi. */
export function timesProblem(times: string[]): string | null {
  if (times.length === 0) return 'Cần ít nhất một mốc giờ.'
  if (times.some((time) => !CLOCK.test(time))) return 'Hãy nhập đủ giờ và phút cho mọi mốc.'
  if (new Set(times).size !== times.length) return 'Có hai mốc giờ trùng nhau.'
  return null
}
