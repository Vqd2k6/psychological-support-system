import { describe, expect, it } from 'vitest'

import { readSse, type SseEvent } from './sse'

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
}

async function collect(chunks: string[]): Promise<SseEvent[]> {
  const events: SseEvent[] = []
  for await (const event of readSse(streamOf(chunks))) events.push(event)
  return events
}

describe('readSse', () => {
  it('đọc từng sự kiện theo tên và parse JSON', async () => {
    const events = await collect([
      'event: message_delta\ndata: {"delta":"Chào"}\n\n',
      'event: message_done\ndata: {"messageId":"m1","messageCount":1}\n\n',
    ])
    expect(events).toEqual([
      { event: 'message_delta', data: { delta: 'Chào' } },
      { event: 'message_done', data: { messageId: 'm1', messageCount: 1 } },
    ])
  })

  it('ghép được sự kiện bị cắt ở bất kỳ chỗ nào, kể cả giữa chữ có dấu', async () => {
    const text = 'event: message_delta\ndata: {"delta":"Mình nghe bạn"}\n\n'
    const bytes = new TextEncoder().encode(text)
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        // Từng byte một: cắt cả giữa ký tự UTF-8 nhiều byte.
        for (const byte of bytes) controller.enqueue(new Uint8Array([byte]))
        controller.close()
      },
    })
    const events: SseEvent[] = []
    for await (const event of readSse(stream)) events.push(event)
    expect(events).toEqual([{ event: 'message_delta', data: { delta: 'Mình nghe bạn' } }])
  })

  it('nhận \\r\\n, kể cả khi \\r và \\n nằm ở hai chunk', async () => {
    const events = await collect(['event: a\r\ndata: {"n":1}\r', '\n\r\n'])
    expect(events).toEqual([{ event: 'a', data: { n: 1 } }])
  })

  it('bỏ qua chú thích, ghép data nhiều dòng, mặc định tên "message"', async () => {
    const events = await collect([': giữ kết nối\n\n', 'data: {"a":\ndata: 1}\n\n'])
    expect(events).toEqual([{ event: 'message', data: { a: 1 } }])
  })

  it('bỏ sự kiện có JSON hỏng và sự kiện dở dang lúc luồng đóng', async () => {
    const events = await collect([
      'event: x\ndata: {hỏng\n\n',
      'event: y\ndata: {"ok":true}\n\n',
      'event: z\ndata: {"n":2}',
    ])
    expect(events).toEqual([{ event: 'y', data: { ok: true } }])
  })
})
