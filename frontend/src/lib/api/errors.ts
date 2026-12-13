import type { components } from './schema'

type ErrorDetail = components['schemas']['ErrorDetail']
type ErrorBody = components['schemas']['ErrorResponse']

const FALLBACK_MESSAGE = 'Hệ thống đang tạm gián đoạn. Vui lòng thử lại sau.'
const NETWORK_MESSAGE = 'Không kết nối được tới hệ thống. Hãy kiểm tra mạng rồi thử lại.'

/** Lỗi theo định dạng chung của API (docs/07 mục 4): mã `ERR-*`, câu tiếng Việt trung tính, lỗi từng trường. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: ErrorDetail[]
  /** Số giây phải chờ, đọc từ header `Retry-After` (423, 429). */
  readonly retryAfter: number | null

  constructor(
    status: number,
    code: string,
    message: string,
    details: ErrorDetail[] = [],
    retryAfter: number | null = null,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
    this.retryAfter = retryAfter
  }

  /** Lỗi theo trường (`details[].field`, dạng camelCase) để gắn vào đúng ô nhập. */
  fieldErrors(): Record<string, string> {
    const fields: Record<string, string> = {}
    for (const detail of this.details) {
      if (detail.field && !(detail.field in fields)) fields[detail.field] = detail.message
    }
    return fields
  }
}

function isErrorBody(value: unknown): value is ErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false
  const error = (value as { error: unknown }).error
  return typeof error === 'object' && error !== null && 'code' in error && 'message' in error
}

function retryAfterOf(response: Response): number | null {
  const raw = response.headers.get('Retry-After')
  if (raw === null) return null
  const seconds = Number.parseInt(raw, 10)
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null
}

export function toApiError(body: unknown, response: Response): ApiError {
  const retryAfter = retryAfterOf(response)
  if (isErrorBody(body)) {
    const { code, message, details } = body.error
    return new ApiError(response.status, code, message, details ?? [], retryAfter)
  }
  return new ApiError(response.status, `ERR-COMMON-${response.status}`, FALLBACK_MESSAGE, [], retryAfter)
}

/**
 * Lấy `data` từ kết quả của openapi-fetch, ném `ApiError` khi không thành công.
 * Dùng trong `queryFn`/`mutationFn` để TanStack Query nhận lỗi.
 */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (!result.response.ok) throw toApiError(result.error, result.response)
  return result.data as T
}

/**
 * Câu hiển thị cho người dùng từ một lỗi bất kỳ. Không bao giờ hiện chi tiết kỹ thuật.
 * Lỗi chung có kèm câu cụ thể không gắn với ô nhập nào (ví dụ "Bạn chưa có Tâm lý viên phụ trách.")
 * thì hiện câu cụ thể; lỗi theo trường thì để form gắn vào ô nhập qua `fieldErrors()`.
 */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.details.find((detail) => !detail.field && detail.message)?.message ?? error.message
  }
  if (error instanceof TypeError) return NETWORK_MESSAGE
  return FALLBACK_MESSAGE
}
