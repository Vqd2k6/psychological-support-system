/** Nạp ảnh từ `blob:` URL để vẽ lên canvas. Ảnh cùng nguồn nên canvas không bị khóa khi xuất PNG. */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Không đọc được ảnh.'))
    image.src = src
  })
}
