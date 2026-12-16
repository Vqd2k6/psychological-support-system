import { cn } from 'cn'

import { SEA_ICONS, type SeaIconName } from './seaIcons'

export type { SeaIconName }

/** Icon giấy cắt của Seahorses. Chỉ để trang trí: chữ đi kèm mang nghĩa, nên ảnh để alt rỗng. */
export function SeaIcon({ name, className }: { name: SeaIconName; className?: string }) {
  return (
    <img
      src={SEA_ICONS[name]}
      alt=""
      aria-hidden
      draggable={false}
      decoding="async"
      width={256}
      height={256}
      className={cn('size-6 shrink-0 object-contain select-none', className)}
    />
  )
}
