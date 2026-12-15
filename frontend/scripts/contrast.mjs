/* eslint-disable no-console -- công cụ dòng lệnh: in kết quả ra terminal là việc chính của nó. */
// Kiểm độ tương phản WCAG 2.1 của bộ màu trong src/styles/index.css (NFR-UX-03).
// Chữ cần >= 4.5:1; viền ô nhập, vòng focus và nét biểu đồ cần >= 3:1.
// Kiểm thêm: khối màu tối chọn tay ([data-theme='dark']) và khối theo hệ điều hành phải giống hệt nhau.
// Chạy: node scripts/contrast.mjs (nằm trong npm run lint).
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/styles/index.css', import.meta.url), 'utf8')

function block(selector) {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`Không thấy khối ${selector}`)
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start))
  const vars = {}
  for (const [, name, value] of body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) vars[name] = value.toLowerCase()
  return vars
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const TEXT = 4.5
const UI = 3
// [chữ hoặc nét, nền, ngưỡng]
const PAIRS = [
  ['foreground', 'background', TEXT],
  ['foreground', 'card', TEXT],
  ['card-foreground', 'card', TEXT],
  ['popover-foreground', 'popover', TEXT],
  ['heading', 'background', TEXT],
  ['heading', 'header', TEXT],
  ['foreground', 'header', TEXT],
  ['muted-foreground', 'header', TEXT],
  ['primary', 'header', TEXT],
  ['heading', 'card', TEXT],
  ['primary', 'background', TEXT],
  ['primary', 'card', TEXT],
  ['primary-foreground', 'primary', TEXT],
  ['secondary-foreground', 'secondary', TEXT],
  ['muted-foreground', 'muted', TEXT],
  ['muted-foreground', 'background', TEXT],
  ['muted-foreground', 'card', TEXT],
  ['muted-foreground', 'secondary', TEXT],
  ['accent-foreground', 'accent', TEXT],
  ['destructive', 'card', TEXT],
  ['destructive', 'background', TEXT],
  ['destructive-foreground', 'destructive', TEXT],
  ['sos', 'sos-bg', TEXT],
  ['sos', 'card', TEXT],
  ['peach-foreground', 'peach', TEXT],
  ['lavender-foreground', 'lavender', TEXT],
  ['sunny-foreground', 'sunny', TEXT],
  ['sky-foreground', 'sky', TEXT],
  ['input', 'card', UI],
  ['input', 'background', UI],
  ['ring', 'card', UI],
  ['ring', 'background', UI],
  ['chart-line', 'card', UI],
  ['primary', 'muted', UI],
]

const light = block(':root')
const dark = block("[data-theme='dark']")
const system = block(":root:not([data-theme='light'])")

let failed = 0
for (const [name, palette] of [
  ['sáng', light],
  ['tối', dark],
]) {
  for (const [fg, bg, min] of PAIRS) {
    if (!palette[fg] || !palette[bg]) {
      console.error(`✗ ${name}: thiếu --${palette[fg] ? bg : fg}`)
      failed++
      continue
    }
    const value = ratio(palette[fg], palette[bg])
    const ok = value >= min
    if (!ok) failed++
    if (!ok || process.argv.includes('--verbose'))
      console[ok ? 'log' : 'error'](
        `${ok ? '✓' : '✗'} ${name}: --${fg} trên --${bg} = ${value.toFixed(2)} (cần ${min})`,
      )
  }
}

for (const key of new Set([...Object.keys(dark), ...Object.keys(system)])) {
  if (dark[key] !== system[key]) {
    console.error(`✗ --${key} khác nhau giữa màu tối chọn tay (${dark[key]}) và theo hệ điều hành (${system[key]})`)
    failed++
  }
}

if (failed) {
  console.error(`${failed} cặp màu chưa đạt.`)
  process.exit(1)
}
console.log(`Độ tương phản: đạt ${PAIRS.length * 2} cặp ở cả hai chế độ.`)
