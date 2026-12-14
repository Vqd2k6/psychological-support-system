# WorkWell frontend

Giao diện web của WorkWell: Vite + React + TypeScript + Tailwind CSS. Bản build là file tĩnh, Nginx phục vụ cùng Origin với API (quyết định D47, docs/01).

## Chạy trên máy

Cần Node 24 (`nvm use` đọc `.nvmrc`) và hệ thống backend chạy bằng Docker Compose, xem [backend/README.md](../backend/README.md).

```bash
npm ci
npm run dev        # http://localhost:5173
```

Vite chuyển `/api/v1` tới Compose (`http://localhost:8080`, đổi bằng biến `WW_BACKEND_URL`). Proxy ghi đè header `Origin`, vì API chặn thao tác ghi có Origin khác `PUBLIC_BASE_URL`.

Tài khoản Quản trị đầu tiên tạo bằng lệnh `create-admin` của backend, rồi kích hoạt ở `/activate`.

Qua Nginx như bản thật thì chỉ cần `docker compose --project-directory infra up -d --build` rồi mở `http://localhost:8080`.

Thử cả hệ thống trước khi push: `infra/test-local.sh`. Script chạy các bước kiểm như CI, dựng Compose, tạo sẵn tài khoản thử cho từng vai trò rồi mở Vite. `infra/test-local.sh down` để tắt.

## Lệnh

| Lệnh                | Việc                                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------- |
| `npm run gen:api`   | Sinh `src/lib/api/schema.d.ts` từ `docs/openapi.yaml`. Chạy lại mỗi khi hợp đồng đổi, rồi commit file sinh ra. |
| `npm run lint`      | oxlint (gồm `jsx-a11y`, `react-hooks`) và Prettier. `npm run format` để tự định dạng.                          |
| `npm run typecheck` | TypeScript (strict).                                                                                           |
| `npm test`          | Vitest + Testing Library.                                                                                      |
| `npm run build`     | Ra `dist/`.                                                                                                    |

CI chạy đủ các lệnh trên. Kiểu sinh ra phải khớp bản đã commit.

`gen:api` gọi `openapi-typescript` qua `npx` cùng TypeScript 5: công cụ này chưa chạy với TypeScript 7 mà dự án dùng.

## Cấu trúc

```text
src/
├── main.tsx, App.tsx, router.tsx   # khởi động, bản đồ route
├── styles/index.css                # màu sáng/tối từ prototype
├── lib/
│   ├── api/                        # client, lỗi, kiểu sinh tự động
│   ├── query.ts                    # TanStack Query
│   ├── roles.ts, next.ts, theme.ts
├── components/                     # thành phần dùng chung
│   └── ui/                         # shadcn/ui (Radix); sửa thoải mái
├── layouts/                        # PublicLayout, PortalLayout
├── features/                       # theo nghiệp vụ: auth, support, portals, ...
└── test/                           # setup, công cụ và dữ liệu mẫu cho test
```

## Quy ước

**Gọi API.** Dùng `api` trong `lib/api/client.ts`, bọc bằng `unwrap()` để nhận dữ liệu hoặc `ApiError`:

```ts
const sessions = useQuery({
  queryKey: ['chat', 'sessions'],
  queryFn: async () => unwrap(await api.GET('/chat/sessions', { params: { query: {} } })).data,
})
```

- `X-CSRF-Token` được gắn tự động cho `POST`, `PUT`, `PATCH`, `DELETE`.
- Operation cần `Idempotency-Key` thì TypeScript bắt truyền header. Tạo khóa bằng `newIdempotencyKey()` **một lần mỗi lần người dùng bấm gửi**, không tạo lại khi thử lại.
- Hiện `errorMessage(error)` cho người dùng: đó là câu tiếng Việt của backend. Lỗi theo trường lấy bằng `error.fieldErrors()`.
- Gặp `401` giữa chừng thì ứng dụng tự quên dữ liệu và đưa về `/login?next=…`.

**Endpoint trả SSE (chat).** `EventSource` không gửi được `POST`, nên gọi bằng `parseAs: 'stream'` rồi đọc bằng `readSse` trong `lib/api/sse.ts`. Middleware vẫn chạy như mọi request khác. Lỗi trước khi luồng mở (`409`, `422`, `429`) vẫn là JSON, đọc bằng `toApiError`:

```ts
const result = await api.POST('/chat/sessions/{id}/messages', {
  params: { path: { id }, header: { 'Idempotency-Key': key } },
  body: { content },
  parseAs: 'stream',
  signal: controller.signal,
})
if (!result.response.ok || !result.data) throw toApiError(result.error, result.response)
for await (const { event, data } of readSse(result.data)) {
  /* message_delta, message_done, sos_triggered, sos_confirmation_result, reply_failed */
}
```

Backend trả lời và xác nhận SOS ở nền, tách khỏi kết nối. Luồng đứt thì chỉ cần tải lại phiên; phiên còn `isReplying: true` thì hỏi lại tới khi xong (`features/chat/queries.ts`).

**Khối SOS.** Dùng `SosPanel` trong `features/support/SosPanel.tsx`:

- Truyền `block` mà backend trả về (sự kiện `sos_triggered`, kết quả kiểm câu mở). Không có `block` thì khối dùng danh sách đường dây công khai.
- Đặt `focusOnMount` khi khối tự mở, để trình đọc màn hình đọc ngay.
- Số 115 luôn hiện, kể cả khi không tải được danh sách.

**Thông báo.** `NotificationBell` (đầu trang của cả 4 cổng) và `useNotificationStream` trong `features/notifications/`:

- Số chưa đọc và thông báo mới đến qua `EventSource('/api/v1/notifications/stream')`: sự kiện `unread_count` cập nhật số trên chuông, sự kiện `notification` chèn vào đầu danh sách đã tải.
- Luồng bị đóng thì gọi `GET /notifications` một lần: `401` là hết phiên (đưa về `/login`), còn lại thì nối lại sau 2 giây, tăng dần tới 30 giây. Luồng không hỗ trợ `Last-Event-ID`, nên nối lại xong thì tải lại danh sách.
- Thông báo `HIGH_SOS` và `ADMIN_NO_CONTENT` hiện toast đỏ giữ tới khi đóng, có nút "Mở ngay", và làm mới mọi query dưới khóa `['psychologist']` và `['admin']`.
- Chỉ hiện `neutralTitle`. Chỉ điều hướng tới `targetRoute` bắt đầu bằng một dấu `/`.
- Test: `EventSource` được thay bằng `FakeEventSource` trong `src/test/utils.tsx` (`latest().emit(...)`, `fail()`).

**Giờ Việt Nam trong form.** Ô `datetime-local` không có múi giờ. Đổi qua lại bằng `toVnLocalInput` và `fromVnLocalInput` trong `lib/format.ts`; hàm sau trả chuỗi ISO có `+07:00`.

**Kỳ thống kê.** `monthRange`, `quarterRange`, `weekRange` (tuần bắt đầu thứ Hai) và `addDays` trong `lib/format.ts` tính trên chuỗi `YYYY-MM-DD` theo giờ Việt Nam, khớp cách backend kiểm kỳ. Bộ lọc dashboard Quản lý nằm trong search params (`features/manager/filters.ts`).

**Tải tệp về.** Endpoint trả tệp gọi với `parseAs: 'blob'`, rồi `saveBlob(blob, fileNameFrom(response, 'tên-dự-phòng'))` trong `lib/download.ts`; tên tệp lấy từ `Content-Disposition` của backend. Tệp sinh ở giao diện (tệp mẫu import) tạo bằng `csvBlob(rows)`: có BOM để Excel đọc đúng tiếng Việt.

**Tải tệp lên.** Truyền `FormData` qua `bodySerializer`, để trình duyệt tự đặt `Content-Type` kèm boundary:

```ts
const form = new FormData()
form.append('file', file)
await api.POST('/admin/user-imports', {
  params: { header: { 'Idempotency-Key': key } },
  body: { file: '' }, // chỉ để thỏa kiểu; nội dung thật là `form`
  bodySerializer: () => form,
})
```

Trong test, `fetch` của Node không nhận `FormData` của jsdom: chặn lời gọi ở `api.POST` thay vì ở `fetch` (xem `features/admin/users/Users.test.tsx`).

**Thành phần dùng chung.** `Pagination`, `ConfirmDialog` (xác nhận 1 hoặc 2 bước; lỗi giữ hộp thoại mở), `Panel` (khối có `h2`), `SelectField` (ô `<select>` gốc có nhãn và lỗi) trong `components/`; `useKeyFor` (giữ `Idempotency-Key` khi gửi lại cùng nội dung), `without`, `formLevelError` trong `lib/forms.ts`.

**Nội dung bài tự đánh giá.** Lấy từ `features/assessment/questions.ts`. Backend chỉ lưu chỉ số phương án, nên màn hình Tâm lý viên phải dùng đúng file này. Đổi thứ tự câu hay phương án là đổi nghĩa của dữ liệu đã lưu.

**Thêm một màn hình.** Mỗi trang tạm trong `router.tsx` ghi mã `SCR-*` ở docs/07 mục 2. Thay `soon(...)` bằng component thật đặt trong `features/<nghiệp-vụ>/`. Đường dẫn phải giữ nguyên: email và `targetRoute` của thông báo trỏ tới chúng.

**Chỉ test mới dùng.** Dữ liệu mẫu và công cụ test đặt trong `src/test/` (ví dụ `src/test/fixtures/`). Bản build Docker bỏ thư mục này và các file `*.test.*`, nên code chạy thật không được import từ đó.

**Chặn cổng.** Loader `requireRole` chỉ dẫn đường; quyền thật luôn do API kiểm.

**Trợ năng (NFR-UX-03).** Mỗi trang có một `h1` (`PageTitle`); ô nhập dùng `FormField` để có nhãn và lỗi đọc được; lỗi dùng `FormError` (`role="alert"`). Màu đã kiểm tương phản AA; thêm màu mới thì kiểm lại.

**Riêng tư.**

- Không dùng script hay font từ dịch vụ ngoài: CSP chặn.
- Không `console.log` dữ liệu người dùng.
- Chỉ lưu lựa chọn sáng/tối trong trình duyệt. Tin nhắn chưa gửi và bài đánh giá làm dở chỉ nằm trong bộ nhớ; rời trang khi bài chưa nộp thì trang hỏi lại.
