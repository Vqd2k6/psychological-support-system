import { describe, expect, it } from 'vitest'

import { csvBlob, fileNameFrom } from './download'

describe('tải tệp', () => {
  it('đọc tên tệp từ Content-Disposition, ưu tiên filename*', () => {
    const plain = new Response(null, { headers: { 'Content-Disposition': 'attachment; filename="bao-cao.pdf"' } })
    expect(fileNameFrom(plain, 'x')).toBe('bao-cao.pdf')
    const encoded = new Response(null, {
      headers: { 'Content-Disposition': 'attachment; filename="a.csv"; filename*=UTF-8\'\'b%C3%A1o-c%C3%A1o.csv' },
    })
    expect(fileNameFrom(encoded, 'x')).toBe('báo-cáo.csv')
    expect(fileNameFrom(new Response(null), 'mac-dinh.csv')).toBe('mac-dinh.csv')
  })

  it('CSV có BOM và bọc ô có dấu phẩy hoặc ngoặc kép', async () => {
    const blob = csvBlob([
      ['full_name', 'email'],
      ['Lê, Minh', 'say "hi"'],
    ])
    // `Blob.text()` bỏ BOM khi giải mã, nên đọc thô.
    const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await blob.arrayBuffer())
    expect(text).toBe('﻿full_name,email\r\n"Lê, Minh","say ""hi"""\r\n')
  })
})
