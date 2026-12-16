import { useId } from 'react'

import type { ActiveRelaxActivity } from './activities'

function WaterDiorama() {
  const glassClip = useId()
  return (
    <svg viewBox="0 0 280 154" aria-hidden="true" className="relax-stage-art size-full">
      <defs>
        <clipPath id={glassClip}>
          <path d="M116 82h22l-3 33a4 4 0 0 1-4 3h-8a4 4 0 0 1-4-3Z" />
        </clipPath>
      </defs>

      {/* Lớp rong biển và san hô nền tạo chiều sâu giấy cắt */}
      <path
        className="relax-paper-layer"
        fill="#74b89d"
        d="M26 148c-8-22 6-38-4-62 12 14 14 34 8 62Zm14 0c-2-18 12-29 8-48 8 11 9 28-2 48Z"
      />
      <path
        className="relax-paper-layer"
        fill="#f0a291"
        d="M240 146q-15-13-11-26 3-7 8 2l4 11q2-12-2-23-1-8 5-6 6 7 3 25l8-9q7-3 5 4-6 10-13 15l-1 7Z"
      />

      {/* Làn sóng phía sau */}
      <path className="relax-paper-layer" fill="#9bd2cd" d="M0 124q64-16 134 2t146-6v34H0Z" />
      <path className="relax-paper-layer" fill="#6fb7ba" d="M0 137q76-12 146 3t134-4v18H0Z" />

      {/* Đường nét đứt nối 3 giọt nước (biểu thị 3 ngụm tương tác) */}
      <path
        d="M50 105q17-31 51-47"
        fill="none"
        stroke="#277993"
        strokeDasharray="3 4"
        strokeLinecap="round"
        strokeOpacity="0.45"
        strokeWidth="1.8"
      />

      {/* 3 giọt nước xếp vòng cung */}
      <g className="relax-art-drops">
        <g transform="translate(36 78) scale(0.72)">
          <path
            className="relax-paper-layer"
            d="M16 2C12 10 2 19 2 26a14 12 0 0 0 28 0C30 19 20 10 16 2Z"
            fill="#56c3e6"
            stroke="#176988"
            strokeWidth="2"
          />
          <path d="M9 24q0 5 4 7" fill="none" stroke="#fff8e9" strokeLinecap="round" strokeWidth="2.2" />
        </g>

        <g transform="translate(62 52) scale(0.82)">
          <path
            className="relax-paper-layer"
            d="M16 2C12 10 2 19 2 26a14 12 0 0 0 28 0C30 19 20 10 16 2Z"
            fill="#66cde9"
            stroke="#176988"
            strokeWidth="1.9"
          />
          <path d="M9 24q0 5 4 7" fill="none" stroke="#fff8e9" strokeLinecap="round" strokeWidth="2.2" />
        </g>

        <g transform="translate(91 36) scale(0.9)">
          <g className="relax-art-drop-lead">
            <path
              className="relax-paper-layer"
              d="M16 2C12 10 2 19 2 26a14 12 0 0 0 28 0C30 19 20 10 16 2Z"
              fill="#8de0f5"
              stroke="#176988"
              strokeWidth="1.8"
            />
            <path d="M9 24q0 5 4 7" fill="none" stroke="#fffdf6" strokeLinecap="round" strokeWidth="2.2" />
          </g>
        </g>
      </g>

      {/* Bọt khí nổi nhẹ từ ly nước */}
      <g fill="#f9f6ee" stroke="#5aa9bf" strokeWidth="1.4">
        <circle className="relax-art-bubble" cx="122" cy="65" r="3.4" />
        <circle className="relax-art-bubble relax-art-bubble-delay" cx="135" cy="49" r="2.6" />
        <circle className="relax-art-bubble relax-art-bubble-slow" cx="214" cy="62" r="4" />
      </g>

      {/* Cá ngựa vui vẻ uống nước bằng ống hút sọc */}
      <g className="relax-art-seahorse-sip">
        {/* Đuôi cuộn */}
        <path
          className="relax-paper-layer"
          fill="#e7a451"
          d="M189 107q-9 18-1 30 8 11 16 5 6-5 1-9-4-2-5 3-5-2-3-7 3-5 11-2 13 6 6 19-8 12-23 7-20-6-17-34Z"
        />
        {/* Gai lưng */}
        <path
          className="relax-paper-layer"
          fill="#d89455"
          d="m182 50 7-10 6 9 8-7 3 11 9-2-2 11 8 3-6 7 6 6-9 7 4 7-10 2 1 8-12 1Z"
        />
        {/* Vây lưng */}
        <path
          className="relax-paper-layer"
          fill="#f6cb82"
          d="M201 87q13-15 24-11 6 1 3 8l-7 5q7 1 5 6-2 5-17 7 10 3 6 7-5 4-17-3Z"
        />
        <path fill="none" stroke="#dca05e" strokeWidth="1.2" d="m203 97 18-16m-19 19 18-5m-19 7 12 4" />
        {/* Thân cá ngựa */}
        <path
          className="relax-paper-layer"
          fill="#f7bf73"
          d="M168 55q12-14 28-6 18 9 14 29-2 11-9 19-5 5-9 23-9 12-20 4-10-8-6-26l7-18-18 2q-12 0-13-8-1-7 7-6l11-2Z"
        />
        {/* Bụng sáng */}
        <path fill="#fae0a6" d="M175 82q6-1 13-4-2 11-7 19-7 14 5 26-9 6-16-2-6-9-1-23Z" />
        <path fill="none" stroke="#dba464" strokeWidth="1.3" d="M171 91q4 2 11 2m-14 8q5 3 11 3m-13 8q7 4 14 2" />
        {/* Má hồng & mắt cười */}
        <circle cx="177" cy="73" r="4.2" fill="#ed9b87" />
        <path fill="none" stroke="#594333" strokeLinecap="round" strokeWidth="2" d="M164 65q4-5 8 0" />

        {/* Ống hút sọc trắng-xanh nối từ ly tới đúng đầu mõm cá ngựa */}
        <path
          d="M126 110 129 77 143 73"
          fill="none"
          stroke="#fff8eb"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="4"
        />
        <path
          d="M126 110 129 77 143 73"
          fill="none"
          stroke="#2d95b8"
          strokeDasharray="3.5 4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="4"
        />

        {/* Ly nước trong */}
        <g className="relax-paper-layer">
          <path
            d="M116 82h22l-3 33a4 4 0 0 1-4 3h-8a4 4 0 0 1-4-3Z"
            fill="#e3f6fa"
            fillOpacity="0.9"
            stroke="#5ea3b8"
            strokeWidth="1.7"
          />
          <g clipPath={`url(#${glassClip})`}>
            <path d="M113 94q7-3 14 0t14 0v26h-28Z" fill="#59c6e7" />
            <path d="M113 94q7-3 14 0t14 0" fill="none" stroke="#a6e8f7" strokeWidth="1.8" />
          </g>
          <path
            d="M120 88l1.5 22"
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.85"
            strokeLinecap="round"
            strokeWidth="2"
          />
        </g>

        {/* Tay cá ngựa ôm ly */}
        <path d="M164 92q-13 6-26 2" fill="none" stroke="#f2ad61" strokeLinecap="round" strokeWidth="6.5" />
      </g>
    </svg>
  )
}

/** Tạo vòng vỏ sò 12 cánh đều nhau quanh tâm (cx, cy). */
function scallopedCirclePath(cx: number, cy: number, outerR: number, innerR: number, lobes = 12): string {
  const points: string[] = []
  for (let i = 0; i < lobes; i++) {
    const a1 = (i / lobes) * Math.PI * 2
    const aMid = ((i + 0.5) / lobes) * Math.PI * 2
    const a2 = ((i + 1) / lobes) * Math.PI * 2
    const x1 = cx + Math.cos(a1) * innerR
    const y1 = cy + Math.sin(a1) * innerR
    const xc = cx + Math.cos(aMid) * outerR
    const yc = cy + Math.sin(aMid) * outerR
    const x2 = cx + Math.cos(a2) * innerR
    const y2 = cy + Math.sin(a2) * innerR
    if (i === 0) points.push(`M${x1.toFixed(1)} ${y1.toFixed(1)}`)
    points.push(`Q${xc.toFixed(1)} ${yc.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`)
  }
  return `${points.join('')}Z`
}

const SCALLOP_RING = scallopedCirclePath(140, 82, 55, 47, 12)

function BreathDiorama() {
  return (
    <svg viewBox="0 0 280 154" aria-hidden="true" className="relax-stage-art size-full">
      {/* Rong biển mềm hai bên khung */}
      <path
        className="relax-paper-layer"
        fill="#82bea2"
        d="M26 148c-8-22 6-39-4-64 11 14 14 35 8 64Zm16 0c-2-18 11-29 7-49 9 12 9 29-2 49Z"
      />
      <path
        className="relax-paper-layer"
        fill="#82bea2"
        d="M254 148c8-22-6-39 4-64-11 14-14 35-8 64Zm-16 0c2-18-11-29-7-49-9 12-9 29 2 49Z"
      />
      {/* Sóng biển dịu phía dưới */}
      <path className="relax-paper-layer" fill="#a5d2dc" d="M0 128q68-14 140 0t140-4v30H0Z" />

      {/* Hào quang phập phồng theo nhịp thở */}
      <circle
        className="relax-art-breath-ring"
        cx="140"
        cy="82"
        r="56"
        fill="#e7f5ee"
        fillOpacity="0.45"
        stroke="#7eb7ab"
        strokeDasharray="5 4"
        strokeWidth="1.6"
      />

      {/* Huy chương vỏ sò 2 lớp giống BreathStudio */}
      <path className="relax-paper-layer" d={SCALLOP_RING} fill="#9dc8b7" />
      <circle className="relax-paper-layer" cx="140" cy="82" r="41" fill="#fbf2d9" stroke="#7fb3a6" strokeWidth="1.6" />

      {/* 4 chấm nhịp thở: Hít vào · Giữ hơi · Thở ra · Thả lỏng */}
      <g>
        <circle cx="140" cy="34" r="3.4" fill="#5aaec9" stroke="#fff9eb" strokeWidth="1.4" />
        <circle cx="188" cy="82" r="3.4" fill="#77bfa6" stroke="#fff9eb" strokeWidth="1.4" />
        <circle cx="140" cy="130" r="3.4" fill="#f0a894" stroke="#fff9eb" strokeWidth="1.4" />
        <circle cx="92" cy="82" r="3.4" fill="#e9c16d" stroke="#fff9eb" strokeWidth="1.4" />
      </g>

      {/* Bọt khí thở ra nhẹ nhàng */}
      <g fill="#f5fbf8" stroke="#73b5c4" strokeWidth="1.3">
        <circle className="relax-art-bubble" cx="113" cy="65" r="3.2" />
        <circle className="relax-art-bubble relax-art-bubble-delay" cx="105" cy="54" r="2.2" />
      </g>

      {/* Đệm san hô hồng */}
      <g className="relax-paper-layer">
        <ellipse cx="140" cy="109" rx="22" ry="6.5" fill="#f2b2a4" stroke="#d9897c" strokeWidth="1.3" />
        <circle cx="118" cy="110" r="2.2" fill="#e6b65a" />
        <circle cx="162" cy="110" r="2.2" fill="#e6b65a" />
      </g>

      {/* Cá ngựa ngồi thiền nhắm mắt thư thái */}
      <g className="relax-art-seahorse-breath">
        <path className="relax-paper-layer" fill="#d99453" d="m146 54 6-6 3 7 6-4 1 8 6 0-3 7 5 4-7 5Z" />
        <path
          className="relax-paper-layer"
          fill="#f6c474"
          d="M137 57q9-9 20-3 11 6 8 20-1 7-6 13-2 4-4 15-6 6-14 2-6-6-3-18l4-11-11 1q-8 0-9-5 0-5 5-5l8-1Z"
        />
        {/* Đuôi cuộn ngồi trên đệm */}
        <path fill="#e7a451" d="M142 98q12 0 13 7 1 5-6 6-5 0-5-4 0-2 3-2 1 0 1 2 4 0 3-3-1-3-8-2Z" />
        {/* Vây lưng nhẹ */}
        <path fill="#f8d493" d="M159 77q8-8 14-3 2 5-12 11Z" />
        {/* Bụng sáng */}
        <path fill="#fde4aa" d="M141 75q5-1 8-3-1 8-5 14-3 8 2 14-6 3-10-2-3-6 0-14Z" />
        {/* Má hồng & mắt nhắm an yên */}
        <circle cx="141" cy="70" r="3" fill="#ed9b87" />
        <path d="M134 64q3.5 3.5 7 0" fill="none" stroke="#594333" strokeLinecap="round" strokeWidth="1.8" />
        {/* Tay thả lỏng bình an */}
        <path
          d="M138 83q-7 6-12 3m20-3q6 5 11 2"
          fill="none"
          stroke="#eca75e"
          strokeLinecap="round"
          strokeWidth="4.6"
        />
      </g>
    </svg>
  )
}

function MovementDiorama() {
  return (
    <svg viewBox="0 0 280 154" aria-hidden="true" className="relax-stage-art size-full">
      {/* Cỏ biển & sóng nền ấm áp */}
      <path className="relax-paper-layer" fill="#9bc7b4" d="M0 124q70-15 140 0t140-3v33H0Z" />
      <path
        className="relax-paper-layer"
        fill="#76ae8c"
        d="M32 140c-5-16 6-26-1-42 8 10 10 24 5 42Zm216 0c5-16-6-26 1-42-8 10-10 24-5 42Z"
      />

      {/* Thảm tập san hô hồng */}
      <g className="relax-paper-layer">
        <path fill="#e79c93" d="m88 134 26-13h58l22 13Z" />
        <path fill="#f7c1b7" d="m95 133 21-10h52l18 10Z" />
      </g>

      {/* Đường cung nét đứt minh họa chuyển động xoay cổ & mở vai */}
      <g fill="none" stroke="#226680" strokeLinecap="round" strokeOpacity="0.65" strokeWidth="1.7">
        <path d="M100 84a22 22 0 0 1 8-22" strokeDasharray="3 3.5" />
        <path d="m103 63 5-1 1 5" />
        <path d="M180 84a22 22 0 0 0-8-22" strokeDasharray="3 3.5" />
        <path d="m177 63-5-1-1 5" />
      </g>

      {/* Tia sao lấp lánh khi vươn vai */}
      <g className="relax-art-sparkles" fill="#e5a638">
        <path className="relax-art-sparkle" d="m86 51 2.2 5.8 5.8 2.2-5.8 2.2L86 67l-2.2-5.8L78 59l5.8-2.2Z" />
        <path className="relax-art-sparkle relax-art-sparkle-delay" d="m194 49 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" />
        <circle className="relax-art-sparkle" cx="168" cy="36" r="2.4" fill="#fff6d2" />
      </g>

      {/* Cá ngựa vươn tay sảng khoái (đồng bộ MovementStudio) */}
      <g className="relax-art-stretch">
        {/* Đuôi cuộn */}
        <path
          className="relax-paper-layer"
          fill="#e6a658"
          d="M142 103q-9 14 1 22 6 5 10 1 3-3-2-5-2 0-2 3-5-3-1-7 5-4 10 2 5 9-3 15-8 7-19 1-15-8-8-29Z"
        />
        {/* Vây lưng */}
        <path className="relax-paper-layer" fill="#efad9c" d="M147 78q14-11 19-2 3 9-16 21Z" />
        {/* Thân */}
        <path
          className="relax-paper-layer"
          fill="#f5ba72"
          d="M132 64q15-6 20 10 3 11-3 21-4 7-7 17-8 9-18-1-9-11 1-28Z"
        />
        <path fill="#ffe1a1" d="M131 72q8-2 8 6-6 11-4 18 0 8 8 13-7 10-16 3-10-9-3-23Z" />
        <path fill="none" stroke="#dfa45f" strokeWidth="1.2" d="M126 86q4 3 9 3m-12 5q4 3 12 3m-11 5q5 3 12 3" />

        {/* Hai tay vươn cao qua đầu */}
        <path
          d="M127 83Q106 62 132 37m16 46q21-22-14-46"
          fill="none"
          stroke="#ecaa64"
          strokeLinecap="round"
          strokeWidth="6.8"
        />

        {/* Đầu & gai */}
        <path className="relax-paper-layer" fill="#e59d58" d="m126 52 3-9 7 5 6-5 3 7 9-1-2 8 8 4-7 6Z" />
        <path
          className="relax-paper-layer"
          fill="#f8c578"
          d="M124 55q7-9 17-5 12 3 13 14 1 9-10 12-8 1-14-5l-12 2q-9 0-10-5-1-5 6-6l7-2Z"
        />
        <circle cx="133" cy="65" r="3" fill="#efa393" />
        <path
          d="M125 59q3-3.5 6 0m-16 8q3 3 6 0"
          fill="none"
          stroke="#5d4936"
          strokeLinecap="round"
          strokeWidth="1.7"
        />
      </g>
    </svg>
  )
}

/** Minh họa tranh giấy cắt mô tả đúng hoạt động của từng thẻ Thư giãn. Chỉ trang trí (`aria-hidden`). */
export function RelaxCardArt({ activity }: { activity: ActiveRelaxActivity }) {
  if (activity === 'WATER') return <WaterDiorama />
  if (activity === 'BREATH') return <BreathDiorama />
  return <MovementDiorama />
}
