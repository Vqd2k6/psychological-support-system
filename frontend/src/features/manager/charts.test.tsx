import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { BarList } from './charts'

describe('BarList', () => {
  it('xếp số dương trước, ô bị che ở giữa, ô bằng 0 sau cùng', () => {
    render(
      <BarList
        sorted
        label={(code) => code}
        cells={[
          { code: 'ZERO', count: 0, suppressed: false, reason: null },
          { code: 'MASKED', count: '<5', suppressed: true, reason: 'BELOW_K_THRESHOLD' },
          { code: 'SMALL', count: 6, suppressed: false, reason: null },
          { code: 'BIG', count: 12, suppressed: false, reason: null },
        ]}
      />,
    )
    const names = screen.getAllByRole('listitem').map((item) => item.textContent)
    expect(names).toEqual(['BIG12', 'SMALL6', 'MASKED<5', 'ZERO0'])
  })
})
