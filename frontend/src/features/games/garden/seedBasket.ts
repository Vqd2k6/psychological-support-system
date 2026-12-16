import { readUserItem, writeUserItem } from '@/lib/userStorage'

import { isFlowerType, type FlowerType, type PickedFlower } from './flowers'

/**
 * Hoa mầm đã đọc, để Giỏ hoa có đủ mọi bông người chơi đã hái. Hoa mầm là lời nhắn mẫu của hệ
 * thống, server không ghi ai đã đọc, nên danh sách nằm ở trình duyệt theo từng tài khoản.
 */
export type SeedPick = {
  id: string
  flowerType: FlowerType
  content: string
  sampleReply: string
  pickedAt: string
}

const STORAGE = 'garden-seeds'

function isSeedPick(value: unknown): value is SeedPick {
  if (typeof value !== 'object' || value === null) return false
  const { id, flowerType, content, sampleReply, pickedAt } = value as Record<string, unknown>
  return (
    typeof id === 'string' &&
    isFlowerType(flowerType) &&
    typeof content === 'string' &&
    typeof sampleReply === 'string' &&
    typeof pickedAt === 'string' &&
    !Number.isNaN(Date.parse(pickedAt))
  )
}

export function readSeedPicks(userId: string): SeedPick[] {
  const raw = readUserItem(userId, STORAGE)
  return Array.isArray(raw) ? raw.filter(isSeedPick) : []
}

/** Thêm bông vừa đọc lên đầu giỏ; đọc lại một bông thì chỉ đổi giờ, không thêm bản thứ hai. */
export function addSeedPick(userId: string, flower: PickedFlower): SeedPick[] {
  const pick: SeedPick = {
    id: flower.id,
    flowerType: flower.flowerType,
    content: flower.content,
    sampleReply: flower.sampleReply ?? '',
    pickedAt: new Date().toISOString(),
  }
  const next = [pick, ...readSeedPicks(userId).filter((item) => item.id !== pick.id)]
  writeUserItem(userId, STORAGE, next)
  return next
}
