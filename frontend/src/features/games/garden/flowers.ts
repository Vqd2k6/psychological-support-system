import type { components } from '@/lib/api/schema'

export type FlowerType = components['schemas']['FlowerType']
export type PickedFlower = components['schemas']['GardenFlower']
export type MyFlower = components['schemas']['MyFlower']
export type InboxReply = components['schemas']['InboxReply']
export type ReportTarget = components['schemas']['ReportTarget']
export type ReportReason = components['schemas']['ReportCreateRequest']['reason']

export const MAX_TEXT = 280

/**
 * 5 loài hoa biển của docs/05 FR-GAME-04. Mã loài trong API giữ tên cũ (DAISY…);
 * hình nằm ở ReefArt.tsx.
 */
export const FLOWERS: { type: FlowerType; label: string }[] = [
  { type: 'DAISY', label: 'Hoa cát vàng' },
  { type: 'TULIP', label: 'San hô hồng' },
  { type: 'SUNFLOWER', label: 'Sao biển' },
  { type: 'LAVENDER', label: 'Hải quỳ tím' },
  { type: 'CHERRY', label: 'Hoa bong bóng' },
]

export function labelOf(type: FlowerType): string {
  return FLOWERS.find((flower) => flower.type === type)?.label ?? 'Hoa biển'
}

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'NEGATIVE', label: 'Nội dung tiêu cực' },
  { value: 'HARASSMENT', label: 'Quấy rối' },
  { value: 'SPAM', label: 'Spam' },
  { value: 'INAPPROPRIATE', label: 'Không phù hợp' },
]

export const HIDDEN_LABEL = 'Bài này đã bị ẩn khỏi khu vườn chung'
export const REPORT_LOCKED = 'Tính năng báo cáo tạm thời không khả dụng.'
