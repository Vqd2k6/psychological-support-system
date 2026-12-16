import breathFrameUrl from '@/assets/seahorses/cert-breath-1200.webp'
import moveFrameUrl from '@/assets/seahorses/cert-move-1200.webp'
import waterFrameUrl from '@/assets/seahorses/cert-water-1200.webp'
import { CANVAS_FONT, drawWrapped, renderPng, wrapLines } from '@/lib/canvas'
import { saveBlob } from '@/lib/download'
import { formatDate } from '@/lib/format'
import * as images from '@/lib/image'

import { activityTitle, type ActiveRelaxActivity, type Certificate, type RelaxActivity } from './activities'

const WIDTH = 1200
const HEIGHT = 900
const PROTO_WIDTH = 1600
const PROTO_HEIGHT = 1200

const BALOO = `"Baloo 2", ${CANVAS_FONT}`
const HAND = `"Patrick Hand", "Baloo 2", ${CANVAS_FONT}`
const EMOJI_BALOO = `"Baloo 2", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", ${CANVAS_FONT}`

export const CERTIFICATE_SIZE = { width: WIDTH, height: HEIGHT }

const FRAME_URLS: Record<ActiveRelaxActivity, string> = {
  WATER: waterFrameUrl,
  BREATH: breathFrameUrl,
  MOVE: moveFrameUrl,
}

function drawFallbackPaper(context: CanvasRenderingContext2D, width: number, height: number): void {
  context.fillStyle = '#fff8e7'
  context.fillRect(0, 0, width, height)
  context.strokeStyle = '#175854'
  context.lineWidth = 6
  context.strokeRect(36, 36, width - 72, height - 72)
}

function drawRoundedPill(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: string,
): void {
  context.fillStyle = fill
  context.beginPath()
  if (typeof context.roundRect === 'function') {
    context.roundRect(x, y, width, height, radius)
  } else {
    context.moveTo(x + radius, y)
    context.arcTo(x + width, y, x + width, y + height, radius)
    context.arcTo(x + width, y + height, x, y + height, radius)
    context.arcTo(x, y + height, x, y, radius)
    context.arcTo(x, y, x + width, y, radius)
    context.closePath()
  }
  context.fill()
}

function drawSeal(context: CanvasRenderingContext2D, label: string, x: number, y: number, paw: boolean): void {
  context.save()
  context.translate(x, y)
  context.rotate(-0.16)
  context.fillStyle = '#A34D50'
  context.strokeStyle = '#A34D50'
  context.lineWidth = 3
  for (const radius of [100, 91, 58]) {
    context.beginPath()
    context.arc(0, 0, radius, 0, Math.PI * 2)
    context.stroke()
  }
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.font = `700 17px ${BALOO}`
  const letters = Array.from(label)
  letters.forEach((letter, index) => {
    context.save()
    context.rotate((index - (letters.length - 1) / 2) * 0.127)
    context.fillText(letter, 0, -75)
    context.restore()
  })
  context.fillText('•', 0, 76)
  if (typeof Path2D !== 'undefined') {
    if (paw) {
      context.fill(
        new Path2D(
          'M0 -1 C-11 -1 -13 10 -24 17 C-35 29 -21 41 -12 35 Q0 29 12 35 C21 41 35 29 24 17 C13 10 11 -1 0 -1Z',
        ),
      )
      for (const [px, py, angle] of [
        [-28, -10, -0.4],
        [-10, -25, -0.2],
        [10, -25, 0.2],
        [28, -10, 0.4],
      ] as const) {
        context.beginPath()
        context.ellipse(px, py, 7, 11, angle, 0, Math.PI * 2)
        context.fill()
      }
    } else {
      context.translate(-38, -50)
      context.fill(
        new Path2D(
          'M32 8 Q36 1 45 7 L50 2 L56 14 Q68 25 57 46 Q46 61 54 72 Q62 83 68 73 Q72 66 65 65 Q61 65 62 70 Q54 66 59 59 Q68 52 76 62 Q85 73 74 85 Q62 96 46 87 Q29 78 34 58 L41 35 Q35 36 28 31 L11 33 Q6 31 9 25 L24 21 Q24 13 32 8 Z',
        ),
      )
    }
  }
  context.restore()
}

function line(
  context: CanvasRenderingContext2D,
  value: string,
  y: number,
  size: number,
  {
    x = 800,
    weight = 700,
    color = '#313F37',
    family = EMOJI_BALOO,
    maxWidth,
  }: { x?: number; weight?: number; color?: string; family?: string; maxWidth?: number } = {},
): void {
  context.font = `${weight} ${size}px ${family}`
  context.fillStyle = color
  if (maxWidth !== undefined) context.fillText(value, x, y, maxWidth)
  else context.fillText(value, x, y)
}

function drawBreathCertificate(
  context: CanvasRenderingContext2D,
  frame: HTMLImageElement | null,
  completedDate: string,
): void {
  context.fillStyle = '#F9F6EE'
  context.fillRect(0, 0, PROTO_WIDTH, PROTO_HEIGHT)
  if (frame) context.drawImage(frame, 0, 0, PROTO_WIDTH, PROTO_HEIGHT)
  else drawFallbackPaper(context, PROTO_WIDTH, PROTO_HEIGHT)

  const center = 800
  const ink = '#313F37'
  context.textAlign = 'center'

  const labeledLine = (label: string, value: string, y: number, size: number) => {
    context.font = `400 ${size}px ${BALOO}`
    const labelWidth = context.measureText(label).width
    context.font = `700 ${size}px ${BALOO}`
    const left = center - (labelWidth + context.measureText(value).width) / 2
    context.textAlign = 'left'
    line(context, label, y, size, { x: left, weight: 400, color: ink, family: BALOO })
    line(context, value, y, size, { x: left + labelWidth, weight: 700, color: ink, family: BALOO })
    context.textAlign = 'center'
  }

  line(context, 'HỢP CHỦNG QUỐC YÊU BẢN THÂN', 205, 38, { color: '#3E5941', family: BALOO })

  context.font = `700 67px ${BALOO}`
  context.lineJoin = 'round'
  context.lineWidth = 2.8
  context.strokeStyle = '#78412D'
  context.shadowColor = '#DDB5A0'
  context.shadowOffsetY = 5
  context.strokeText('CHỨNG NHẬN CÒN THỞ ĐỀU ĐẶN', center, 308)
  context.shadowOffsetY = 0
  context.shadowColor = 'transparent'
  line(context, 'CHỨNG NHẬN CÒN THỞ ĐỀU ĐẶN', 308, 67, { color: '#DA8964', family: BALOO })

  labeledLine('Số: #HITTHO-02 • Danh hiệu: ', 'CÁ NGỰA THỞ RA BONG BÓNG', 393, 34)
  labeledLine('Trao tặng bạn: ', 'NGƯỜI BIẾT YÊU THƯƠNG BẢN THÂN', 508, 36)
  labeledLine('Đã hoàn thành: ', 'HÍT VÀO THẬT SÂU, THỞ RA THẬT CHẬM', 573, 36)
  line(context, 'Tâm trí đã được nạp đầy bình yên, bớt bong bóng lo âu!', 655, 36, {
    weight: 400,
    color: ink,
    family: BALOO,
  })

  drawRoundedPill(context, 490, 708, 620, 75, 37, '#FDE6A8')
  line(context, '✨ Hiệu lực: Đến khi bạn quên thở.', 758, 33, { color: '#6B4930' })

  line(context, 'Xác nhận bởi:', 910, 29, { x: 490, weight: 400, color: ink, family: BALOO })
  line(context, 'Trạm Trưởng Tươi Mát', 957, 43, { x: 490, color: '#3E5941', family: BALOO })
  line(context, `Ngày hoàn thành: ${formatDate(completedDate)}`, 1014, 26, {
    x: 490,
    weight: 600,
    color: '#3E5941',
    family: BALOO,
  })

  drawSeal(context, 'ĐÃ TƯƠI MÁT • ĐẠT CHUẨN', 1045, 930, false)
}

function drawWaterCertificate(
  context: CanvasRenderingContext2D,
  frame: HTMLImageElement | null,
  completedDate: string,
): void {
  context.fillStyle = '#FBF6EE'
  context.fillRect(0, 0, PROTO_WIDTH, PROTO_HEIGHT)
  if (frame) context.drawImage(frame, 0, 0, PROTO_WIDTH, PROTO_HEIGHT)
  else drawFallbackPaper(context, PROTO_WIDTH, PROTO_HEIGHT)

  context.textAlign = 'center'

  const outlinedTitle = (value: string, y: number, size: number, fill: string, outline: string) => {
    context.font = `700 ${size}px ${BALOO}`
    context.lineJoin = 'round'
    context.lineWidth = 5
    context.fillStyle = outline
    context.fillText(value, 800, y + 8, 960)
    context.strokeStyle = outline
    context.strokeText(value, 800, y, 960)
    line(context, value, y, size, { color: fill, family: BALOO, maxWidth: 960 })
  }

  line(context, 'HỢP CHỦNG QUỐC YÊU BẢN THÂN', 222, 36, { color: '#235F62', maxWidth: 900 })
  outlinedTitle('CHỨNG NHẬN', 326, 87, '#9EDAD7', '#346B72')
  outlinedTitle('KHÔNG BỊ KHÔ HÉO', 428, 88, '#F5AC8F', '#79463B')
  line(context, 'Số: #NUOC-01 • Danh hiệu: CÁ NGỰA KHÔNG KHÁT NƯỚC 🌊', 506, 32, { color: '#193C4C', maxWidth: 900 })
  line(context, 'Trao tặng bạn: NGƯỜI BIẾT YÊU THƯƠNG BẢN THÂN', 586, 34, { color: '#193C4C', maxWidth: 900 })
  line(context, 'Đã hoàn thành: UỐNG ĐỦ NƯỚC, TƯƠI MÁT TÂM HỒN', 644, 34, { color: '#193C4C', maxWidth: 900 })

  context.font = `400 39px ${HAND}`
  const descriptionLines = wrapLines(
    (text) => context.measureText(text).width,
    'Cơ thể đã được tiếp nước kịp thời, tạm biệt kiếp khô héo như san hô cạn!',
    850,
  )
  descriptionLines.forEach((value, index) =>
    line(context, value, 701 + index * 40, 39, {
      color: '#315960',
      weight: 400,
      family: HAND,
      maxWidth: 850,
    }),
  )

  drawRoundedPill(context, 374, 771, 852, 66, 33, '#FDE9B4')
  line(context, '✨ Hiệu lực: Đến khi nào bạn quên uống nước tiếp! 💧', 815, 32, {
    color: '#6D4736',
    maxWidth: 810,
  })
  line(context, 'Đừng để thành cá ngựa khô, hãy nhớ uống nước đều đặn nha! 💧', 885, 30, {
    color: '#315960',
    weight: 400,
    maxWidth: 900,
  })
  line(context, `Ngày hoàn thành: ${formatDate(completedDate)}`, 934, 26, {
    color: '#235F62',
    weight: 600,
    family: BALOO,
    maxWidth: 900,
  })
  line(context, 'Xác nhận bởi:', 982, 29, { color: '#315960', weight: 400, maxWidth: 900 })
  line(context, 'Trạm Trưởng Tươi Mát', 1031, 46, {
    color: '#235F62',
    weight: 400,
    family: HAND,
    maxWidth: 900,
  })

  drawSeal(context, 'ĐÃ TƯƠI MÁT • ĐẠT CHUẨN', 1350, 1000, false)
}

function drawMovementCertificate(
  context: CanvasRenderingContext2D,
  frame: HTMLImageElement | null,
  completedDate: string,
): void {
  context.fillStyle = '#FBF6EE'
  context.fillRect(0, 0, PROTO_WIDTH, PROTO_HEIGHT)
  if (frame) context.drawImage(frame, 0, 0, PROTO_WIDTH, PROTO_HEIGHT)
  else drawFallbackPaper(context, PROTO_WIDTH, PROTO_HEIGHT)

  context.textAlign = 'center'
  line(context, 'HỢP CHỦNG QUỐC YÊU BẢN THÂN', 125, 36, { color: '#233F47', maxWidth: 906 })

  const title = 'CHỨNG NHẬN CHĂM CHỈ VƯƠN VAI'
  context.save()
  context.translate(800, 448)
  context.textAlign = 'left'
  context.font = `700 75px ${BALOO}`
  const segments = ['CHỨNG NHẬN ', 'CHĂM ', 'CHỈ ', 'VƯƠN VAI'] as const
  const colors = ['#ABD9EB', '#B9DDA9', '#F5AE9F', '#F8D889'] as const
  const titleWidth = context.measureText(title).width
  context.scale(Math.min(1, 1190 / (titleWidth || 1)), 1)
  let x = -titleWidth / 2
  context.lineJoin = 'round'
  context.lineWidth = 4.5
  context.strokeStyle = '#3C5660'
  segments.forEach((segment, index) => {
    context.fillStyle = '#3C5660'
    context.fillText(segment, x, 6)
    context.strokeText(segment, x, 0)
    context.fillStyle = colors[index] ?? '#ABD9EB'
    context.fillText(segment, x, 0)
    x += context.measureText(segment).width
  })
  context.restore()

  context.textAlign = 'center'
  line(context, 'Số: #VANDONG-03 • Danh hiệu: CÁ NGỰA CO DUỖI GÂN CỐT 🤿', 511, 31, {
    color: '#233F47',
    maxWidth: 906,
  })
  const recipient = 'Trao tặng bạn: NGƯỜI BIẾT YÊU THƯƠNG BẢN THÂN'
  line(context, recipient, 586, 34, { color: '#233F47', maxWidth: 906 })
  const underline = Math.min(context.measureText(recipient).width, 906)
  context.strokeStyle = '#67958A'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(800 - underline / 2, 593)
  context.lineTo(800 + underline / 2, 593)
  context.stroke()

  line(context, 'Đã hoàn thành: ĐỨNG DẬY VƯƠN VAI, XOAY CỔ CO DUỖI', 650, 33, {
    color: '#233F47',
    maxWidth: 906,
  })
  line(context, 'Cơ thể đã được giải cứu, gân cốt dẻo dai như cá ngựa bơi lội!', 719, 38, {
    color: '#385E60',
    weight: 400,
    family: HAND,
    maxWidth: 906,
  })

  drawRoundedPill(context, 404, 771, 792, 66, 33, '#FDE9B4')
  line(context, '✨ Hiệu lực: Đến khi nào bạn thấy mỏi mệt trở lại', 816, 32, {
    color: '#694C37',
    maxWidth: 750,
  })
  line(context, 'Nhớ thi thoảng vươn vai vận động, đừng ngồi một chỗ hóa thạch nhé! 🪸', 884, 30, {
    color: '#385E60',
    weight: 400,
    maxWidth: 906,
  })
  line(context, `Ngày hoàn thành: ${formatDate(completedDate)}`, 934, 26, {
    color: '#235F62',
    weight: 600,
    family: BALOO,
    maxWidth: 906,
  })
  line(context, 'Xác nhận bởi:', 982, 29, { color: '#315960', weight: 400, maxWidth: 906 })
  line(context, 'Trạm Trưởng Tươi Mát', 1031, 45, { color: '#235F62', maxWidth: 906 })

  drawSeal(context, 'ĐÃ TƯƠI MÁT • ĐẠT CHUẨN', 1320, 992, true)
}

function drawLegacyCertificate(
  context: CanvasRenderingContext2D,
  frame: HTMLImageElement | null,
  activity: RelaxActivity,
  completedDate: string,
): void {
  if (frame) context.drawImage(frame, 0, 0, WIDTH, HEIGHT)
  else drawFallbackPaper(context, WIDTH, HEIGHT)

  context.textAlign = 'center'
  context.fillStyle = '#175854'
  context.font = `700 40px ${BALOO}`
  context.fillText('Seahorses', WIDTH / 2, 170)
  context.fillStyle = '#023b55'
  context.font = `700 56px ${BALOO}`
  context.fillText('Chứng chỉ hoàn thành hoạt động', WIDTH / 2, 280)
  context.fillStyle = '#253d44'
  context.font = `400 30px ${CANVAS_FONT}`
  context.fillText('Ghi nhận bạn đã dành một phút cho mình với bài', WIDTH / 2, 360)
  context.fillStyle = '#175854'
  context.font = `700 72px ${BALOO}`
  drawWrapped(context, activityTitle(activity), WIDTH / 2, 480, WIDTH - 360, 80)
  context.fillStyle = '#405b5f'
  context.font = `400 30px ${CANVAS_FONT}`
  context.fillText(`Ngày hoàn thành: ${formatDate(completedDate)}`, WIDTH / 2, 620)
}

function frameUrlFor(activity: RelaxActivity): string {
  if (activity === 'WATER' || activity === 'BREATH' || activity === 'MOVE') {
    return FRAME_URLS[activity]
  }
  return breathFrameUrl
}

/**
 * Chứng chỉ PNG 1200×900 (FR-RLX-02) theo 3 mẫu minh họa cá ngựa của Seahorses (thêm ngày hoàn thành).
 * Chứng chỉ cũ (SENSES/WRITING) dùng khung mặc định để vẫn xem và tải lại được.
 */
export async function renderCertificate(certificate: Certificate): Promise<Blob> {
  const [frame] = await Promise.all([
    images.loadImage(frameUrlFor(certificate.activityType)).catch(() => null),
    Promise.allSettled([
      document.fonts?.ready,
      document.fonts?.load('700 60px "Baloo 2"'),
      document.fonts?.load('400 36px "Baloo 2"'),
      document.fonts?.load('400 38px "Patrick Hand"'),
    ]),
  ])

  return renderPng(WIDTH, HEIGHT, (context) => {
    if (certificate.activityType === 'SENSES' || certificate.activityType === 'WRITING') {
      drawLegacyCertificate(context, frame, certificate.activityType, certificate.completedDate)
      return
    }
    context.save()
    context.scale(WIDTH / PROTO_WIDTH, HEIGHT / PROTO_HEIGHT)
    if (certificate.activityType === 'WATER') {
      drawWaterCertificate(context, frame, certificate.completedDate)
    } else if (certificate.activityType === 'MOVE') {
      drawMovementCertificate(context, frame, certificate.completedDate)
    } else {
      drawBreathCertificate(context, frame, certificate.completedDate)
    }
    context.restore()
  })
}

export function certificateFileName(certificate: Certificate): string {
  return `seahorses-${certificate.id}-${certificate.completedDate}.png`
}

export async function downloadCertificate(certificate: Certificate, blob?: Blob): Promise<void> {
  saveBlob(blob ?? (await renderCertificate(certificate)), certificateFileName(certificate))
}
