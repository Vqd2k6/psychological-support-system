/**
 * Âm lịch Việt Nam theo thuật toán của Hồ Ngọc Đức, múi giờ +7. Chỉ cần năm âm để tính con giáp:
 * người sinh trước Tết thuộc con giáp của năm trước.
 */

const TIME_ZONE = 7
const floor = Math.floor
const RADIAN = Math.PI / 180

/** Số ngày Julius của một ngày dương lịch (lịch Gregory). */
function julianDay(day: number, month: number, year: number): number {
  const a = floor((14 - month) / 12)
  const y = year + 4800 - a
  const m = month + 12 * a - 3
  return day + floor((153 * m + 2) / 5) + 365 * y + floor(y / 4) - floor(y / 100) + floor(y / 400) - 32045
}

/** Ngày (theo giờ Việt Nam) của điểm sóc thứ `k` kể từ đầu năm 1900. */
function newMoonDay(k: number): number {
  const t = k / 1236.85
  const t2 = t * t
  const t3 = t2 * t
  const mean =
    2415020.75933 +
    29.53058868 * k +
    0.0001178 * t2 -
    0.000000155 * t3 +
    0.00033 * Math.sin((166.56 + 132.87 * t - 0.009173 * t2) * RADIAN)
  const sun = (359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3) * RADIAN
  const moon = (306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3) * RADIAN
  const latitude = (21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3) * RADIAN
  const correction =
    (0.1734 - 0.000393 * t) * Math.sin(sun) +
    0.0021 * Math.sin(2 * sun) -
    0.4068 * Math.sin(moon) +
    0.0161 * Math.sin(2 * moon) -
    0.0004 * Math.sin(3 * moon) +
    0.0104 * Math.sin(2 * latitude) -
    0.0051 * Math.sin(sun + moon) -
    0.0074 * Math.sin(sun - moon) +
    0.0004 * Math.sin(2 * latitude + sun) -
    0.0004 * Math.sin(2 * latitude - sun) -
    0.0006 * Math.sin(2 * latitude + moon) +
    0.001 * Math.sin(2 * latitude - moon) +
    0.0005 * Math.sin(2 * moon + sun)
  const delta = -0.000278 + 0.000265 * t + 0.000262 * t2
  return floor(mean + correction - delta + 0.5 + TIME_ZONE / 24)
}

/** Kinh độ mặt trời lúc nửa đêm của ngày đó, chia thành 12 cung 30 độ (0 đến 11). */
function sunSector(dayNumber: number): number {
  const t = (dayNumber - 0.5 - TIME_ZONE / 24 - 2451545) / 36525
  const t2 = t * t
  const anomaly = (357.5291 + 35999.0503 * t - 0.0001559 * t2 - 0.00000048 * t * t2) * RADIAN
  const mean = 280.46645 + 36000.76983 * t + 0.0003032 * t2
  const equation =
    (1.9146 - 0.004817 * t - 0.000014 * t2) * Math.sin(anomaly) +
    (0.019993 - 0.000101 * t) * Math.sin(2 * anomaly) +
    0.00029 * Math.sin(3 * anomaly)
  const longitude = (((mean + equation) % 360) + 360) % 360
  return floor(longitude / 30)
}

/** Ngày sóc bắt đầu tháng 11 âm (tháng chứa đông chí) của năm dương `year`. */
function month11(year: number): number {
  const k = floor((julianDay(31, 12, year) - 2415021) / 29.530588853)
  const newMoon = newMoonDay(k)
  return sunSector(newMoon) >= 9 ? newMoonDay(k - 1) : newMoon
}

/** Vị trí tháng nhuận tính từ tháng 11: tháng đầu tiên mặt trời không sang cung mới. */
function leapOffset(a11: number): number {
  const k = floor((a11 - 2415021.076998695) / 29.530588853 + 0.5)
  let index = 1
  let sector = sunSector(newMoonDay(k + index))
  let previous: number
  do {
    previous = sector
    index += 1
    sector = sunSector(newMoonDay(k + index))
  } while (sector !== previous && index < 14)
  return index - 1
}

/** Năm âm lịch chứa một ngày dương lịch. */
export function lunarYear(day: number, month: number, year: number): number {
  const dayNumber = julianDay(day, month, year)
  const k = floor((dayNumber - 2415021.076998695) / 29.530588853)
  let monthStart = newMoonDay(k + 1)
  if (monthStart > dayNumber) monthStart = newMoonDay(k)

  let a11 = month11(year)
  let b11 = a11
  let result: number
  if (a11 >= monthStart) {
    result = year
    a11 = month11(year - 1)
  } else {
    result = year + 1
    b11 = month11(year + 1)
  }

  const offset = floor((monthStart - a11) / 29)
  let lunarMonth = offset + 11
  if (b11 - a11 > 365) {
    const leap = leapOffset(a11)
    if (offset >= leap) lunarMonth = offset + 10
  }
  if (lunarMonth > 12) lunarMonth -= 12
  if (lunarMonth >= 11 && offset < 4) result -= 1
  return result
}

const ANIMALS = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi']

/** Con giáp của ngày sinh dạng `YYYY-MM-DD`. Năm 1984 là Giáp Tý. */
export function lunarAnimal(date: string): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number)
  return ANIMALS[(((lunarYear(day, month, year) - 4) % 12) + 12) % 12]!
}

/** Cung hoàng đạo theo dương lịch: tên cung và ngày đầu tiên của cung (tháng × 100 + ngày). */
const SIGNS: [number, string][] = [
  [120, 'Bảo Bình'],
  [219, 'Song Ngư'],
  [321, 'Bạch Dương'],
  [420, 'Kim Ngưu'],
  [521, 'Song Tử'],
  [622, 'Cự Giải'],
  [723, 'Sư Tử'],
  [823, 'Xử Nữ'],
  [923, 'Thiên Bình'],
  [1023, 'Bọ Cạp'],
  [1122, 'Nhân Mã'],
  [1222, 'Ma Kết'],
]

export function zodiac(date: string): string {
  const [, month = 1, day = 1] = date.split('-').map(Number)
  const value = month * 100 + day
  // Trước 20/01 vẫn thuộc Ma Kết của năm trước.
  return SIGNS.findLast(([start]) => value >= start)?.[1] ?? 'Ma Kết'
}
