/** Vẽ ảnh PNG bằng Canvas 2D (chứng chỉ, bản đồ năng lượng, thẻ quẻ), không thêm thư viện. */

import { saveBlob } from './download'

export const CANVAS_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

/**
 * Chia chữ thành các dòng vừa `maxWidth`. Giữ dấu xuống dòng của người viết; từ dài hơn cả một
 * dòng thì cắt giữa từ để không tràn ra ngoài ảnh.
 */
export function wrapLines(measure: (text: string) => number, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  // Dấu tiếng Việt dạng tổ hợp được gộp lại trước, để không bị cắt rời khi chia từ dài.
  for (const paragraph of text.normalize('NFC').split('\n')) {
    let line = ''
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const joined = line ? `${line} ${word}` : word
      if (measure(joined) <= maxWidth) {
        line = joined
        continue
      }
      if (line) lines.push(line)
      line = ''
      for (const char of word) {
        if (line && measure(line + char) > maxWidth) {
          lines.push(line)
          line = ''
        }
        line += char
      }
    }
    lines.push(line)
  }
  return lines
}

/** Vẽ đoạn chữ xuống dòng, trả về tọa độ `y` của dòng kế tiếp. */
export function drawWrapped(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): number {
  for (const line of wrapLines((value) => context.measureText(value).width, text, maxWidth)) {
    context.fillText(line, x, y)
    y += lineHeight
  }
  return y
}

export type Draw = (context: CanvasRenderingContext2D) => void

/** Vẽ ảnh PNG đúng kích thước. Ném lỗi nếu trình duyệt không tạo được ảnh. */
export async function renderPng(width: number, height: number, draw: Draw): Promise<Blob> {
  // Chữ vẽ trước khi phông tải xong sẽ ra phông mặc định.
  await document.fonts?.ready
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Trình duyệt không hỗ trợ tạo ảnh.')
  draw(context)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('Không tạo được ảnh.')
  return blob
}

/** Vẽ ảnh đúng kích thước rồi lưu xuống máy. Ném lỗi nếu trình duyệt không tạo được ảnh. */
export async function savePng(fileName: string, width: number, height: number, draw: Draw): Promise<void> {
  saveBlob(await renderPng(width, height, draw), fileName)
}
