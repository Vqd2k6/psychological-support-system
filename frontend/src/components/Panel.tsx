import { useId, type ReactNode } from 'react'

/** Khối nội dung có tiêu đề `h2`, gắn bằng `aria-labelledby`. */
export function Panel({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  const fallback = useId()
  const headingId = id ?? `${fallback}-title`
  return (
    <section aria-labelledby={headingId} className="grid content-start gap-3 rounded-xl border bg-card p-4">
      <h2 id={headingId} className="text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  )
}
