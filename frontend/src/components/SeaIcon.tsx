import anchor from '@/assets/seahorses/icons/anchor.webp'
import boat from '@/assets/seahorses/icons/boat.webp'
import bubble from '@/assets/seahorses/icons/bubble.webp'
import coral from '@/assets/seahorses/icons/coral.webp'
import fish from '@/assets/seahorses/icons/fish.webp'
import kelp from '@/assets/seahorses/icons/kelp.webp'
import letter from '@/assets/seahorses/icons/letter.webp'
import scroll from '@/assets/seahorses/icons/scroll.webp'
import seahorse from '@/assets/seahorses/icons/seahorse.webp'
import shell from '@/assets/seahorses/icons/shell.webp'
import star from '@/assets/seahorses/icons/star.webp'
import ticket from '@/assets/seahorses/icons/ticket.webp'
import { cn } from 'cn'

const ICONS = { anchor, boat, bubble, coral, fish, kelp, letter, scroll, seahorse, shell, star, ticket }

export type SeaIconName = keyof typeof ICONS

/** Icon giấy cắt của Seahorses. Chỉ để trang trí: chữ đi kèm mang nghĩa, nên ảnh để alt rỗng. */
export function SeaIcon({ name, className }: { name: SeaIconName; className?: string }) {
  return (
    <img
      src={ICONS[name]}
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
