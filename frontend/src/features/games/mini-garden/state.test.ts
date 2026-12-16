import { describe, expect, it } from 'vitest'

import { careProgress, EMPTY, parseJar, reduce, type Action, type Jar } from './state'

const run = (actions: Action[], from: Jar = EMPTY) => actions.reduce(reduce, from)
const careOnce: Action[] = [
  { type: 'bubble' },
  { type: 'bubble' },
  { type: 'bubble' },
  { type: 'feed' },
  { type: 'light' },
]

describe('hũ của Khu vườn nhỏ', () => {
  it('gieo hạt rồi qua đủ 3 bước thì mầm lớn thêm một giai đoạn', () => {
    const sown = run([{ type: 'sow', species: 'KELP' }])
    expect(sown).toEqual({ version: 1, species: 'KELP', stage: 0, step: 'blow', bubbles: 0 })
    expect(run([{ type: 'bubble' }, { type: 'bubble' }], sown)).toMatchObject({ step: 'blow', bubbles: 2 })
    expect(run([{ type: 'bubble' }, { type: 'bubble' }, { type: 'bubble' }], sown)).toMatchObject({
      step: 'feed',
      bubbles: 3,
    })
    expect(run(careOnce, sown)).toEqual({ version: 1, species: 'KELP', stage: 1, step: 'blow', bubbles: 0 })
  })

  it('bỏ qua thao tác sai thứ tự hoặc khi chưa gieo, đã nở', () => {
    const sown = run([{ type: 'sow', species: 'KELP' }])
    for (const action of [{ type: 'feed' }, { type: 'light' }] as const) expect(reduce(sown, action)).toBe(sown)
    const fed = run([{ type: 'bubble' }, { type: 'bubble' }, { type: 'bubble' }], sown)
    expect(reduce(fed, { type: 'bubble' })).toBe(fed)
    expect(reduce(fed, { type: 'light' })).toBe(fed)
    expect(reduce(sown, { type: 'sow', species: 'PEARL' })).toBe(sown)
    expect(reduce(EMPTY, { type: 'bubble' })).toBe(EMPTY)

    const bloomed = run([...careOnce, ...careOnce, ...careOnce], sown)
    expect(bloomed).toMatchObject({ stage: 3, step: 'blow', bubbles: 0 })
    expect(run(careOnce, bloomed)).toBe(bloomed)
    expect(reduce(bloomed, { type: 'reset' })).toBe(EMPTY)
  })

  it('tính phần trăm tiến độ liên tục từ 0 tới 100 qua từng bước nhỏ và lúc sưởi đèn', () => {
    expect(careProgress(EMPTY)).toBe(0)
    const sown = run([{ type: 'sow', species: 'KELP' }])
    expect(careProgress(sown)).toBe(0)
    const b1 = run([{ type: 'bubble' }], sown)
    expect(careProgress(b1)).toBe(6.7)
    const feed = run([{ type: 'bubble' }, { type: 'bubble' }, { type: 'bubble' }], sown)
    expect(careProgress(feed)).toBe(20)
    const light = run([{ type: 'feed' }], feed)
    expect(careProgress(light, 0)).toBe(26.7)
    expect(careProgress(light, 0.5)).toBe(30)
    expect(careProgress(light, 1)).toBe(33.3)
    const stage1 = run([{ type: 'light' }], light)
    expect(careProgress(stage1)).toBe(33.3)
    const bloomed = run([...careOnce, ...careOnce, ...careOnce], sown)
    expect(careProgress(bloomed)).toBe(100)
  })

  it('đọc lại hũ đã lưu, dữ liệu hỏng thì bắt đầu hũ trống', () => {
    const saved = { version: 1, species: 'PEARL', stage: 2, step: 'light', bubbles: 3 }
    expect(parseJar(JSON.parse(JSON.stringify(saved)))).toEqual(saved)
    expect(parseJar({ version: 1, species: 'TULIP', stage: 3, step: 'blow', bubbles: 0 })).toMatchObject({ stage: 3 })

    const broken: unknown[] = [
      null,
      'KELP',
      [],
      {},
      { ...saved, version: 2 },
      { ...saved, species: 'ROSE' },
      { ...saved, species: null },
      { ...saved, stage: 4 },
      { ...saved, stage: 1.5 },
      { ...saved, step: 'dance' },
      { ...saved, bubbles: '3' },
      { ...saved, step: 'blow', bubbles: 3 },
      { ...saved, step: 'feed', bubbles: 1 },
      { ...saved, stage: 3, step: 'feed' },
    ]
    for (const raw of broken) expect(parseJar(raw)).toBe(EMPTY)
  })
})
