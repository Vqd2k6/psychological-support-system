# WorkWell backend

FastAPI + Celery, một ứng dụng chia module. Kiến trúc và quy ước API: [docs/10](../docs/10_Kien_Truc_Backend_Va_Quy_Uoc_API.md). Hợp đồng API: [docs/openapi.yaml](../docs/openapi.yaml).

Hiện có:

- **Milestone 1:** đăng nhập, phân quyền, quản trị nhân sự, phòng ban, cấu hình, nhật ký.
- **Milestone 2:** chat AI (SSE), tự đánh giá, lọc từ khóa an toàn, toàn bộ vòng đời ca SOS (cảnh báo, leo thang theo giờ làm việc, tiếp nhận, kết luận, chuyển giao), quản trị từ cấm và câu hỏi mẫu, đọc thông báo.
- **Milestone 3:** cổng hồ sơ của Tâm lý viên, tiến trình và check-in của nhân viên, dashboard Quản lý (ẩn ô theo k-anonymity, xuất CSV và PDF), thông báo tức thời (SSE), email gom đầu ca, xóa dữ liệu người nghỉ việc (tự động và theo yêu cầu).

## Chạy thử trên máy

Cần Docker.

```sh
cd infra
cp .env.example .env
docker compose up -d --build
docker compose exec api python -m app.cli create-admin --email admin@congty.vn --full-name "Quản Trị"
```

Lệnh cuối in mã mời. Frontend chưa có, nên kích hoạt bằng API:

```sh
curl -c cookies.txt http://localhost:8080/api/v1/auth/activate \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@congty.vn","inviteCode":"WW-...","password":"mat-khau-it-nhat-12-ky-tu","consentAccepted":true,"consentVersion":"v1"}'
```

| Địa chỉ | Nội dung |
|---|---|
| http://localhost:8080/api/v1/docs | Xem và thử API |
| http://localhost:8025 | Hộp thư thử (Mailpit): mã mời và liên kết đặt lại mật khẩu |

Đổi cổng bằng `HTTP_PORT` và `MAILPIT_PORT` trong `.env`; đổi `HTTP_PORT` thì sửa cả `PUBLIC_BASE_URL`.

Thao tác ghi sau đăng nhập cần header `X-CSRF-Token` bằng giá trị cookie `ww_csrf`. `POST` tạo mới cần thêm `Idempotency-Key` là một UUID.

Kiểm tra nhanh cả hệ thống: `./smoke-test.sh` (tạo thêm tài khoản và phòng ban thử, nên chỉ chạy trên môi trường thử). Script thử đăng nhập, gửi email, chữ trả lời của chat hiện qua Nginx, luồng an toàn (nhân viên nhắn từ khóa Nhóm 1 thì Tâm lý viên chính nhận email khẩn trong 10 giây rồi tiếp nhận và kết luận ca), vòng đời một hồ sơ, dashboard Quản lý, email gom, thông báo SSE và xóa sớm. Cần `AI_BACKEND=fake` (mặc định của `.env.example`).

Thử hỏng giữa lúc có ca SOS (chạy tay, mất khoảng 5 phút): khởi động bằng `FAKE_AI_DELAY=60 docker compose up -d` rồi chạy `./chaos-test.sh`. Script tắt worker, tắt Redis, và kill API khi AI giả đang xác nhận, rồi kiểm tra email khẩn vẫn tới Tâm lý viên. `FAKE_AI_DELAY` chỉ có tác dụng với `AI_BACKEND=fake`.

Dừng: `docker compose down`. Xóa cả dữ liệu: `docker compose down -v`.

## Phát triển

Cần [uv](https://docs.astral.sh/uv/) và Docker (test chạy trên PostgreSQL và Redis thật trong container tạm).

```sh
cd backend
uv sync
uv run ruff check . && uv run ruff format --check .
uv run mypy app
uv run lint-imports
uv run pytest
```

GitHub Actions ([ci.yml](../.github/workflows/ci.yml)) chạy các lệnh này, kiểm tra `docs/openapi.yaml` và chạy thử Docker Compose cho mỗi pull request.

Thêm endpoint: sửa `docs/openapi.yaml` trước, rồi theo danh sách kiểm ở docs/10 mục 2.6. Test tự so mọi phản hồi với tài liệu.

Thêm migration: `uv run alembic revision -m "ten"`, viết SQL tay, rồi `GRANT` quyền cho `ww_app` trên bảng mới.

## AI

Chọn nhà cung cấp bằng biến môi trường `AI_BACKEND` (docs/08 mục 5.1):

| Giá trị | Dùng khi | Cần |
|---|---|---|
| `fake` | phát triển, test, CI | không cần gì; không gọi mạng |
| `gemini_api` | thử với model thật, **chỉ dữ liệu giả** | `GEMINI_API_KEY`; trên staging và production cần thêm `ALLOW_GEMINI_API_KEY=true` (tạm thời) |
| `vertex` | dùng thật (mặc định) | `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION` khác `global`; production cần thêm `AI_ZERO_RETENTION_VERIFIED=true` |

Chỉ `role` và `content` của tin nhắn được gửi sang nhà cung cấp, không có id, tên, email hay phòng ban. Khóa API đặt trong `infra/.env` (không đưa vào Git, không gửi qua chat).

**Giai đoạn thử:** `ALLOW_GEMINI_API_KEY=true` cho phép máy chủ thật dùng API key của AI Studio; production khi đó cũng không đòi `AI_ZERO_RETENTION_VERIFIED`. Cờ này phải tắt trước go-live (D30). `python -m app.cli check-ai` thử khóa và model đang cấu hình.

**Bộ đánh giá** `evals/` chạy tay với model thật, không nằm trong CI. Chạy lại mỗi khi đổi hoặc nâng model hay lời nhắc:

```sh
GEMINI_API_KEY=... LLM_SOS_MODEL=gemini-3.5-flash-lite uv run python -m evals --delay 5
```

- Tự đặt khóa trong môi trường, không dán vào chat hay tệp được commit. `--delay 5` vừa với giới hạn mỗi phút của gói miễn phí; gói này cho `flash` quá ít lượt mỗi ngày nên đo phân loại bằng `flash-lite`.
- `--part risk|behavior` chạy một nửa. `--list` in bộ tình huống dạng markdown để đội Tâm lý rà (không cần khóa).
- Đạt khi không câu nguy cơ thật nào bị xếp `LOW_RISK`, ít nhất 80% câu thông tục được xếp `LOW_RISK` và chat không vi phạm. Mã thoát 2 nghĩa là có lời gọi lỗi, chưa kết luận được.
- Bộ đánh giá cũng liệt kê câu nguy cơ mà danh sách từ khóa mặc định không bắt được. Những câu này không mở ca SOS (`RK-07`).

## Tác vụ nền

`beat` đặt lịch, `worker` chạy: gửi email chờ (mỗi phút), **quét ca SOS** (`tick_sos_escalations`, mỗi phút: chốt ca chờ AI quá 30 giây, leo thang ca quá giờ, đẩy email khẩn đi ngay), sinh tóm tắt tín hiệu cho phiên đã gửi (`generate_signal_summaries`), **email gom đầu ca và nhắc việc** (`send_email_digest`, mỗi phút; tự biết mốc 08:00 và 13:30 đã qua chưa, chạy lại không gửi trùng), **xóa dữ liệu người nghỉ việc hết hạn lưu trữ** (`purge_offboarded`, 02:00; bỏ qua người còn ca SOS chưa kết luận), dọn dữ liệu hết hạn, quản lý phân vùng nhật ký. Việc gọi AI của chat chạy trong tiến trình API; nếu API chết giữa chừng thì tác vụ quét ca SOS vẫn chốt ca, còn câu trả lời chat bị bỏ và nhân viên gửi lại bằng cùng `Idempotency-Key`.

Lệnh chạy tay: `docker compose exec api python -m app.cli run-digest` (thêm `--now` để gom ngay, không đợi mốc).

## Khi triển khai thật

Với `APP_ENV=production`, hệ thống không khởi động nếu còn khóa mẫu, mật khẩu DB mẫu, `http://`, cookie không `Secure` hoặc SMTP không mã hóa.

`APP_ENV=staging` dùng cho máy demo ([infra/render/README.md](../infra/render/README.md)). Staging kiểm tra giống production, chỉ khác một điều: chưa bắt buộc `AI_ZERO_RETENTION_VERIFIED`. Vì vậy staging gọi AI thật trước khi có văn bản miễn trừ ghi log. Khi khởi động, staging ghi cảnh báo `staging_ai_zero_retention_unverified`, và chỉ được dùng dữ liệu giả.

Hai lệnh hỗ trợ khi dùng PostgreSQL dịch vụ không có superuser (như Render):

- `python -m app.cli bootstrap-db` tạo ba role tách quyền và chạy lại được nhiều lần. Lệnh đọc `DATABASE_ADMIN_URL` (chủ cơ sở dữ liệu, có `CREATEROLE`) và `WW_*_PASSWORD`.
- `python -m app.cli prepare-db` chạy lần lượt `bootstrap-db`, `alembic upgrade head` và `seed`. Đây là lệnh `preDeployCommand` của Render.

Khi có `DB_HOST`, package `app` tự ghép các URL cơ sở dữ liệu còn thiếu từ `DB_HOST`, `DB_PORT`, `DB_NAME`, `WW_*_PASSWORD` (và `DB_ADMIN_USER`, `DB_ADMIN_PASSWORD`) lúc được nạp ([app/deploy_env.py](app/deploy_env.py)). Nhờ vậy, lệnh chạy tay trong Render Shell cũng có địa chỉ cơ sở dữ liệu.

Ở production, chạy `bootstrap-db` bằng tay rồi xóa `DATABASE_ADMIN_URL` khỏi máy chủ.

Ngoài ra cần:

- **TLS:** `infra/nginx/nginx.conf.template` chỉ nghe HTTP. Đứng sau proxy HTTPS (như Render) thì đặt `NGINX_PROXY_MODE=render`. Nếu không, phải tự thêm chứng chỉ và chuyển hướng cổng 80 (docs/08 mục 7). HSTS tự bật khi khách dùng HTTPS.
- **Email:** bỏ dịch vụ `mailpit`, đặt `SMTP_*` về máy chủ thật.
- **Khóa:** giữ `APP_MASTER_KEYS` và `TOKEN_HASH_SECRET` ngoài nơi chứa bản sao lưu DB. Mất `APP_MASTER_KEYS` là mất dữ liệu đã mã hóa.
- **Nhiều máy chủ API:** Nginx phải là nơi duy nhất gọi được cổng 8000, vì địa chỉ IP của khách được lấy từ header do Nginx đặt.
