# WorkWell backend

FastAPI + Celery, một ứng dụng chia module. Kiến trúc và quy ước API: [docs/10](../docs/10_Kien_Truc_Backend_Va_Quy_Uoc_API.md). Hợp đồng API: [docs/openapi.yaml](../docs/openapi.yaml).

Hiện có Milestone 1: đăng nhập, phân quyền, quản trị nhân sự, phòng ban, cấu hình, nhật ký.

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

Kiểm tra nhanh cả hệ thống, gồm cả gửi email: `./smoke-test.sh` (tạo thêm một tài khoản Quản trị thử).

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

## Khi triển khai thật

Với `APP_ENV=production`, hệ thống không khởi động nếu còn khóa mẫu, mật khẩu DB mẫu, `http://`, cookie không `Secure` hoặc SMTP không mã hóa. Ngoài ra cần:

- **TLS:** `infra/nginx/nginx.conf` chỉ nghe HTTP. Thêm chứng chỉ, HSTS và chuyển hướng cổng 80 (docs/08 mục 7).
- **Email:** bỏ dịch vụ `mailpit`, đặt `SMTP_*` về máy chủ thật.
- **Khóa:** giữ `APP_MASTER_KEYS` và `TOKEN_HASH_SECRET` ngoài nơi chứa bản sao lưu DB. Mất `APP_MASTER_KEYS` là mất dữ liệu đã mã hóa.
- **Nhiều máy chủ API:** Nginx phải là nơi duy nhất gọi được cổng 8000, vì địa chỉ IP của khách được lấy từ header do Nginx đặt.
