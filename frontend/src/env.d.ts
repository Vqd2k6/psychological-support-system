interface ImportMetaEnv {
  /** Có giá trị thì hiện dải băng "Bản thử nghiệm" (frontend/Dockerfile, máy demo). */
  readonly VITE_DEMO_NOTICE?: string
  /** Có giá trị thì trang kích hoạt và trang chat báo AI đang chạy gói miễn phí. */
  readonly VITE_FREE_AI_NOTICE?: string
  /** Có giá trị thì hiện lại chat với trợ lý AI (đang tạm ẩn, D52; xem `lib/features.ts`). */
  readonly VITE_AI_CHAT?: string
}
