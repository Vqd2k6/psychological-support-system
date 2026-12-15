import type { CSSProperties, ReactNode } from 'react'

import { cn } from 'cn'

export type SceneImage = {
  /** Ảnh rộng 768 px cho điện thoại. */
  sm: string
  /** Ảnh lớn cho màn từ 768 px trở lên; thiếu thì dùng ảnh nhỏ. */
  lg?: string
}

/**
 * Khung có ảnh cảnh giấy cắt làm nền (lớp `scene` trong styles/index.css).
 * Trình duyệt chỉ tải ảnh hợp với cỡ màn hình; ở chế độ tối ảnh được phủ màu sẫm.
 * Ảnh chỉ để trang trí: nội dung đặt trên thẻ giấy đặc bên trong.
 */
export function Scene({ image, className, children }: { image: SceneImage; className?: string; children?: ReactNode }) {
  const style = {
    '--scene-sm': `url("${image.sm}")`,
    ...(image.lg ? { '--scene-lg': `url("${image.lg}")` } : {}),
  } as CSSProperties
  return (
    <div className={cn('scene rounded-paper', className)} style={style} data-scene="">
      {children}
    </div>
  )
}
