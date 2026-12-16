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

/** Đường dẫn 12 icon giấy cắt của Seahorses (ảnh vuông 256 px, nền trong suốt). */
export const SEA_ICONS = { anchor, boat, bubble, coral, fish, kelp, letter, scroll, seahorse, shell, star, ticket }

export type SeaIconName = keyof typeof SEA_ICONS
