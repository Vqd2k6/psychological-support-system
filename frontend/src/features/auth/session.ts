import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { redirect, type LoaderFunctionArgs } from 'react-router'

import { api } from '@/lib/api/client'
import { ApiError, unwrap } from '@/lib/api/errors'
import { loginPath } from '@/lib/next'
import { ROLE_HOME, type Role, type UserProfile } from '@/lib/roles'

export const meQuery = queryOptions({
  queryKey: ['me'],
  queryFn: async (): Promise<UserProfile> => unwrap(await api.GET('/me')).data,
  staleTime: 60_000,
})

/** Tài khoản đang đăng nhập, hoặc `null` nếu chưa đăng nhập hay phiên đã hết. */
export async function loadMe(queryClient: QueryClient): Promise<UserProfile | null> {
  try {
    return await queryClient.ensureQueryData(meQuery)
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      queryClient.removeQueries({ queryKey: meQuery.queryKey })
      return null
    }
    throw error
  }
}

/**
 * Loader chặn cổng theo vai trò. Chỉ để dẫn đường cho người dùng:
 * quyền thật vẫn do API kiểm ở từng endpoint.
 */
export function requireRole(queryClient: QueryClient, role: Role) {
  return async ({ request }: LoaderFunctionArgs): Promise<UserProfile> => {
    const me = await loadMe(queryClient)
    if (!me) {
      const url = new URL(request.url)
      throw redirect(loginPath(`${url.pathname}${url.search}`))
    }
    if (me.role !== role) throw redirect(ROLE_HOME[me.role])
    return me
  }
}

/** `/`: về trang chủ của vai trò nếu đã đăng nhập, không thì về trang đăng nhập. */
export function homeRedirect(queryClient: QueryClient) {
  return async (): Promise<never> => {
    const me = await loadMe(queryClient)
    throw redirect(me ? ROLE_HOME[me.role] : loginPath())
  }
}

/** Trang đăng nhập: đã đăng nhập thì về thẳng cổng của mình. */
export function redirectIfSignedIn(queryClient: QueryClient) {
  return async (): Promise<null> => {
    const me = await loadMe(queryClient)
    if (me) throw redirect(ROLE_HOME[me.role])
    return null
  }
}
