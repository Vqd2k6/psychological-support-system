/** Lưu một tệp nhận từ API về máy. Dùng object URL nên không vướng CSP `connect-src`. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  // Trình duyệt cần URL còn sống tới khi bắt đầu tải.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

/** Tên tệp trong `Content-Disposition` (`filename*=` hoặc `filename=`), nếu không có thì dùng `fallback`. */
export function fileNameFrom(response: Response, fallback: string): string {
  const header = response.headers.get('content-disposition') ?? ''
  const encoded = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)?.[1]
  if (encoded) {
    try {
      return decodeURIComponent(encoded.trim())
    } catch {
      // Sai mã hóa thì thử dạng thường bên dưới.
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header)?.[1]?.trim()
  return plain || fallback
}

/** Ghép các dòng thành CSV (UTF-8 có BOM để Excel đọc đúng tiếng Việt). */
export function csvBlob(rows: readonly (readonly string[])[]): Blob {
  const cell = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value)
  const text = rows.map((row) => row.map(cell).join(',')).join('\r\n')
  return new Blob(['﻿', text, '\r\n'], { type: 'text/csv;charset=utf-8' })
}
