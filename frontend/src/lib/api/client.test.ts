import { describe, expect, it, vi } from 'vitest'

import { apiError, json, mockApi, profile } from '@/test/utils'

import { api, CSRF_HEADER, lastApiActivity, setUnauthorizedHandler } from './client'
import { ApiError, errorMessage, unwrap } from './errors'

describe('middleware phiên', () => {
  it('gắn X-CSRF-Token từ cookie cho thao tác ghi, không gắn cho GET', async () => {
    document.cookie = 'ww_csrf=token-123; path=/'
    const { calls } = mockApi({
      'POST /auth/logout': () => json(204),
      'GET /me': () => json(200, { data: profile() }),
    })

    await api.POST('/auth/logout')
    await api.GET('/me')

    expect(calls[0]?.headers.get(CSRF_HEADER)).toBe('token-123')
    expect(calls[1]?.headers.get(CSRF_HEADER)).toBeNull()
  })

  it('báo hết phiên khi request đã đăng nhập nhận 401', async () => {
    const expired = vi.fn<() => void>()
    setUnauthorizedHandler(expired)
    mockApi({ 'GET /admin/users': () => apiError(401, 'ERR-COMMON-401', 'Hết phiên') })

    await api.GET('/admin/users', { params: { query: {} } })

    expect(expired).toHaveBeenCalledOnce()
  })

  it('không báo hết phiên với đăng nhập sai hay /me', async () => {
    const expired = vi.fn<() => void>()
    setUnauthorizedHandler(expired)
    mockApi({
      'POST /auth/login': () => apiError(401, 'ERR-AUTH-001', 'Sai thông tin'),
      'GET /me': () => apiError(401, 'ERR-COMMON-401', 'Hết phiên'),
    })

    await api.POST('/auth/login', { body: { email: 'a@b.vn', password: 'x', portalRole: 'EMPLOYEE' } })
    await api.GET('/me')

    expect(expired).not.toHaveBeenCalled()
  })

  it('ghi nhận lần gọi API thành công để đếm giờ hết phiên', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    mockApi({ 'GET /me': () => json(200, { data: profile() }) })

    await api.GET('/me')

    expect(lastApiActivity()).toBe(1_000_000)
  })
})

describe('unwrap', () => {
  it('đọc ErrorResponse thành ApiError, kể cả Retry-After và lỗi theo trường', async () => {
    mockApi({
      'POST /auth/login': () =>
        json(
          423,
          {
            error: {
              code: 'ERR-AUTH-002',
              message: 'Tạm khóa',
              details: [{ field: 'email', message: 'Đang khóa' }],
            },
          },
          { 'Retry-After': '900' },
        ),
    })

    const result = await api.POST('/auth/login', {
      body: { email: 'a@b.vn', password: 'x', portalRole: 'EMPLOYEE' },
    })
    const error = (() => {
      try {
        unwrap(result)
      } catch (caught) {
        return caught
      }
    })()

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 423, code: 'ERR-AUTH-002', message: 'Tạm khóa', retryAfter: 900 })
    expect((error as ApiError).fieldErrors()).toEqual({ email: 'Đang khóa' })
  })

  it('lỗi không đúng định dạng (Nginx 502) vẫn có câu tiếng Việt, không lộ chi tiết', async () => {
    mockApi({ 'GET /me': () => new Response('<html>Bad Gateway</html>', { status: 502 }) })

    const result = await api.GET('/me')

    let caught: unknown
    try {
      unwrap(result)
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ApiError)
    expect(errorMessage(caught)).toBe('Hệ thống đang tạm gián đoạn. Vui lòng thử lại sau.')
  })

  it('mất mạng thì báo kiểm tra kết nối', () => {
    expect(errorMessage(new TypeError('Failed to fetch'))).toMatch(/kết nối/)
  })

  it('lỗi chung kèm câu cụ thể không gắn ô nhập thì hiện câu cụ thể', () => {
    const specific = new ApiError(422, 'ERR-COMMON-422', 'Dữ liệu chưa hợp lệ.', [
      { message: 'Bạn chưa có Tâm lý viên phụ trách.', code: 'NO_PSYCHOLOGIST' },
    ])
    const byField = new ApiError(422, 'ERR-COMMON-422', 'Dữ liệu chưa hợp lệ.', [
      { field: 'email', message: 'Email chưa đúng.' },
    ])
    expect(errorMessage(specific)).toBe('Bạn chưa có Tâm lý viên phụ trách.')
    expect(errorMessage(byField)).toBe('Dữ liệu chưa hợp lệ.')
  })
})
