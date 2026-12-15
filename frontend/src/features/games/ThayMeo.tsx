import { cn } from 'cn'

function Lantern({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 124)`}>
      <path d="M0 0v15m0 35v15" stroke="#85584e" strokeWidth="2" />
      <path fill="#d78372" d="M-9 15q-18 6-14 21 4 12 23 13 19-1 23-13 4-15-14-21Z" />
      <path d="M-6 16q-12 15 0 31m12-31q12 15 0 31" stroke="#f4b4a0" strokeWidth="2" fill="none" />
      <path d="M-9 16h18m-18 33h18" stroke="#a05b52" strokeWidth="3" />
    </g>
  )
}

/**
 * Thầy Mèo ngồi trước mái chùa màu biển, ôm ống xăm tre (vẽ theo prototype Seahorses).
 * Không truyền `shake` là cảnh chào; có `shake` thì ống xăm phóng to bên cạnh, rung mỗi lần lắc
 * và rơi ra một que khi đủ ba lần.
 */
export function ThayMeo({ shake }: { shake?: number }) {
  const shaking = shake !== undefined
  const count = shake ?? 0
  return (
    <svg viewBox="0 0 700 330" aria-hidden className="w-full max-w-xl rounded-paper shadow-paper dark:brightness-[.85]">
      <path fill="#dcece8" d="M0 0h700v330H0z" />
      <path fill="#c5dede" d="M0 145q107-82 222-10t244-1q123-69 234 9v187H0Z" />
      <path fill="#8eb9b6" d="M0 207q94-54 197-5t254-11q127-42 249 11v128H0Z" />
      <path fill="#e9cf9e" d="M0 267q169-50 349-17t351 6v74H0Z" />
      <path fill="#f6eedb" d="M0 295q117-28 265-7t435-7v49H0Z" />
      <g>
        <path fill="#b77567" d="M109 107h19v140h-19zm463 0h19v140h-19z" />
        <path fill="#d2917d" d="M118 126h461v10H118z" />
        <path fill="#1f5e7b" d="M87 72q25 16 74 6l189-39 189 39q49 10 74-6-12 30-64 37H151Q99 102 87 72Z" />
        <path fill="#6299a4" d="M104 84q25 8 58 2l188-39 188 39q33 6 58-2-18 14-48 16H152q-30-2-48-16Z" />
        <path fill="#fff0cf" d="M329 85q21-11 42 0v27h-42Z" />
        <path d="M339 101q11-13 22 0" stroke="#c0836f" fill="none" strokeWidth="2" />
      </g>
      <Lantern x={154} />
      <Lantern x={546} />
      <ellipse cx="350" cy="273" rx="113" ry="21" fill="#d48d7b" />

      <g transform={shaking ? 'translate(-88 0)' : undefined}>
        <path fill="#e7aa67" d="M408 233q52-9 49-35-2-11-13-8-7 1-7 9 0 11-27 15Z" />
        <path fill="#efba79" d="M310 207q-29 14-32 43 6 21 72 21t72-21q-3-29-32-43Z" />
        <path fill="#ffe5ac" d="M321 219q29-11 58 0l7 34q-36 14-72 0Z" />
        <path
          fill="#f3c183"
          d="M289 163l-8-41q-1-12 10-8l37 22q22-6 44 0l37-22q11-4 10 8l-8 41q13 13 11 29-3 36-72 36t-72-36q-2-16 11-29Z"
        />
        <path fill="#e7978d" d="m292 124 27 17-23 11Zm116 0-27 17 23 11Z" />
        <path fill="#3c7889" d="M319 142q-6-23 10-34 21-13 42 0 16 11 10 34Z" />
        <path fill="#6da4a7" d="M311 144q39-15 78 0l-4 9q-35-10-70 0Z" />
        <circle cx="350" cy="121" r="6" fill="#f6d185" />
        <g fill="#ffe6b8">
          <ellipse cx="335" cy="198" rx="18" ry="12" />
          <ellipse cx="365" cy="198" rx="18" ry="12" />
        </g>
        <g fill="none" stroke="#604c43" strokeWidth="3" strokeLinecap="round">
          <path d="M315 177q8 8 16 0m38 0q8 8 16 0" />
          <path d="M340 201q6 6 10 0 4 6 10 0m-64-12 13 3m-11 3 11 1m82-4 13-3m-13 7 11-1" />
        </g>
        <path d="m345 193 10 0-5 5Z" fill="#af695f" />
        <ellipse cx="312" cy="192" rx="7" ry="4" fill="#ed9e8c" />
        <ellipse cx="388" cy="192" rx="7" ry="4" fill="#ed9e8c" />
        {shaking ? (
          <path
            d={count >= 3 ? 'M324 246q2-14 17-18m35 18q-2-14-17-18' : 'M327 245q5-5 18-11m28 11q-5-5-18-11'}
            fill="none"
            stroke="#c98c57"
            strokeWidth="9"
            strokeLinecap="round"
          />
        ) : null}
      </g>

      <g transform={shaking ? 'translate(-81 -112) scale(1.5)' : undefined}>
        {/* Đổi `key` mỗi lần lắc để hoạt ảnh chạy lại. */}
        <g
          key={count}
          className={cn(
            'origin-bottom [transform-box:fill-box]',
            count > 0 && 'animate-rattle motion-reduce:animate-none',
          )}
        >
          <path
            d="m332 230-7-29m31 27 6-32m-15 31-2-36m19 40 10-28"
            stroke="#b9834e"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path d="M319 225h63l-8 48q-24 10-47 0Z" fill="#c99859" stroke="#885e39" strokeWidth="2" />
          <ellipse cx="350.5" cy="225" rx="31.5" ry="7" fill="#93623c" />
          <path d="m334 232 5 42m23-43-4 43" stroke="#ecc182" strokeWidth="2" />
          <path d="M323 240q28 10 55 0m-53 20q24 9 51 0" stroke="#f6d28d" fill="none" strokeWidth="4" />
        </g>
      </g>

      {count > 0 ? (
        <g fill="#e2a455">
          <path d="M388 163l4 8 8 4-8 4-4 8-4-8-8-4 8-4Z" />
          <path d="M518 145l4 9 9 4-9 4-4 9-4-9-9-4 9-4Z" />
          <circle cx="509" cy="190" r="4" />
          <circle cx="406" cy="129" r="3" />
        </g>
      ) : null}
      {count >= 3 ? (
        <g>
          <rect x="437" y="140" width="12" height="71" rx="5" fill="#eabe80" stroke="#a66f47" strokeWidth="2" />
          <path d="M440 151h6m-6 6h6" stroke="#a66f47" strokeWidth="2" />
        </g>
      ) : null}
      <g fill="#fff6d9">
        <circle cx="66" cy="174" r="7" />
        <circle cx="81" cy="156" r="4" />
        <circle cx="620" cy="207" r="6" />
        <circle cx="636" cy="182" r="4" />
      </g>
    </svg>
  )
}
