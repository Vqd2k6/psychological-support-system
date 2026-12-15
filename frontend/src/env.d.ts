interface ImportMetaEnv {
  /** Có giá trị thì hiện dải băng "Bản thử nghiệm" (frontend/Dockerfile, máy demo). */
  readonly VITE_DEMO_NOTICE?: string
  /** Có giá trị thì trang kích hoạt và trang chat báo AI đang chạy gói miễn phí. */
  readonly VITE_FREE_AI_NOTICE?: string
}
