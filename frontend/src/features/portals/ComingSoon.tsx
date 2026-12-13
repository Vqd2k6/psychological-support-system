import { Construction } from 'lucide-react'

import { PageTitle } from '@/components/PageTitle'
import { Card, CardContent } from '@/components/ui/card'

/** Trang tạm của bộ khung: thay bằng màn hình thật theo mã `SCR-*` ở docs/07 mục 2. */
export function ComingSoon({ code, title }: { code: string; title: string }) {
  return (
    <div className="grid gap-4">
      <PageTitle>{title}</PageTitle>
      <Card>
        <CardContent className="flex items-start gap-3">
          <Construction className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="grid gap-1">
            <p>Màn hình này đang được xây dựng.</p>
            <p className="text-sm text-muted-foreground">
              Đặc tả: docs/07 mục 2, mã <code className="font-mono">{code}</code>.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
