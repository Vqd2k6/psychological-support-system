import type { BannedKeywordChannel, UserStatus } from './queries'

export const USER_STATUS_LABEL: Record<UserStatus, string> = {
  PENDING: 'Chờ kích hoạt',
  ACTIVE: 'Đang hoạt động',
  DEACTIVATED: 'Đã khóa',
}

export const CHANNEL_LABEL: Record<BannedKeywordChannel, string> = {
  AI_CHAT: 'Chat AI',
  ASSESSMENT: 'Bài tự đánh giá',
  SECRET_GARDEN: 'Khu vườn bí mật',
}

/** Năm nhóm từ cấm (docs/04 mục 6.2). Nhóm 1 kích hoạt SOS nên mọi thay đổi phải xác nhận 2 bước. */
export const KEYWORD_GROUP_LABEL: Record<number, string> = {
  1: 'Nhóm 1 · Tự hại & nguy cơ an toàn (kích hoạt SOS)',
  2: 'Nhóm 2 · Xúc phạm, bắt nạt, thù ghét',
  3: 'Nhóm 3 · Thô tục, chửi thề',
  4: 'Nhóm 4 · 18+, bạo lực',
  5: 'Nhóm 5 · Spam, quảng cáo, lừa đảo',
}

export const AUDIT_CATEGORY_LABEL = { SECURITY: 'Bảo mật', ADMINISTRATION: 'Quản trị' } as const

/** Nhãn cho mã hành động trong nhật ký. Mã chưa có nhãn thì hiện nguyên mã. */
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  CONSENT_ACCEPTED: 'Đồng ý điều khoản',
  ACCOUNT_ACTIVATED: 'Kích hoạt tài khoản',
  STAFF_LOGIN: 'Đăng nhập (nhân sự vận hành)',
  LOGIN_LOCKED: 'Tạm khóa đăng nhập',
  LOGIN_UNLOCKED: 'Gỡ khóa đăng nhập',
  PASSWORD_CHANGED: 'Đổi mật khẩu',
  PASSWORD_RESET: 'Đặt lại mật khẩu',
  INVITATION_ISSUED: 'Cấp mã mời',
  USER_CREATED: 'Tạo tài khoản',
  USER_UPDATED: 'Sửa tài khoản',
  USER_DEACTIVATED: 'Khóa tài khoản',
  USER_REACTIVATED: 'Mở lại tài khoản',
  MANAGER_SCOPES_REPLACED: 'Đổi phạm vi xem của Quản lý',
  USER_IMPORT_COMMITTED: 'Import nhân sự',
  HANDOVER_COMPLETED: 'Chuyển giao Tâm lý viên',
  DEPARTMENT_CREATED: 'Tạo phòng ban',
  DEPARTMENT_UPDATED: 'Sửa phòng ban',
  DEPARTMENT_GROUP_CREATED: 'Tạo khối',
  DEPARTMENT_GROUP_UPDATED: 'Sửa khối',
  SYSTEM_CONFIG_CHANGED: 'Đổi thông số vận hành',
  SOS_HOTLINE_CREATED: 'Thêm đường dây nóng',
  SOS_HOTLINE_UPDATED: 'Sửa đường dây nóng',
  BANNED_KEYWORD_CREATED: 'Thêm từ khóa',
  BANNED_KEYWORD_UPDATED: 'Sửa từ khóa',
  QUICK_PROMPT_CREATED: 'Thêm câu gợi ý',
  QUICK_PROMPT_UPDATED: 'Sửa câu gợi ý',
  FORTUNE_QUOTE_CREATED: 'Thêm câu luận quẻ',
  FORTUNE_QUOTE_UPDATED: 'Sửa câu luận quẻ',
  ERASURE_REQUESTED: 'Tạo yêu cầu xóa sớm',
  ERASURE_REASSIGNED: 'Đổi người thực hiện xóa sớm',
  DASHBOARD_VIEWED: 'Xem dashboard',
  DASHBOARD_EXPORTED: 'Xuất báo cáo dashboard',
}

/** "2 giờ 15 phút" (tính theo giờ làm việc). */
export function formatWaiting(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest} phút`
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`
}

/** Đang bị tạm khóa đăng nhập (nhập sai mật khẩu nhiều lần)? */
export function isLoginLocked(lockedUntil: string | null): boolean {
  return lockedUntil !== null && Date.parse(lockedUntil) > Date.now()
}
