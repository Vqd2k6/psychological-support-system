import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter } from 'react-router'

import { App } from '@/App'
import { setUnauthorizedHandler } from '@/lib/api/client'
import { loginPath } from '@/lib/next'
import { createQueryClient } from '@/lib/query'
import { isPortalPath } from '@/lib/roles'
import { applyStoredMotion } from '@/lib/motion'
import { applyStoredTheme } from '@/lib/theme'
import { createRoutes } from '@/router'

import './styles/index.css'

applyStoredTheme()
applyStoredMotion()

const queryClient = createQueryClient()
const router = createBrowserRouter(createRoutes(queryClient))

// Phiên hết hạn giữa chừng (hoặc bị hủy do đổi mật khẩu ở thiết bị khác):
// quên dữ liệu đã tải, rồi đưa về đăng nhập và quay lại đúng trang sau đó.
setUnauthorizedHandler(() => {
  queryClient.clear()
  const { pathname, search } = window.location
  if (isPortalPath(pathname)) void router.navigate(loginPath(`${pathname}${search}`), { replace: true })
})

const root = document.getElementById('root')
if (!root) throw new Error('Thiếu phần tử #root trong index.html')

createRoot(root).render(
  <StrictMode>
    <App queryClient={queryClient} router={router} />
  </StrictMode>,
)
