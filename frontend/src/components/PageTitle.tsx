import { useEffect, type ReactNode } from 'react'

import { cn } from 'cn'

type Props = {
  /** Chữ trên tab trình duyệt; mặc định bằng `children` nếu là chuỗi. */
  title?: string
  children: ReactNode
  className?: string
}

/** Tiêu đề `h1` của trang, đồng thời đặt `document.title`. */
export function PageTitle({ title, children, className }: Props) {
  const text = title ?? (typeof children === 'string' ? children : undefined)

  useEffect(() => {
    document.title = text ? `${text} · Seahorses` : 'Seahorses'
  }, [text])

  return (
    <h1 className={cn('text-[clamp(1.6rem,2.6vw,2.25rem)] leading-tight font-bold text-heading', className)}>
      {children}
    </h1>
  )
}
