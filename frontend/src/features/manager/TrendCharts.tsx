import { useQueries } from '@tanstack/react-query'
import { useState, type KeyboardEvent, type PointerEvent } from 'react'

import { Panel } from '@/components/Panel'
import { errorMessage } from '@/lib/api/errors'
import { vnToday } from '@/lib/format'
import { cn } from 'cn'

import { overviewQuery, type Filters } from './queries'
import { aiEmployees, improvingRate, lastMonths, monthLabel, NO_DATA, niceMax, type Reading } from './trend'

const WIDTH = 320
const HEIGHT = 156
const PAD = { top: 14, right: 40, bottom: 24, left: 34 }
const PLOT_W = WIDTH - PAD.left - PAD.right
const PLOT_H = HEIGHT - PAD.top - PAD.bottom
// Tháng đầu và cuối lùi vào trong lưới, để chấm và chữ "ẩn" không chạm nhãn trục.
const INSET = 12
const X0 = PAD.left + INSET
const X_SPAN = PLOT_W - 2 * INSET
const number = new Intl.NumberFormat('vi-VN')

type Point = { label: string; longLabel: string; reading: Reading }

/** Các dãy tháng liền nhau có số: tháng bị che làm đứt đường, không nối qua. */
function runsOf(points: Point[]): number[][] {
  const runs: number[][] = []
  points.forEach((point, index) => {
    if (point.reading.value === null) return
    const last = runs.at(-1)
    if (last && last.at(-1) === index - 1) last.push(index)
    else runs.push([index])
  })
  return runs
}

type ChartProps = {
  title: string
  points: Point[]
  max: number
  tick: (value: number) => string
}

/**
 * Biểu đồ đường một dãy, một trục. Rê chuột hoặc dùng phím mũi tên để xem từng tháng (đường dọc theo tháng
 * gần nhất và tooltip); với trình đọc màn hình, khối này là thanh trượt chọn tháng và đọc giá trị qua
 * `aria-valuetext`. Bảng số bên dưới mang đủ giá trị.
 */
function LineChart({ title, points, max, tick }: ChartProps) {
  const [active, setActive] = useState<number | null>(null)
  const last = points.length - 1
  const x = (index: number) => X0 + (last === 0 ? X_SPAN / 2 : (index * X_SPAN) / last)
  const y = (value: number) => PAD.top + PLOT_H * (1 - value / max)
  const at = (index: number) => y(points[index]?.reading.value ?? 0)
  const runs = runsOf(points)
  const end = runs.at(-1)?.at(-1)
  const shown = active === null ? undefined : points[active]

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width === 0 || last === 0) return
    const position = ((event.clientX - box.left) / box.width) * WIDTH
    setActive(Math.min(last, Math.max(0, Math.round(((position - X0) / X_SPAN) * last))))
  }
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = active ?? last
    const moves: Record<string, number> = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: last }
    const next = moves[event.key]
    if (next === undefined) return
    event.preventDefault()
    setActive(Math.min(last, Math.max(0, next)))
  }

  return (
    <figure className="grid content-start gap-2">
      <figcaption className="font-semibold">{title}</figcaption>
      <div
        role="slider"
        aria-label={`${title}, chọn tháng`}
        aria-valuemin={1}
        aria-valuemax={points.length}
        aria-valuenow={(active ?? last) + 1}
        aria-valuetext={`${points[active ?? last]?.longLabel}: ${points[active ?? last]?.reading.text}`}
        tabIndex={0}
        onKeyDown={onKey}
        onFocus={() => setActive((current) => current ?? last)}
        onBlur={() => setActive(null)}
        className="relative rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="w-full overflow-visible"
          aria-hidden
          onPointerMove={pick}
          onPointerLeave={() => setActive(null)}
        >
          {[0, max / 2, max].map((value) => (
            <g key={value}>
              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y(value)}
                y2={y(value)}
                className="stroke-border"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 6}
                y={y(value)}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-muted-foreground text-[10px]"
              >
                {tick(value)}
              </text>
            </g>
          ))}
          {points.map((point, index) => (
            <text
              key={point.longLabel}
              x={x(index)}
              y={HEIGHT - 6}
              textAnchor="middle"
              className="fill-muted-foreground text-[10px]"
            >
              {point.label}
            </text>
          ))}
          {active !== null ? (
            <line
              x1={x(active)}
              x2={x(active)}
              y1={PAD.top}
              y2={PAD.top + PLOT_H}
              className="stroke-muted-foreground"
              strokeWidth={1}
            />
          ) : null}
          {runs
            .filter((run) => run.length > 1)
            .map((run) => (
              <path
                key={run[0]}
                data-segment=""
                d={run.map((index, step) => `${step === 0 ? 'M' : 'L'}${x(index)},${at(index)}`).join(' ')}
                fill="none"
                className="stroke-chart-line"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
          {points.map((point, index) =>
            point.reading.value === null ? (
              <text
                key={point.longLabel}
                x={x(index)}
                y={PAD.top + PLOT_H - 4}
                textAnchor="middle"
                className="fill-muted-foreground text-[10px]"
              >
                {point.reading.gap}
              </text>
            ) : (
              <circle
                key={point.longLabel}
                cx={x(index)}
                cy={at(index)}
                r={4}
                className="fill-chart-line stroke-card"
                strokeWidth={2}
              />
            ),
          )}
          {end !== undefined ? (
            <text
              x={x(end) + 8}
              y={at(end)}
              dominantBaseline="middle"
              className="fill-foreground text-[11px] font-semibold"
            >
              {points[end]?.reading.text}
            </text>
          ) : null}
        </svg>
        {shown && active !== null ? (
          <div
            aria-hidden
            className={cn(
              'pointer-events-none absolute top-0 rounded-md border bg-popover px-2 py-1 text-sm whitespace-nowrap shadow-sm',
              active === 0 ? 'translate-x-0' : active === last ? '-translate-x-full' : '-translate-x-1/2',
            )}
            style={{ left: `${(x(active) / WIDTH) * 100}%` }}
          >
            <strong className="block tabular-nums">{shown.reading.text}</strong>
            <span className="text-muted-foreground">{shown.longLabel}</span>
          </div>
        ) : null}
      </div>
    </figure>
  )
}

/**
 * FR-MGR-01 nhóm 1 và 4: xu hướng 6 tháng của phạm vi đang chọn. Mỗi tháng là một lần gọi `overview` theo kỳ
 * Tháng, nên số và quyết định che giống hệt khi xem riêng tháng đó (docs/08 mục 4.1).
 */
export function TrendPanel({ filters }: { filters: Filters }) {
  const today = vnToday()
  const months = lastMonths(filters.to < today ? filters.to : today)
  const results = useQueries({
    queries: months.map((month) =>
      overviewQuery({ scopeType: filters.scopeType, scopeId: filters.scopeId, periodType: 'MONTH', ...month }),
    ),
  })
  const failed = results.find((result) => result.isError)
  const loaded = results.flatMap((result) => (result.data ? [result.data] : []))

  let body
  if (failed) {
    body = (
      <p role="alert" className="text-destructive">
        {errorMessage(failed.error)}
      </p>
    )
  } else if (loaded.length < months.length) {
    body = (
      <p role="status" className="text-muted-foreground">
        Đang tải…
      </p>
    )
  } else {
    const rows = months.map((month, index) => {
      const data = loaded[index]
      return {
        label: monthLabel(month.from),
        longLabel: monthLabel(month.from, true),
        employees: data ? aiEmployees(data) : NO_DATA,
        rate: data ? improvingRate(data) : NO_DATA,
      }
    })
    const top = niceMax(Math.max(0, ...rows.map((row) => row.employees.value ?? 0)), 10)
    body = (
      <div className={cn('grid gap-4', results.some((result) => result.isPlaceholderData) && 'opacity-60')}>
        <div className="grid gap-6 md:grid-cols-2">
          <LineChart
            title="Nhân viên dùng trợ lý AI"
            points={rows.map((row) => ({ label: row.label, longLabel: row.longLabel, reading: row.employees }))}
            max={top}
            tick={(value) => number.format(value)}
          />
          <LineChart
            title="Hồ sơ đang cải thiện hoặc đã ổn định"
            points={rows.map((row) => ({ label: row.label, longLabel: row.longLabel, reading: row.rate }))}
            max={100}
            tick={(value) => `${value}%`}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          Đường đứt ở tháng không vẽ được: “ẩn” là số bị che để bảo vệ riêng tư, “—” là tháng chưa có phiếu đánh giá. Tỷ
          lệ tính trên phiếu mới nhất của mỗi hồ sơ trong tháng.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="mb-2 text-left font-semibold">Số liệu từng tháng</caption>
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th scope="col" className="py-1 pr-3 font-normal">
                  Tháng
                </th>
                <th scope="col" className="py-1 pr-3 text-right font-normal">
                  Nhân viên dùng AI
                </th>
                <th scope="col" className="py-1 text-right font-normal">
                  Cải thiện hoặc ổn định
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.longLabel} className="border-b last:border-0">
                  <th scope="row" className="py-1 pr-3 text-left font-normal">
                    {row.longLabel}
                  </th>
                  <td className="py-1 pr-3 text-right tabular-nums">{row.employees.text}</td>
                  <td className="py-1 text-right tabular-nums">{row.rate.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }
  return <Panel title="Xu hướng 6 tháng">{body}</Panel>
}
