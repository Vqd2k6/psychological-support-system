import type { components } from '@/lib/api/schema'

export type FlowerType = components['schemas']['FlowerType']
export type PickedFlower = components['schemas']['GardenFlower']
export type MyFlower = components['schemas']['MyFlower']
export type MyPick = components['schemas']['MyPick']
export type ReefItem = components['schemas']['ReefItem']
export type InboxReply = components['schemas']['InboxReply']
export type ReportTarget = components['schemas']['ReportTarget']
export type ReportReason = components['schemas']['ReportCreateRequest']['reason']

export const MAX_TEXT = 280

/**
 * 10 loài hoa biển của docs/05 FR-GAME-04, dùng chung cho Khu vườn nhỏ. 5 loài đầu giữ mã cũ
 * trong API (DAISY…); hình nằm ở ReefArt.tsx.
 */
export const FLOWERS: { type: FlowerType; label: string; blurb: string }[] = [
  { type: 'DAISY', label: 'Hoa cát vàng', blurb: 'Nở vàng như nắng sớm trên cát.' },
  { type: 'TULIP', label: 'San hô hồng', blurb: 'Nhánh hồng vươn dần về phía ánh sáng.' },
  { type: 'SUNFLOWER', label: 'Sao biển', blurb: 'Năm cánh cam, nằm yên mà vững vàng.' },
  { type: 'LAVENDER', label: 'Hải quỳ tím', blurb: 'Xòe tua mềm đón dòng nước ấm.' },
  { type: 'CHERRY', label: 'Hoa bong bóng', blurb: 'Những quả bóng nhỏ lấp lánh trong nước.' },
  { type: 'KELP', label: 'Rong biển xanh', blurb: 'Lá dài đung đưa theo từng con sóng.' },
  { type: 'SEA_FAN', label: 'Quạt biển cam', blurb: 'Xòe ra như chiếc quạt lưới mỏng.' },
  { type: 'MUSHROOM', label: 'San hô nấm', blurb: 'Tròn mềm như một chiếc ô nhỏ.' },
  { type: 'SEA_LILY', label: 'Huệ biển', blurb: 'Cánh mảnh như lông vũ, uốn nhẹ trong nước.' },
  { type: 'PEARL', label: 'Sò ngọc trai', blurb: 'Giữ một viên ngọc sáng ở bên trong.' },
]

export function isFlowerType(value: unknown): value is FlowerType {
  return FLOWERS.some((flower) => flower.type === value)
}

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
