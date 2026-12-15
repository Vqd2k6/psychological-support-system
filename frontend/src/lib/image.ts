/** Nạp ảnh cùng nguồn (tệp của ứng dụng hoặc `blob:` URL) để vẽ lên canvas mà canvas không bị khóa khi xuất PNG. */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Không đọc được ảnh.'))
    image.src = src
  })
}
