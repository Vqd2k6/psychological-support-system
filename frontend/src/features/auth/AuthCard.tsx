import type { ReactNode } from 'react'

import { PageTitle } from '@/components/PageTitle'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'

/** Khung chung của các màn hình đăng nhập, kích hoạt và mật khẩu. */
export function AuthCard({
  title,
  description,
  children,
  wide = false,
}: {
  title: string
  description?: ReactNode
  children: ReactNode
  wide?: boolean
}) {
  return (
    <div className={wide ? 'mx-auto max-w-2xl' : 'mx-auto max-w-md'}>
      <Card>
        <CardHeader>
          <PageTitle>{title}</PageTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </div>
  )
}
