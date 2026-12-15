import type { ReactNode } from 'react'

import activationLg from '@/assets/seahorses/scene-activation-1350.webp'
import activationSm from '@/assets/seahorses/scene-activation-768.webp'
import welcomeLg from '@/assets/seahorses/scene-welcome-1350.webp'
import welcomeSm from '@/assets/seahorses/scene-welcome-768.webp'
import { PageTitle } from '@/components/PageTitle'
import { Scene } from '@/components/Scene'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { cn } from 'cn'

const SCENES = {
  /** Chú cá ngựa đứng bên phải: thẻ đặt bên trái. */
  welcome: { image: { sm: welcomeSm, lg: welcomeLg }, place: 'md:justify-items-start' },
  /** Phong thư ở giữa: thẻ đặt giữa, như lá thư rút ra khỏi phong bì. */
  activation: { image: { sm: activationSm, lg: activationLg }, place: 'md:justify-items-center' },
}

/** Khung chung của các màn hình đăng nhập, kích hoạt và mật khẩu, đặt trên ảnh cảnh Seahorses. */
export function AuthCard({
  title,
  description,
  children,
  wide = false,
  scene = 'activation',
}: {
  title: string
  description?: ReactNode
  children: ReactNode
  wide?: boolean
  scene?: keyof typeof SCENES
}) {
  const { image, place } = SCENES[scene]
  return (
    <Scene image={image} className={cn('grid px-3 pt-28 pb-3 sm:px-6 sm:pb-6 md:p-10 lg:p-14', place)}>
      <Card className={cn('w-full', wide ? 'max-w-2xl' : 'max-w-md')}>
        <CardHeader>
          <PageTitle>{title}</PageTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </Scene>
  )
}
