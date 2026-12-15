/** Trái cây của Sinh tố cảm xúc: tên và màu nước cốt. Hình giấy cắt nằm ở BlendArt.tsx. */
export const FRUITS = [
  { id: 'strawberry', name: 'Dâu', color: '#f07998' },
  { id: 'banana', name: 'Chuối', color: '#f6db79' },
  { id: 'mango', name: 'Xoài', color: '#f7b555' },
  { id: 'pineapple', name: 'Dứa', color: '#f0cf77' },
  { id: 'blueberry', name: 'Việt quất', color: '#9994ce' },
  { id: 'orange', name: 'Cam', color: '#f5a062' },
] as const

export type Fruit = (typeof FRUITS)[number]
