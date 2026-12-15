import { CANVAS_FONT, drawWrapped, savePng } from '@/lib/canvas'
import { formatDate } from '@/lib/format'

import { activityTitle, type Certificate } from './activities'

const WIDTH = 1000
const HEIGHT = 660

/** Chứng chỉ PNG 1000×660 (FR-RLX-02). Ảnh luôn dùng màu nền sáng để in ra được. */
export function downloadCertificate(certificate: Certificate): Promise<void> {
  const fileName = `workwell-${certificate.id}-${certificate.completedDate}.png`
  return savePng(fileName, WIDTH, HEIGHT, (context) => {
    context.fillStyle = '#fffefa'
    context.fillRect(0, 0, WIDTH, HEIGHT)
    context.strokeStyle = '#4f7358'
    context.lineWidth = 6
    context.strokeRect(30, 30, WIDTH - 60, HEIGHT - 60)
    context.lineWidth = 2
    context.strokeRect(46, 46, WIDTH - 92, HEIGHT - 92)

    context.textAlign = 'center'
    context.fillStyle = '#4f7358'
    context.font = `700 34px ${CANVAS_FONT}`
    context.fillText('Seahorses', WIDTH / 2, 130)
    context.fillStyle = '#44574b'
    context.font = `700 46px ${CANVAS_FONT}`
    context.fillText('Chứng chỉ hoàn thành hoạt động', WIDTH / 2, 230)
    context.font = `400 26px ${CANVAS_FONT}`
    context.fillText('Ghi nhận bạn đã dành một phút cho mình với bài', WIDTH / 2, 300)
    context.fillStyle = '#3e5c46'
    context.font = `700 60px ${CANVAS_FONT}`
    drawWrapped(context, activityTitle(certificate.activityType), WIDTH / 2, 400, WIDTH - 200, 70)
    context.fillStyle = '#5f6f63'
    context.font = `400 26px ${CANVAS_FONT}`
    context.fillText(`Ngày hoàn thành: ${formatDate(certificate.completedDate)}`, WIDTH / 2, 520)
  })
}
