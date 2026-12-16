import frameUrl from '@/assets/seahorses/cert-breath-1200.webp'
import { CANVAS_FONT, drawWrapped, renderPng } from '@/lib/canvas'
import { saveBlob } from '@/lib/download'
import { formatDate } from '@/lib/format'
import * as images from '@/lib/image'

import { activityTitle, type Certificate } from './activities'

const WIDTH = 1200
const HEIGHT = 900
const DISPLAY = `"Baloo 2", ${CANVAS_FONT}`

export const CERTIFICATE_SIZE = { width: WIDTH, height: HEIGHT }

/**
 * Chứng chỉ PNG 1200×900 (FR-RLX-02) trên khung cá ngựa của Seahorses. Ảnh luôn dùng màu sáng để in ra được.
 * Không nạp được khung thì vẽ trên nền giấy trơn có viền, chứng chỉ vẫn xem và tải được.
 * Ảnh xem trên web và ảnh tải về là cùng một ảnh.
 */
export async function renderCertificate(certificate: Certificate): Promise<Blob> {
  const frame = await images.loadImage(frameUrl).catch(() => null)
  return renderPng(WIDTH, HEIGHT, (context) => {
    if (frame) {
      context.drawImage(frame, 0, 0, WIDTH, HEIGHT)
    } else {
      context.fillStyle = '#fff8e7'
      context.fillRect(0, 0, WIDTH, HEIGHT)
      context.strokeStyle = '#175854'
      context.lineWidth = 6
      context.strokeRect(30, 30, WIDTH - 60, HEIGHT - 60)
    }

    context.textAlign = 'center'
    context.fillStyle = '#175854'
    context.font = `700 40px ${DISPLAY}`
    context.fillText('Seahorses', WIDTH / 2, 170)
    context.fillStyle = '#023b55'
    context.font = `700 56px ${DISPLAY}`
    context.fillText('Chứng chỉ hoàn thành hoạt động', WIDTH / 2, 280)
    context.fillStyle = '#253d44'
    context.font = `400 30px ${CANVAS_FONT}`
    context.fillText('Ghi nhận bạn đã dành một phút cho mình với bài', WIDTH / 2, 360)
    context.fillStyle = '#175854'
    context.font = `700 72px ${DISPLAY}`
    drawWrapped(context, activityTitle(certificate.activityType), WIDTH / 2, 480, WIDTH - 360, 80)
    context.fillStyle = '#405b5f'
    context.font = `400 30px ${CANVAS_FONT}`
    context.fillText(`Ngày hoàn thành: ${formatDate(certificate.completedDate)}`, WIDTH / 2, 620)
  })
}

export function certificateFileName(certificate: Certificate): string {
  return `seahorses-${certificate.id}-${certificate.completedDate}.png`
}

export async function downloadCertificate(certificate: Certificate, blob?: Blob): Promise<void> {
  saveBlob(blob ?? (await renderCertificate(certificate)), certificateFileName(certificate))
}
