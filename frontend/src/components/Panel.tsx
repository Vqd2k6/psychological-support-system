import { useId, type ReactNode } from 'react'

/** Khối nội dung có tiêu đề `h2`, gắn bằng `aria-labelledby`. */
export function Panel({
  title,
  action,
  children,
  id,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
  id?: string
}) {
  const fallback = useId()
  const headingId = id ?? `${fallback}-title`
  return (
    <section aria-labelledby={headingId} className="paper grid content-start gap-3 p-4 sm:p-5">
      {action ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={headingId} className="text-lg font-bold">
            {title}
          </h2>
          {action}
        </div>
      ) : (
        <h2 id={headingId} className="text-lg font-bold">
          {title}
        </h2>
      )}
      {children}
    </section>
  )
}
