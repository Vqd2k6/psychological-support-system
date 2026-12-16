import { cn } from 'cn'

import type { Fortune } from './fortune'

/** Họa tiết mây sóng trang trí ở hai góc thẻ quẻ theo prototype Seahorses. */
export function FortuneCloudWave({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 44" aria-hidden className={cn('pointer-events-none select-none', className)}>
      <path
        d="M4 34Q28 12 48 25T94 23t54-3M10 41q27-13 50-6t61-7"
        fill="none"
        stroke="#b48666"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Thanh gỗ xăm nghiêng bên trái thẻ, khắc số quẻ và hạng quẻ. */
export function FortuneWoodStick({
  number,
  seal,
  woodTag,
  className,
}: {
  number: string
  seal: Fortune['seal']
  woodTag?: string | null
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 184 350"
      role="img"
      aria-label={`Quẻ số ${number}, ${seal}`}
      className={cn('block h-auto w-full', className)}
    >
      <g className="origin-center [transform-box:fill-box] motion-safe:animate-fortune-glints" fill="#b67a3c">
        <path d="M23 87l3 8 8 3-8 3-3 8-3-8-8-3 8-3Zm136 139 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" />
        <circle cx="165" cy="210" r="3" />
      </g>
      <g transform="rotate(-7 92 178)">
        <rect x="48" y="35" width="103" height="291" rx="15" fill="#93633a" opacity="0.28" />
        <rect x="41" y="28" width="103" height="291" rx="15" fill="#e8b878" stroke="#9d6941" strokeWidth="2" />
        <rect x="48" y="35" width="89" height="277" rx="10" fill="#f4c989" stroke="#d7a467" />
        <path d="M41 68V43q0-15 15-15h73q15 0 15 15v25Z" fill="#a44e42" />
        <path d="M48 58h89m-88 8h86" stroke="#efaa87" strokeWidth="1.5" />
        <path
          d="M55 79q9 47 4 84t4 134m63-218q-7 55-2 100t-4 116m-45 0q15-7 33-2"
          fill="none"
          stroke="#b9794a"
          opacity="0.48"
          strokeWidth="1.3"
        />
        <circle cx="92" cy="44" r="5" fill="#603a2b" />
        <path
          d="M92 46q-12-14-7-25 5-12 14-11 11 13-6 34m0 0 12-23"
          fill="none"
          stroke="#a54e44"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <g textAnchor="middle" fill="#603b27" fontFamily="var(--font-display), Georgia, serif" fontWeight="700">
          <text x="92" y="103" fontSize="12">
            QUẺ SỐ {number}
          </text>
          <path d="M62 116h60" stroke="#a9724b" />
          <text x="92" y="152" fontSize={seal.length > 8 ? '13.5' : '15'}>
            {seal}
          </text>
          {woodTag ? (
            <text x="92" y="182" fontSize="10" opacity="0.88">
              • {woodTag} •
            </text>
          ) : null}
        </g>
      </g>
    </svg>
  )
}

/** Minh họa Thầy Mèo đội mũ chùa nháy mắt vẫy tay ở góc phải trên thẻ quẻ. */
export function FortuneCatBust({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 180 158" aria-hidden className={cn('block h-auto w-full', className)}>
      <path fill="#7f9da0" opacity="0.25" d="M34 137q53-20 113 1 9 12-55 13-58 0-58-14Z" />
      <path fill="#eab376" d="M123 121q25-7 24 11-7 13-44 13H64q-20-2-19-14 8-20 44-22Z" />
      <path
        fill="#dd9b63"
        d="M45 52 35 20q-2-8 7-5l41 20 28 0 34-18q10-4 8 6l-7 33q12 15 10 37-3 37-63 38-59 0-62-37-2-20 14-42Z"
      />
      <path fill="#f9c88b" d="m46 48-7-27 39 19h36l35-18-7 32q12 14 9 35-4 33-58 34-54-1-57-34-2-21 10-41Z" />
      <path fill="#e7988e" d="m46 27 24 14-18 9Zm97 1-23 14 18 8Z" />
      <path fill="#26677f" d="M65 47q-4-27 27-29 31 0 30 29Z" />
      <path fill="#4d95a2" d="M58 51q36-13 70 0l-4 9q-31-8-62 0Z" />
      <circle cx="93" cy="33" r="5" fill="#ffdc83" />
      <ellipse cx="80" cy="96" rx="17" ry="12" fill="#ffe8b7" />
      <ellipse cx="105" cy="96" rx="17" ry="12" fill="#ffe8b7" />
      <ellipse cx="62" cy="93" rx="9" ry="5" fill="#e9998b" />
      <ellipse cx="124" cy="93" rx="9" ry="5" fill="#e9998b" />
      <path
        d="M66 77q7 8 14 0m7 27q5 5 7-1 5 5 10-1"
        fill="none"
        stroke="#69483d"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <ellipse cx="112" cy="76" rx="4" ry="6" fill="#69483d" />
      <circle cx="111" cy="74" r="1.4" fill="#fff" />
      <path fill="#bd746a" d="m89 94 10-1-5 6Z" />
      <path fill="#f8ce97" stroke="#cf925c" strokeWidth="2" d="M106 139q-9-10-5-22 1-9 12-12 9-2 10 5 0 8-8 12l6 14Z" />
      <g className="origin-center [transform-box:fill-box] motion-safe:animate-fortune-glints" fill="#bd8346">
        <path d="M20 64l3 7 7 3-7 3-3 7-3-7-7-3 7-3Zm144-25 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" />
        <circle cx="156" cy="67" r="3" />
        <circle cx="28" cy="51" r="3" />
      </g>
    </svg>
  )
}

/** Dấu mộc tròn đỏ của Thầy Mèo ở góc phải dưới thẻ quẻ. */
export function FortuneRoundSeal({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 150 150"
      role="img"
      aria-label="THẦY MÈO ĐÃ PHÁN • CẤM CÃI •"
      className={cn('block h-auto w-full', className)}
    >
      <g transform="rotate(-11 75 75)" fill="#9a413a">
        <circle cx="75" cy="75" r="62" fill="none" stroke="#9a413a" strokeWidth="3" strokeDasharray="29 2 13 1" />
        <circle cx="75" cy="75" r="56" fill="none" stroke="#9a413a" strokeWidth="1" />
        <g textAnchor="middle" fontFamily="var(--font-sans), Arial, sans-serif" fontWeight="700">
          <text x="75" y="52" fontSize="8">
            THẦY MÈO ĐÃ PHÁN
          </text>
          <text x="75" y="106" fontSize="9.5">
            • CẤM CÃI •
          </text>
        </g>
        <path d="M58 70V59l13 8h8l13-8v11q6 5 3 11-4 9-20 9t-20-9q-3-6 3-11Z" />
        <circle cx="68" cy="77" r="2" fill="#fff3dc" />
        <circle cx="82" cy="77" r="2" fill="#fff3dc" />
      </g>
    </svg>
  )
}
