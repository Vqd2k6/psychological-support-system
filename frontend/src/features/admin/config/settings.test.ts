import { describe, expect, it } from 'vitest'

import { intProblem, SETTINGS, timesProblem, workingHoursProblems, type IntSetting } from './settings'

const base = { timezone: 'Asia/Ho_Chi_Minh', days: [1, 2, 3, 4, 5], holidays: ['2026-09-02'] }

describe('thông số vận hành', () => {
  it('số nguyên theo đúng khoảng của backend', () => {
    const step = SETTINGS.sos_escalation_step_minutes as IntSetting
    expect(intProblem(step, '5')).toBeNull()
    expect(intProblem(step, '240')).toBeNull()
    expect(intProblem(step, '4')).toBe('Nhập từ 5 đến 240 phút.')
    expect(intProblem(step, '7.5')).toBe('Hãy nhập một số nguyên.')
    expect(intProblem(step, '')).toBe('Hãy nhập một số nguyên.')
  })

  it('ca làm việc phải theo thứ tự và không chồng nhau', () => {
    const ok = {
      ...base,
      shifts: [
        ['08:00', '12:00'],
        ['13:30', '17:30'],
      ] as [string, string][],
    }
    expect(workingHoursProblems(ok)).toEqual({})
    expect(workingHoursProblems({ ...ok, days: [] })).toHaveProperty('days')
    expect(workingHoursProblems({ ...ok, shifts: [['12:00', '08:00']] })).toEqual({
      'shift-0': 'Giờ bắt đầu phải trước giờ kết thúc.',
    })
    expect(
      workingHoursProblems({
        ...ok,
        shifts: [
          ['08:00', '12:00'],
          ['11:00', '17:00'],
        ],
      }),
    ).toEqual({
      'shift-1': 'Ca này phải bắt đầu sau khi ca trước kết thúc.',
    })
    expect(workingHoursProblems({ ...ok, shifts: [['08:00', '']] })).toHaveProperty('shift-0')
  })

  it('mốc giờ email không trống, không trùng', () => {
    expect(timesProblem(['13:30', '08:00'])).toBeNull()
    expect(timesProblem([])).toBe('Cần ít nhất một mốc giờ.')
    expect(timesProblem(['08:00', '08:00'])).toBe('Có hai mốc giờ trùng nhau.')
    expect(timesProblem(['08:00', ''])).toBe('Hãy nhập đủ giờ và phút cho mọi mốc.')
  })
})
