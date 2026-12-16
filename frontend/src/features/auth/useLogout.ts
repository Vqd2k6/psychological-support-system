import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'

import { api } from '@/lib/api/client'
import { clearUserStorage } from '@/lib/userStorage'

/** Hủy phiên ở server rồi xóa mọi dữ liệu đã tải trong trình duyệt (FR-AUTH-03). */
export function useLogout() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return useMutation({
    mutationFn: async () => {
      await api.POST('/auth/logout')
    },
    // Kể cả khi server báo lỗi (phiên đã hết), trình duyệt vẫn phải quên dữ liệu.
    onSettled: async () => {
      queryClient.clear()
      clearUserStorage()
      await navigate('/login', { replace: true })
    },
  })
}
