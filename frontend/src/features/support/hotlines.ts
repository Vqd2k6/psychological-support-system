import { api } from '@/lib/api/client'
import { unwrap } from '@/lib/api/errors'

export const hotlinesQuery = {
  queryKey: ['public', 'sos-hotlines'] as const,
  queryFn: async () => unwrap(await api.GET('/public/sos-hotlines')).data,
  staleTime: 5 * 60_000,
}

/** Số gọi được: giữ chữ số và dấu +, bỏ khoảng trắng và dấu chấm. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}

/** Chỉ mở link http(s): danh sách do Quản trị nhập, không tin tuyệt đối. */
export function safeExternalUrl(raw: string | null): string | null {
  if (!raw) return null
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
  } catch {
    return null
  }
}
