import { describe, expect, it, vi } from 'vitest'

import * as download from './download'
import { savePng, wrapLines } from './canvas'

// Mỗi ký tự rộng 1 đơn vị, đủ để thử luật xuống dòng.
const measure = (text: string) => text.length

describe('wrapLines', () => {
  it('xuống dòng theo từ và giữ dấu xuống dòng của người viết', () => {
    expect(wrapLines(measure, 'một hai ba\n\nbốn', 7)).toEqual(['một hai', 'ba', '', 'bốn'])
  })

  it('cắt từ dài hơn một dòng và không tách dấu tiếng Việt', () => {
    expect(wrapLines(measure, 'ngủ'.normalize('NFD').repeat(2), 4)).toEqual(['ngủn', 'gủ'])
  })
})

describe('savePng', () => {
  it('vẽ đúng kích thước rồi lưu tệp PNG', async () => {
    const context = {} as CanvasRenderingContext2D
    const sizes: number[][] = []
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, callback) {
      sizes.push([this.width, this.height])
      callback(new Blob(['png'], { type: 'image/png' }))
    })
    const save = vi.spyOn(download, 'saveBlob').mockImplementation(() => {})
    const draw = vi.fn<(context: CanvasRenderingContext2D) => void>()

    await savePng('anh.png', 1000, 660, draw)

    expect(draw).toHaveBeenCalledWith(context)
    expect(sizes).toEqual([[1000, 660]])
    expect(save).toHaveBeenCalledWith(expect.any(Blob), 'anh.png')
    vi.restoreAllMocks()
  })
})
