/** Link "Bỏ qua tới nội dung chính" cho người dùng bàn phím, chỉ hiện khi được focus. */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:shadow"
    >
      Bỏ qua tới nội dung chính
    </a>
  )
}
