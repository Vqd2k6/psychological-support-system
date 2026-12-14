import { AVATARS } from './avatars'

/** Thầy Mèo ôm ống xăm, vẽ đơn giản; thay bằng tranh của designer sau. */
export function ThayMeo({ shake = 0 }: { shake?: number }) {
  return (
    <svg viewBox="0 0 160 160" className="mx-auto size-44" aria-hidden>
      <circle cx="80" cy="80" r="78" className="fill-sunny" />
      <g transform="translate(30 4)">
        {AVATARS[0]!.shapes.map((shape, index) =>
          shape.kind === 'ellipse' ? (
            <ellipse key={index} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} fill={shape.fill} />
          ) : (
            <polygon key={index} points={shape.points.map((point) => point.join(',')).join(' ')} fill={shape.fill} />
          ),
        )}
      </g>
      {/* Đổi `key` mỗi lần lắc để hoạt ảnh chạy lại. */}
      <g key={shake} className={shake ? 'animate-rattle origin-[80px_130px] motion-reduce:animate-none' : ''}>
        {[62, 72, 82, 92].map((x, index) => (
          <rect key={x} x={x} y={88 + (index % 2) * 6} width="5" height="30" rx="2" fill="#8a6a35" />
        ))}
        <path d="M56 108h48l-5 44H61z" fill="#c2553f" />
        <rect x="56" y="104" width="48" height="9" rx="4" fill="#9c3f2e" />
      </g>
    </svg>
  )
}
