# Máy demo trên Render

Hướng dẫn dựng máy demo (staging) từ [render.yaml](../../render.yaml). Máy demo gửi thư thật qua Gmail và gọi Gemini thật bằng API key của Google AI Studio (gói miễn phí, `APP_ENV=staging`). Ở gói này Google được dùng nội dung để cải thiện sản phẩm và người thật có thể đọc. Vì vậy:

- Chỉ dùng thông tin giả. Giao diện không còn dải băng nhắc, nên phải tự dặn người test.
- Tài khoản thử dùng email thật của người test. Danh sách này không đưa vào Git.

## Thành phần và chi phí

| Dịch vụ | Loại | Gói | Ước tính/tháng |
|---|---|---|---|
| `workwell-web` | Web service (Nginx và giao diện), địa chỉ public HTTPS | Starter | 7 USD |
| `workwell-api` | Private service, chỉ nhận kết nối nội bộ | Starter | 7 USD |
| `workwell-worker` | Background worker (Celery kèm beat), gửi thư | Starter | 7 USD |
| `workwell-redis` | Key Value 25 MB | Free | 0 |
| `workwell-db` | Postgres 16 | `basic-256mb` | khoảng 6 USD, cộng tiền lưu trữ |

Tổng khoảng 27 USD/tháng. Xem lại [render.com/pricing](https://render.com/pricing) trước khi tạo. Từ tháng 8/2026, dashboard có thể hiện gói Starter dưới tên `0.5c-512mb`.

Ba dịch vụ đầu không dùng được gói free, vì ba lý do:

- Dịch vụ free không nhận kết nối từ mạng nội bộ.
- Dịch vụ free tự ngủ sau 15 phút.
- Dịch vụ free bị chặn gửi ra các cổng SMTP 25, 465 và 587.

Postgres free thì bị xóa sau 30 ngày.

Khi không demo, bấm **Suspend** ở ba dịch vụ để ngừng tính tiền chạy máy. Postgres vẫn tính tiền cho tới khi bị xóa.

## Chuẩn bị (một lần)

1. **Gmail App Password**
   - Tài khoản Google phải bật xác minh 2 bước.
   - Vào myaccount.google.com, mục "App passwords", tạo một mật khẩu tên Seahorses. Đây là `SMTP_PASSWORD`.
   - Gmail gửi được khoảng 500 thư mỗi ngày.
2. **API key Gemini**
   - Mở [aistudio.google.com/apikey](https://aistudio.google.com/apikey) và bấm **Create API key**.
   - Dán thẳng vào Render. Không gửi key qua chat hay đưa vào Git.
   - Xem hạn mức của mình ở trang Rate Limits của AI Studio. Số lượt mỗi ngày của gói miễn phí rất thấp và có thể đổi.
3. **Khóa mã hóa dữ liệu:** chạy `echo "1:$(openssl rand -base64 32)"`. Kết quả là `APP_MASTER_KEYS`. Cất bản sao ở nơi an toàn: mất khóa là mất dữ liệu đã mã hóa.

## Tạo máy demo

1. Trên Render, vào **New > Blueprint**, chọn repo này và nhánh có `render.yaml`.
2. Render **không hỏi** và không tạo các biến `sync: false` nằm trong env group, nên lần deploy đầu của `workwell-api` sẽ lỗi vì thiếu biến. Vào **Env Groups > workwell-staging** và tự thêm:

   | Biến | Giá trị |
   |---|---|
   | `PUBLIC_BASE_URL` | Địa chỉ `https://...onrender.com` của `workwell-web` |
   | `APP_MASTER_KEYS` | Kết quả lệnh ở phần Chuẩn bị |
   | `SMTP_USERNAME` | Địa chỉ Gmail |
   | `SMTP_FROM` | `Seahorses Demo <địa chỉ Gmail>`. Gmail thay `From` khác bằng địa chỉ đăng nhập. |
   | `SMTP_PASSWORD` | App Password |
   | `GEMINI_API_KEY` | Key ở phần Chuẩn bị |

3. Vào **Env Groups > workwell-staging** và kiểm tra: `AI_BACKEND` = `gemini_api`, `ALLOW_GEMINI_API_KEY` = `true`, `LLM_CHAT_MODEL` = `gemini-3.5-flash-lite`, `GEMINI_API_KEY` có giá trị. Thiếu biến nào thì thêm tay.
4. Lần deploy đầu xong, mở `workwell-web` và chép địa chỉ `https://workwell-web-xxxx.onrender.com`. Đặt địa chỉ này vào `PUBLIC_BASE_URL` (env group), rồi deploy lại cả ba dịch vụ. Thư mời và kiểm tra Origin dùng địa chỉ này.

`render.yaml` đặt `autoDeployTrigger: off`, nên đẩy code lên GitHub không tự triển khai. Muốn chạy bản mới thì bấm **Manual Deploy** ở cả ba dịch vụ, bắt đầu từ `workwell-api`. Mỗi lần deploy, `workwell-api` chạy `python -m app.cli prepare-db` trước. Lệnh này tạo role (chạy lại được), nâng cấp cơ sở dữ liệu và nạp cấu hình mặc định.

## Quản trị đầu tiên và tài khoản thử

1. **Tạo Quản trị:** mở **Shell** của `workwell-api` và chạy:

   ```sh
   python -m app.cli create-admin --email <Gmail của bạn> --full-name "Tên bạn"
   ```

   Lệnh in mã mời. Mở `<địa chỉ web>/activate`, nhập email, mã mời và đặt mật khẩu.
2. **Tạo danh sách người test:** chép [demo-users.example.csv](demo-users.example.csv) thành một file có đuôi `.local.csv`, ví dụ `nguoi-test.local.csv`. Git bỏ qua đuôi này. Điền email thật của người test:
   - mỗi nhân viên cần Tâm lý viên chính và phụ, là hai người khác nhau có trong file;
   - Quản lý để trống phòng ban thì xem được toàn công ty.
3. **Chạy script** từ máy của bạn (cần Python 3.9 trở lên):

   ```sh
   python3 infra/seed-demo.py --base-url https://workwell-web-xxxx.onrender.com \
     --admin-email <Gmail của bạn> nguoi-test.local.csv
   ```

   Script hỏi mật khẩu Quản trị, tạo phòng ban còn thiếu và tạo tài khoản. Mỗi người nhận thư mời thật, mã có hạn 72 giờ. Chạy lại thì bỏ qua email đã có. Thêm `--resend` để gửi lại thư mời cho người chưa kích hoạt.
4. **Gửi người test** [docs/HUONG_DAN_TEST_DEMO.md](../../docs/HUONG_DAN_TEST_DEMO.md).

## Kiểm tra sau mỗi lần triển khai

```sh
infra/render/check-staging.sh https://workwell-web-xxxx.onrender.com <email một nhân viên đã kích hoạt>
```

Script kiểm các mục sau:

- HTTPS và chuyển hướng từ HTTP;
- các header bảo mật (CSP, HSTS, `X-Frame-Options`);
- tài liệu API đã ẩn;
- API và cơ sở dữ liệu trả lời;
- đăng nhập nhân viên, chat một câu với AI thật, rồi xóa phiên chat và đăng xuất.

Mật khẩu được hỏi khi chạy và không lưu lại.

## Khi có lỗi

- **`preDeployCommand` thất bại:** xem log deploy của `workwell-api`. `Cấu hình staging không an toàn: ...` liệt kê đúng biến cần sửa.
- **Không có thư:** xem log `workwell-worker`.
  - `email_retry` với `SMTPAuthenticationError` nghĩa là sai App Password hoặc sai `SMTP_USERNAME`.
  - Thư vào mục Spam thì bảo người test đánh dấu "Không phải spam".
- **Chat báo AI lỗi:** mở **Shell** của `workwell-api` và chạy `python -m app.cli check-ai`. Lệnh thử ba việc AI (tốn ba lượt gọi). Dòng log `ai_call_failed` có `status`:
  - `429`: hết hạn mức của gói miễn phí. Đợi sang ngày hoặc phút sau, hoặc bật billing cho project của key.
  - `404`: sai tên model ở `LLM_CHAT_MODEL`, `LLM_SOS_MODEL` hoặc `LLM_SUMMARY_MODEL`.
  - `400` hoặc `403`: sai `GEMINI_API_KEY` hoặc key bị hạn chế.
- **Dear Little Me báo "Dịch vụ tạo ảnh tạm thời bận":** xem log `workwell-api`.
  - `dlm_generate_failed` với `error_type` `BudgetExceeded`: Redis đã gần đầy (xem mục bên dưới).
  - `ai_call_failed`: như chat ở trên; `404` là sai tên model ở `LLM_IMAGE_MODEL`.
  - Thử model ảnh: `python -m app.cli check-ai --image <tệp ảnh>` (tốn thêm một lượt). Chỉ dùng ảnh khuôn mặt tổng hợp.
- **Trang báo "Đã có lỗi xảy ra" còn `/healthz` vẫn `ok`:** Nginx không nối được tới API. Trong Shell của `workwell-web`, chạy `wget -qO- "http://$API_HOSTPORT/healthz"`. API nghe cổng 8000; log khởi động của web in địa chỉ đang dùng ở dòng `API_HOSTPORT=...`.
- **Mọi người bị giới hạn đăng nhập cùng lúc:** Nginx lấy địa chỉ khách từ header `True-Client-IP` do lớp Cloudflare trước Render ghi ([infra/nginx/proxy/render.conf](../nginx/proxy/render.conf)). Render không ghi trong tài liệu chính thức là header này luôn có. Nếu thiếu, mọi người dùng chung địa chỉ của proxy. Khi đó, báo lại kèm thời điểm để kiểm.

## Dear Little Me (tạo ảnh lúc nhỏ)

Giai đoạn thử dùng cùng khóa API của chat. Ảnh khuôn mặt đi tới gói miễn phí của Google, Google có thể lưu và xem. **Người test chỉ dùng ảnh khuôn mặt tổng hợp, không dùng ảnh thật**; giao diện cũng ghi rõ điều này khi `VITE_FREE_AI_NOTICE=1`.

Bật tính năng trong env group `workwell-staging`:

1. Đặt `LLM_IMAGE_MODEL` là tên một model Gemini tạo được ảnh. Để trống thì giao diện chỉ còn chế độ tự tải 2 ảnh.
2. Kiểm `DLM_URL_SECRET` đã có giá trị dài ít nhất 32 ký tự (blueprint tự tạo; nếu không thấy, đặt bằng `openssl rand -hex 32`). Thiếu thì API không khởi động khi đã có `LLM_IMAGE_MODEL`.
3. Deploy lại `workwell-api`, rồi trong Shell chạy `python -m app.cli check-ai --image <ảnh tổng hợp>`. Ảnh kết quả được lưu cạnh tệp gốc.

**Redis:** ảnh kết quả (đã mã hóa, khoảng 1 đến 2 MB mỗi ảnh) nằm trong Redis tối đa 15 phút, hoặc tới khi người dùng tải bưu thiếp. Redis gói miễn phí chỉ có 25 MB, dùng chung với phiên đăng nhập và hàng đợi gửi thư, chính sách `noeviction`: Redis đầy thì **đăng nhập hỏng**. Vì vậy API không lưu thêm ảnh khi tổng bộ nhớ Redis sẽ vượt `DLM_REDIS_BUDGET_MB` (mặc định 8); người dùng nhận "Dịch vụ tạo ảnh tạm thời bận" và không mất lượt.

- Nhiều người thử cùng lúc thì nên nâng `workwell-redis` lên gói trả phí (từ 256 MB) rồi tăng `DLM_REDIS_BUDGET_MB`.
- Có thể rút thời gian giữ ảnh: Quản trị đặt `dear_little_me_image_ttl_seconds` là 300 ở trang Cấu hình.

## Đổi sang Vertex sau này

Code không đổi, chỉ đổi biến trong env group `workwell-staging` (và trong [render.yaml](../../render.yaml)):

1. Trong Google Cloud project đã bật billing và Vertex AI (Agent Platform) API, tạo service account chỉ có vai trò **Vertex AI User** (`roles/aiplatform.user`, giao diện mới ghi "Agent Platform User") và tải khóa JSON.
2. Thêm Secret File `gcp-vertex.json` với nội dung khóa đó.
3. Đặt `AI_BACKEND=vertex`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION=asia-southeast1`, `GOOGLE_APPLICATION_CREDENTIALS=/etc/secrets/gcp-vertex.json`.
4. Xóa `ALLOW_GEMINI_API_KEY`, `GEMINI_API_KEY`, `LLM_CHAT_MODEL`; xem lại `LLM_IMAGE_MODEL` có trên Vertex ở vùng đã chọn. Còn `GEMINI_API_KEY` thì ứng dụng không khởi động. Xóa cả `VITE_FREE_AI_NOTICE` ở `workwell-web` rồi deploy lại web, để hết câu báo gói miễn phí.
5. Deploy lại, rồi chạy `python -m app.cli check-ai`. Container chạy bằng user 10001: nếu không đọc được Secret File thì báo lại.

## Thử trên máy trước khi triển khai

[sim.sh](sim.sh) dựng một bộ mô phỏng Render bằng Docker, project `wwrender`, không đụng tới stack `workwell`. Bộ mô phỏng gồm:

- Postgres có chủ cơ sở dữ liệu không phải superuser;
- URL cơ sở dữ liệu ghép từ `DB_*`;
- `prepare-db`;
- worker kèm beat;
- Nginx ở chế độ `render` sau một proxy HTTPS;
- SMTP bắt buộc STARTTLS và đăng nhập.

AI là bản giả.

```sh
infra/render/sim.sh up                               # https://localhost:8082
eval "$(infra/render/sim.sh env)" && infra/smoke-test.sh
infra/render/sim.sh staging                          # cấu hình staging khởi động được
infra/render/sim.sh down                             # xóa sạch
```

## Trước khi dùng thật (go-live)

Máy demo chưa đủ cho dữ liệu thật. Cần thêm:

- Đổi sang Vertex, bỏ `ALLOW_GEMINI_API_KEY`.
- Văn bản miễn trừ ghi log của Google, rồi `APP_ENV=production` và `AI_ZERO_RETENTION_VERIFIED=true`.
- Máy chủ thư của công ty (SPF/DKIM) thay cho Gmail cá nhân.
- Tên miền riêng.
- Sao lưu và thử khôi phục cơ sở dữ liệu.
- Bỏ `DB_ADMIN_USER` và `DB_ADMIN_PASSWORD` khỏi `workwell-api` sau khi chạy `bootstrap-db` bằng tay.
- Kiểm thử bảo mật và đánh giá DPIA.
