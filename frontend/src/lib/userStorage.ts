/**
 * Dữ liệu riêng của từng tài khoản giữ trong trình duyệt (ví dụ hũ của Khu vườn nhỏ). Khóa có dạng
 * `ww-user:{userId}:{name}` để hai người dùng chung máy không thấy của nhau, và được xóa hết khi
 * đăng xuất (FR-AUTH-03). Trình duyệt chặn lưu trữ thì coi như chưa có gì.
 */
const PREFIX = 'ww-user:'

function key(userId: string, name: string): string {
  return `${PREFIX}${userId}:${name}`
}

/** Giá trị đã lưu (JSON), hoặc `null` khi chưa có, hỏng hay không đọc được. */
export function readUserItem(userId: string, name: string): unknown {
  try {
    const raw = localStorage.getItem(key(userId, name))
    return raw === null ? null : (JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

export function writeUserItem(userId: string, name: string, value: unknown): void {
  try {
    localStorage.setItem(key(userId, name), JSON.stringify(value))
  } catch {
    // Hết chỗ hoặc bị chặn: vẫn chơi được trong lần mở này.
  }
}

/** Xóa mọi dữ liệu riêng của mọi tài khoản trên trình duyệt này. Gọi khi đăng xuất. */
export function clearUserStorage(): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
    for (const item of keys) if (item?.startsWith(PREFIX)) localStorage.removeItem(item)
  } catch {
    // Không đọc được lưu trữ thì cũng không có gì để xóa.
  }
}
