import type { components } from '@/lib/api/schema'

export type FlowerType = components['schemas']['FlowerType']
export type PickedFlower = components['schemas']['GardenFlower']
export type MyFlower = components['schemas']['MyFlower']
export type InboxReply = components['schemas']['InboxReply']
export type ReportTarget = components['schemas']['ReportTarget']
export type ReportReason = components['schemas']['ReportCreateRequest']['reason']

export const MAX_TEXT = 280

/** 5 loài hoa của docs/05 FR-GAME-04. */
export const FLOWERS: { type: FlowerType; emoji: string; label: string }[] = [
  { type: 'DAISY', emoji: '🌼', label: 'Cúc vàng' },
  { type: 'TULIP', emoji: '🌷', label: 'Tulip đỏ' },
  { type: 'SUNFLOWER', emoji: '🌻', label: 'Hướng dương' },
  { type: 'LAVENDER', emoji: '🪻', label: 'Oải hương' },
  { type: 'CHERRY', emoji: '🌸', label: 'Hoa anh đào' },
]

export function emojiOf(type: FlowerType): string {
  return FLOWERS.find((flower) => flower.type === type)?.emoji ?? '🌼'
}

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'NEGATIVE', label: 'Nội dung tiêu cực' },
  { value: 'HARASSMENT', label: 'Quấy rối' },
  { value: 'SPAM', label: 'Spam' },
  { value: 'INAPPROPRIATE', label: 'Không phù hợp' },
]

export const HIDDEN_LABEL = 'Bài này đã bị ẩn khỏi khu vườn chung'
export const REPORT_LOCKED = 'Tính năng báo cáo tạm thời không khả dụng.'
