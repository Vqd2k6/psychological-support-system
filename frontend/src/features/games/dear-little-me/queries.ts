import { queryOptions } from '@tanstack/react-query'

import { api, newIdempotencyKey } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'
import type { components } from '@/lib/api/schema'

export type Quota = components['schemas']['DearLittleMeQuota']

export const dlmKeys = { quota: ['dear-little-me', 'quota'] as const }

export const quotaQuery = queryOptions({
  queryKey: dlmKeys.quota,
  queryFn: async () => unwrap(await api.GET('/games/dear-little-me/quota')).data,
})

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024
const ACCEPTED = new Set(['image/png', 'image/jpeg', 'image/webp'])
export const ACCEPT_ATTRIBUTE = 'image/png,image/jpeg,image/webp'

/** Kiểm loại và cỡ ảnh ngay trong trình duyệt, trước khi gửi đi đâu (FR-GAME-01 bước 1). */
export function photoProblem(file: File): string | null {
  if (!ACCEPTED.has(file.type)) return 'Chỉ nhận ảnh JPEG, PNG hoặc WebP.'
  if (file.size > MAX_PHOTO_BYTES) return 'Ảnh tối đa 10 MB.'
  return null
}

export async function giveConsent(version: string): Promise<void> {
  unwrap(await api.PUT('/games/dear-little-me/consent', { body: { version } }))
}

export async function withdrawConsent(): Promise<void> {
  unwrap(await api.DELETE('/games/dear-little-me/consent'))
}

/**
 * Tạo ảnh lúc nhỏ rồi tải ngay về trình duyệt. Có ảnh trong tay thì xóa bản trên máy chủ luôn, không chờ
 * 15 phút: bưu thiếp được vẽ từ bản trong trình duyệt (và Redis dùng chung với phiên đăng nhập).
 */
export async function generateChildPhoto(file: File, signal: AbortSignal): Promise<Blob> {
  const form = new FormData()
  form.append('image', file)
  const { imageId, imageUrl } = unwrap(
    await api.POST('/games/dear-little-me/images', {
      params: { header: { 'Idempotency-Key': newIdempotencyKey() } },
      body: { image: '' },
      bodySerializer: () => form,
      signal,
    }),
  ).data
  try {
    const query = new URL(imageUrl, window.location.origin).searchParams
    return unwrap(
      await api.GET('/games/dear-little-me/images/{id}', {
        params: { path: { id: imageId }, query: { exp: Number(query.get('exp')), sig: query.get('sig') ?? '' } },
        parseAs: 'blob',
        signal,
      }),
    ) as Blob
  } finally {
    await discardImage(imageId)
  }
}

/** Xóa ảnh trên máy chủ. Hỏng thì thôi: ảnh vẫn tự hết hạn sau tối đa 15 phút. */
export async function discardImage(id: string): Promise<void> {
  try {
    await api.DELETE('/games/dear-little-me/images/{id}', { params: { path: { id } } })
  } catch {
    // Mất mạng: để Redis tự xóa khi hết hạn.
  }
}
