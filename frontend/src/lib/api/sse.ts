/** Một sự kiện Server-Sent Events: tên (dòng `event:`) và dữ liệu đã parse JSON (các dòng `data:`). */
export interface SseEvent {
  event: string
  data: unknown
}

const LINE_BREAK = /\r\n|\r|\n/g

/**
 * Tách các dòng đã đủ. Phần còn lại (chưa có dấu xuống dòng) chờ chunk sau.
 * Một `\r` nằm cuối có thể là nửa đầu của `\r\n` chưa tới, nên cũng chờ.
 */
function splitLines(text: string, final: boolean): [string[], string] {
  const lines: string[] = []
  let start = 0
  for (const match of text.matchAll(LINE_BREAK)) {
    if (!final && match[0] === '\r' && match.index === text.length - 1) break
    lines.push(text.slice(start, match.index))
    start = match.index + match[0].length
  }
  return [lines, text.slice(start)]
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

/**
 * Đọc luồng `text/event-stream` thành từng sự kiện, theo phần cần dùng của chuẩn WHATWG.
 * Dùng cho endpoint `POST` trả SSE (chat), nơi `EventSource` không dùng được.
 *
 * - Sự kiện chỉ được phát khi gặp dòng trống; sự kiện dở dang lúc luồng đóng bị bỏ (đúng chuẩn).
 * - Dòng bắt đầu bằng `:` là chú thích (giữ kết nối), bỏ qua.
 * - `data` không phải JSON thì bỏ sự kiện đó, không làm vỡ cả luồng.
 *
 * Hủy bằng `AbortSignal` truyền cho `fetch`: khi đó lần đọc tiếp theo ném `AbortError`.
 */
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<SseEvent> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let name = ''
  let data: string[] = []
  try {
    for (;;) {
      const { done, value } = await reader.read()
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })
      const [lines, rest] = splitLines(buffer, done)
      buffer = rest
      for (const line of lines) {
        if (line === '') {
          const parsed = data.length > 0 ? parseJson(data.join('\n')) : undefined
          if (parsed !== undefined) yield { event: name || 'message', data: parsed }
          name = ''
          data = []
        } else if (!line.startsWith(':')) {
          const colon = line.indexOf(':')
          const field = colon === -1 ? line : line.slice(0, colon)
          let text = colon === -1 ? '' : line.slice(colon + 1)
          if (text.startsWith(' ')) text = text.slice(1)
          if (field === 'event') name = text
          else if (field === 'data') data.push(text)
        }
      }
      if (done) return
    }
  } finally {
    // Người đọc dừng sớm (break, lỗi): đóng luồng để trình duyệt nhả kết nối.
    await reader.cancel().catch(() => {})
  }
}
