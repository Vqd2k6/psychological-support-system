import type {
  CaseStatus,
  ErasureStatus,
  EvaluationSource,
  IssueCategoryCode,
  PlanReviewState,
  ProgressStatus,
  SeverityLevel,
  SosOutcome,
  SosSummary,
} from './queries'

/**
 * Bộ phân loại của Phiếu Đánh giá chuẩn hóa (BR-06), chép từ docs/01 mục 6.2.
 * Dashboard Quản lý dùng lại các nhãn này; đổi chữ ở đây là đổi ở cả hai nơi.
 */
export const ISSUE_LABEL: Record<IssueCategoryCode, string> = {
  WORKLOAD: 'Quá tải & Áp lực thời gian',
  MOTIVATION: 'Suy giảm động lực & Ý nghĩa công việc',
  ROLE_AUTONOMY: 'Mơ hồ/Xung đột vai trò & Thiếu quyền chủ động',
  RECOGNITION_FAIRNESS: 'Ghi nhận, Công bằng & Kỳ vọng chưa rõ',
  RELATIONSHIP_ENV: 'Quan hệ đồng nghiệp, Cô lập & An toàn tâm lý',
  FATIGUE_HEALTH: 'Mệt mỏi, Cạn kiệt năng lượng & Mất ngủ',
  PERSONAL_EXTERNAL: 'Yếu tố ngoài công việc',
  SAFETY_RISK: 'Nguy cơ mất an toàn / Tự hại',
  STABLE_OTHER: 'Bình ổn / Tham vấn phát triển chung',
}

export const SEVERITY_LABEL: Record<SeverityLevel, string> = {
  L1_STABLE: 'L1 · Ổn định',
  L2_MILD: 'L2 · Nhẹ',
  L3_MODERATE: 'L3 · Trung bình',
  L4_HIGH: 'L4 · Cao',
  L5_CRITICAL: 'L5 · Khẩn cấp',
}

export const SEVERITY_HINT: Record<SeverityLevel, string> = {
  L1_STABLE: 'Không ghi nhận bất thường, duy trì tự chăm sóc.',
  L2_MILD: 'Có dấu hiệu căng thẳng ban đầu, cần theo dõi định kỳ.',
  L3_MODERATE: 'Ảnh hưởng rõ đến tinh thần/công việc, cần lập Kế hoạch hỗ trợ.',
  L4_HIGH: 'Dấu hiệu kiệt sức/bất ổn rõ rệt, cần ưu tiên can thiệp & rà soát sát.',
  L5_CRITICAL: 'Có yếu tố nguy cơ an toàn, ưu tiên xử lý tức thời & kết nối chuyển tuyến chuyên khoa.',
}

export const PROGRESS_LABEL: Record<ProgressStatus, string> = {
  NEW: 'Mới tiếp nhận & đánh giá ban đầu',
  IN_PROGRESS: 'Đang triển khai kế hoạch hỗ trợ',
  IMPROVING: 'Có tiến triển cải thiện tích cực',
  STABILIZED: 'Đã ổn định, sẵn sàng lưu trữ',
  NEEDS_FOLLOWUP: 'Cần tiếp tục theo dõi / Gia hạn / Chuyển tuyến',
}

export const SOURCE_LABEL: Record<EvaluationSource, string> = {
  CHAT: 'Phiên chat AI',
  ASSESSMENT: 'Bài tự đánh giá',
  MEETING: 'Buổi trao đổi trực tiếp',
  CHECKIN: 'Check-in',
}

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  PENDING_REVIEW: 'Chờ đọc',
  REVIEWED: 'Đã đọc',
  SCHEDULED: 'Đã đặt lịch',
  PLAN_ACTIVE: 'Đang có kế hoạch',
  ARCHIVED: 'Đã lưu trữ',
  FROZEN_OFFBOARDED: 'Đóng băng (đã nghỉ việc)',
  PURGED: 'Đã xóa định danh',
}

export const REVIEW_STATE_LABEL: Record<PlanReviewState, string> = {
  OVERDUE: 'Quá hạn',
  DUE_TODAY: 'Rà soát hôm nay',
  ON_TRACK: 'Đang thực hiện',
}

export const OUTCOME_LABEL: Record<SosOutcome, string> = {
  CONFIRMED_RISK: 'Xác nhận có nguy cơ',
  FALSE_POSITIVE: 'Dương tính giả',
}

export const SOS_SOURCE_LABEL: Record<SosSummary['source'], string> = {
  CHAT: 'Phiên chat',
  ASSESSMENT: 'Bài tự đánh giá',
}

export const AI_RISK_LABEL: Record<NonNullable<SosSummary['aiRiskLevel']>, string> = {
  HIGH_RISK: 'AI đánh giá nguy cơ cao',
  UNCERTAIN: 'AI chưa chắc chắn',
  TIMEOUT_FALLBACK: 'AI không trả lời kịp, ca được gửi thẳng',
}

export const ERASURE_STATUS_LABEL: Record<ErasureStatus, string> = {
  RECEIVED: 'Mới nhận',
  IN_PROGRESS: 'Đang xử lý',
  COMPLETED: 'Đã xóa',
  PARTIALLY_RETAINED: 'Đã xóa, giữ metadata SOS',
}

/** Nhật ký hồ sơ (audit nhóm CLINICAL). Mã lạ hiện nguyên văn. */
const TIMELINE_LABEL: Record<string, string> = {
  CHAT_SUBMITTED: 'Nhân viên gửi một phiên chat',
  CHAT_RETRACTED: 'Nhân viên thu hồi một phiên chat',
  ASSESSMENT_SUBMITTED: 'Nhân viên nộp bài tự đánh giá',
  ASSESSMENT_INVITED: 'Mời làm bài tự đánh giá',
  SUBMISSION_READ: 'Đánh dấu đã đọc một bài gửi',
  ADVICE_SENT: 'Gửi lời khuyên',
  EVALUATION_SAVED: 'Lưu phiếu đánh giá',
  APPOINTMENT_SET: 'Đặt lịch trao đổi',
  PLAN_SAVED: 'Lưu kế hoạch hỗ trợ',
  CHECKIN_SUBMITTED: 'Nhân viên gửi check-in',
  PRIVATE_NOTES_UPDATED: 'Sửa ghi chú chuyên môn',
  CASE_ARCHIVED: 'Lưu trữ hồ sơ',
  CASE_FROZEN: 'Đóng băng hồ sơ (nhân viên nghỉ việc)',
  CASE_HANDED_OVER: 'Chuyển giao Tâm lý viên phụ trách',
  CASE_PURGED: 'Xóa định danh',
  SOS_ESCALATED: 'Ca SOS được gửi cho Tâm lý viên',
  SOS_ESCALATED_TO_BACKUP: 'Ca SOS leo thang tới Tâm lý viên dự phòng',
  SOS_ADMIN_NOTIFIED: 'Báo Quản trị: ca SOS chưa được tiếp nhận',
  SOS_ACCEPTED: 'Tiếp nhận ca SOS',
  SOS_ACKNOWLEDGED: 'Kết luận ca SOS',
  SOS_REROUTED: 'Ca SOS được chuyển người nhận',
  ERASURE_EXECUTED: 'Thực hiện yêu cầu xóa sớm',
}

export function timelineLabel(action: string): string {
  return TIMELINE_LABEL[action] ?? action
}

const ACTOR_LABEL: Record<string, string> = {
  EMPLOYEE: 'Nhân viên',
  PSYCHOLOGIST: 'Tâm lý viên',
  ADMIN: 'Quản trị',
  SYSTEM: 'Hệ thống',
}

export function actorLabel(role: string | null): string {
  return role ? (ACTOR_LABEL[role] ?? role) : 'Hệ thống'
}
