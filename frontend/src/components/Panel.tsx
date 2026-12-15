import { useId, type ReactNode } from 'react'

/** Khối nội dung có tiêu đề `h2`, gắn bằng `aria-labelledby`. */
export function Panel({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  const fallback = useId()
  const headingId = id ?? `${fallback}-title`
  return (
    <section aria-labelledby={headingId} className="paper grid content-start gap-3 p-4 sm:p-5">
      <h2 id={headingId} className="text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  )
}
