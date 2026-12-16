# 08. Thiết kế Kiến trúc Kỹ thuật & Cơ sở dữ liệu (System Architecture & Database Design)

> **Mã tài liệu:** `WW-DESIGN-08` | **Phiên bản:** `1.6` *(Design-Locked Baseline · D1–D46)* | **Liên kết:** [← 07. Screen Spec & API Contract](./07_Screen_Spec_Va_API_Contract.md) · [Mục lục](./README.md) · [09. OpenAPI & Seed Data →](./09_OpenAPI_Va_Seed_Data.md)

Tài liệu này đặc tả chi tiết **kiến trúc hạ tầng Docker, mô hình bảo mật Same-Origin & Mã hóa, lược đồ CSDL PostgreSQL 16 (mapping SQLAlchemy 2.0), các thuật toán lõi (k-anonymity từng ô + ẩn bù, đồng hồ giờ làm việc SOS, lọc từ cấm 5 nhóm), kiến trúc Celery Worker (có Outbox) và Google Vertex AI (Gemini) Adapter**.

> **Thay đổi v1.6 so với v1.5 (`D39`–`D46`):** SOS chỉ bằng từ khóa Nhóm 1; SOS trong câu mở Tự đánh giá (bảng `assessment_submissions` có nháp); đồng hồ leo thang theo từng cấp (`level_started_at`, bỏ các cột đếm); `LOW_RISK` xóa bản ghi ca; ca mới sau khi ca cũ đã kết luận; chuyển giao giữa lúc có ca SOS; `email_outbox.priority`; `anonymized_stat_events` bỏ giờ phút; cấu hình AI chuyển sang biến môi trường; từ cấm đọc thẳng CSDL.
>
> **Thay đổi v1.5 so với v1.4 (`D31`–`D38`):** một vai trò mỗi tài khoản, phạm vi `COMPANY`, trạng thái `ACCEPTED` cho ca SOS, mã hóa thêm cột, phân nhóm Audit Log, bộ lọc từ cấm phân biệt dấu, worker dùng chung service bất đồng bộ với API, thêm bảng `email_outbox`, `user_imports`, `idempotency_keys`. Kiến trúc code và quy ước API: [tài liệu 10](./10_Kien_Truc_Backend_Va_Quy_Uoc_API.md).
>
> **Thay đổi v1.4 so với v1.3 (`D29`, `D30`):** (1) bỏ container `minio` — MinIO Community Edition đã ngừng phát hành bản dựng sẵn/maintenance mode và lifecycle S3 chỉ theo *ngày* nên không thể đảm bảo TTL 15 phút; ảnh tạm *Dear Little Me* lưu mã hóa trong Redis với `EXPIRE 900` (`D29`). (2) Production dùng **Vertex AI** để có Zero Data Retention thật; Gemini Developer API chỉ cho dev/staging (`D30`). (3) Sửa các lỗi kỹ thuật: regex Unicode, Celery sync/async, độ tin cậy email SOS (Outbox), đồng hồ SOS theo mốc thời gian, nguồn sự thật brute-force, đường dẫn Nginx cho SSE, thêm bảng phiên bản nền và mục Vận hành (§7).

---

## 1. Kiến trúc Hệ thống Tổng thể & Docker Compose Topology (`D27`)

### 1.1. Sơ đồ Kiến trúc Triển khai (Deployment Architecture)

```mermaid
flowchart TB
    Browser["Trình duyệt Nhân viên / Tâm lý viên / Quản lý / Quản trị"] -->|"HTTPS TLS 1.3 (Same-Origin)"| Nginx["Nginx Reverse Proxy"]

    Nginx -->|"/* (file tĩnh, fallback index.html)"| Web["Frontend SPA: Vite + React + TypeScript + Tailwind CSS (bản build nằm trong image nginx)"]
    Nginx -->|"/api/v1/* (REST + SSE Stream)"| Api["api: Python FastAPI (Async + Pydantic v2 + SQLAlchemy 2.0)"]

    Api -->|"asyncpg"| Pg[("postgres: PostgreSQL 16")]
    Api -->|"Session, Rate-limit, SSE Pub/Sub, ảnh tạm TTL 900s (db 0-2)"| Redis[("redis: AOF bật")]
    Api -->|"Vertex AI, Zero Data Retention (No PII)"| Gemini["Google Vertex AI - Gemini (Chat, SOS Classifier, Image Gen)"]

    Beat["beat: Celery Beat Scheduler"] -->|"Enqueue Periodic Tasks"| Redis
    Redis -->|"Consume Tasks (broker db 3, acks_late)"| Worker["worker: Celery Worker"]
    Worker -->|"asyncpg"| Pg
    Worker -->|"Immediate SOS & 08:00/13:30 Digest (Outbox)"| Smtp["SMTP Server (Prod) / Mailpit (Dev)"]
```

### 1.2. Đặc tả Các Container Dịch vụ (Docker Compose Blueprint)

| Service | Image / Runtime | Vai trò & Cấu hình Trọng yếu |
|---|---|---|
| `nginx` | `nginx:stable-alpine` *(pin minor/digest khi build)* | Điểm vào duy nhất (Same-Origin). Route `/` phục vụ bản build tĩnh của frontend (`try_files $uri /index.html`; file có hash trong `/assets/` cache dài hạn, `index.html` gửi `Cache-Control: no-cache`); route `/api/v1/` $\to$ `api:8000`. **`proxy_buffering off`, `proxy_http_version 1.1`, `proxy_read_timeout 300s`** chỉ áp cho 2 location SSE: `location ~ ^/api/v1/chat/sessions/[^/]+/messages$` và `location = /api/v1/notifications/stream` (Nginx **không** hỗ trợ mẫu glob `/chat/*/messages`). Giới hạn kích thước upload `client_max_body_size 12m` cho ảnh *Dear Little Me*. Gắn Security Headers (`Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, CSP chặt chẽ). |
| *(frontend, `D47`)* | `node:24-alpine` **chỉ ở bước build** (multi-stage), kết quả chép vào image `nginx` | SPA Vite + React + TypeScript + Tailwind CSS + HTML5 Canvas PNG renderer (Chứng chỉ, *Dear Little Me*, *Gieo quẻ*, *Energy Map*). Không có container frontend lúc chạy. Giao tiếp backend qua `/api/v1/*` dùng chung Origin (Cookie tự động đính kèm, không lộ API key ra trình duyệt). **Lưu ý triển khai:** (a) route guard 5 portal bằng loader của React Router gọi `GET /api/v1/me`; đây chỉ là trải nghiệm, quyền thật vẫn do API kiểm; (b) luồng Chat dùng `fetch` + `ReadableStream` để đọc SSE vì `EventSource` không hỗ trợ `POST`; (c) khi phát triển, Vite dev server proxy `/api/v1` tới API để vẫn chung Origin. |
| `api` | `python:3.12-slim` (FastAPI + Gunicorn/Uvicorn) | Xác thực Session, RBAC & Anti-IDOR Guards, Mã hóa AES-256-GCM, băm mật khẩu **Argon2id (`argon2-cffi`)**, Lọc từ cấm 5 nhóm ($<200$ms), SSE Streaming Gemini Chat, SOS 2 bước, Dashboard *k-anonymity* SQL, Import CSV/Excel (`openpyxl`/`csv`), Export PDF (`weasyprint`/`reportlab`) & CSV. **Gọi `ImageGenerationProvider` cho *Dear Little Me* chạy trực tiếp trong `api`** (async, timeout cứng 60s theo `NFR-PERF-04`, không qua Celery) và lưu ảnh tạm vào Redis (§1.3). Dùng SQLAlchemy **async** + `asyncpg`. |
| `worker` | `python:3.12-slim` (Celery Worker) | Chạy bất đồng bộ: (1) Gửi Email tức thì SOS / Mã mời / Quên MK; (2) Gửi Email Digest tổng hợp đầu ca; (3) Sinh AI Signal Summary khi nhân viên gửi phiên chat; (4) Thực thi dọn sạch dữ liệu định danh Offboarding 12 tháng; (5) **Outbox Dispatcher** gửi mọi bản ghi `email_outbox` đang chờ. **Task Celery là vỏ mỏng: gọi đúng service bất đồng bộ của API qua `asyncio.run`, với engine `asyncpg` + `NullPool` tạo riêng cho từng task** ([10 §1.4](./10_Kien_Truc_Backend_Va_Quy_Uoc_API.md)). Cấu hình bắt buộc: `task_acks_late=True`, `task_reject_on_worker_lost=True`, task idempotent. |
| `beat` | `python:3.12-slim` (Celery Beat) | Lập lịch Cron theo `Asia/Ho_Chi_Minh`: (a) Mỗi **1 phút** kiểm tra đồng hồ leo thang SOS trong `working_hours`; (b) **08:00 & 13:30** hằng ngày gửi Email Digest; (c) **02:00** hằng ngày chạy Daily Offboarding Purge; (d) Mỗi **1 phút** chạy `dispatch_email_outbox` (quét `email_outbox`, gồm email SOS và mã mời). Cấu hình `timezone="Asia/Ho_Chi_Minh"`, `enable_utc=True`. Chỉ chạy **đúng 1 instance** `beat`. |
| `postgres` | `postgres:16-alpine` | CSDL quan hệ chính; lưu timestamp `UTC` (`TIMESTAMPTZ`); chạy migrations qua **Alembic**. |
| `redis` | `redis:8-alpine` *(hoặc `valkey/valkey:8`, tương thích giao thức; pin minor)* | Bật **AOF (`appendonly yes`, `appendfsync everysec`)** và `maxmemory` + `maxmemory-policy noeviction`. Tách theo DB logic: `db0` session token (khóa là **hash SHA-256 của `session_id`**) & bộ đếm brute-force `auth:fail:{email}`; `db1` rate limiter + Pub/Sub SSE; `db2` ảnh tạm *Dear Little Me* (`dlm:{uuid}`, **`EXPIRE 900`**, blob đã mã hóa AES-256-GCM, tối đa 12 MB/khóa); `db3` Celery broker/result (`visibility_timeout` $\ge$ 1h). |
| `mailpit` | `axllent/mailpit` *(chỉ profile dev/staging)* | Giả lập SMTP server kiểm thử Email SOS tức thì & Digest 08:00/13:30 mà không gửi ra hộp thư thật. |

### 1.3. Lưu trữ Ảnh tạm *Dear Little Me* trong Redis (`D29`) & Bảng Phiên bản nền

**Luồng ảnh (TTL cứng ≤ 900s, không phụ thuộc tác vụ dọn):**
1. `POST /api/v1/games/dear-little-me/images` (multipart, $\le 10$ MB): `api` kiểm tra consent `D7` + quota, đọc ảnh vào RAM, gọi `ImageGenerationProvider` **ngay trong request** (không ghi đĩa). Thân request được tách multipart thẳng trong bộ nhớ, không qua `UploadFile` (Starlette ghi phần lớn hơn 1 MB ra tệp tạm). Lượt và `Idempotency-Key` được giữ trong một transaction ngắn trước khi gọi nhà cung cấp, nên không có kết nối cơ sở dữ liệu nào bị giữ trong lúc chờ (tối đa 60 giây). Ảnh kết quả được thu về cạnh dài 1024 px, PNG.
2. Ảnh kết quả được mã hóa AES-256-GCM bằng khóa suy từ `APP_MASTER_KEYS` qua HKDF (AAD = `uuid` + `user_id`) và `SET dlm:{uuid} <blob> EX <dear_little_me_image_ttl_seconds>` (mặc định 900) trong Redis `db2`. Ảnh upload gốc **không** được lưu. Trước khi `SET`, `api` đọc `used_memory`: nếu cộng thêm ảnh này vượt `DLM_REDIS_BUDGET_MB` (mặc định 8) thì coi là lỗi kỹ thuật (`ERR-GAME-003`, hoàn lượt), vì Redis đầy với `noeviction` làm hỏng đăng nhập.
3. `api` trả về URL tải dạng `/api/v1/games/dear-little-me/images/{uuid}?exp=…&sig=…` với `sig = HMAC_SHA256(DLM_URL_SECRET, uuid|user_id|exp)`, `exp` $\le$ 15 phút; endpoint kiểm tra session, `user_id`, chữ ký, rồi stream giải mã. `DEL` ngay khi nhân viên bấm *Tải xuống/Hủy* (`DELETE /games/dear-little-me/images/{uuid}`); mọi trường hợp còn lại Redis tự xóa khi hết `EX`. Lượt trong ngày được giữ chỗ trước khi gọi nhà cung cấp và hoàn lại khi lỗi, để hai request đồng thời không vượt hạn mức.
4. Vì TTL do Redis thực thi, **không cần** bucket lifecycle hay tác vụ dọn. Redis `db2` dùng chung instance nên cần `maxmemory` đủ (100 đồng thời $\times$ $\le$ 12 MB $\approx$ 1.2 GB tối đa; thực tế thấp hơn nhiều) và giám sát `used_memory`.

**Bảng phiên bản nền (tối thiểu; pin minor trong `Dockerfile`/`pyproject.toml`/`package.json`, kiểm tra lại mỗi quý):**

| Thành phần | Baseline | Ghi chú |
|---|---|---|
| Python | 3.12 | Hỗ trợ bảo mật tới 10/2028 |
| FastAPI / Pydantic | FastAPI $\ge$ 0.115, Pydantic v2 | Sinh OpenAPI 3.1 |
| SQLAlchemy / Alembic / asyncpg | SQLAlchemy 2.0.x, Alembic 1.13+, asyncpg (API và worker) | Alembic autogenerate **không** phát hiện trigger/partial index ⇒ viết tay trong migration |
| Celery | 5.4+ (broker Redis) | `acks_late`, Outbox |
| PostgreSQL | 16 (hỗ trợ tới 11/2028) | `gen_random_uuid()` có sẵn từ PG 13 |
| Node.js / Vite / React | Node 24 LTS (chỉ để build); Vite, React, React Router (data router), TanStack Query, openapi-typescript/openapi-fetch: bản ổn định mới nhất lúc dựng khung | Pin trong `package.json` + lockfile. Node 22 ở chế độ Maintenance |
| Nginx | nhánh `stable` | Không dùng nhánh mainline cũ (1.27) |
| Redis | 8.x (hoặc Valkey 8) | `redis:7` đổi giấy phép; chọn bản có AOF |
| `google-genai` | bản mới nhất, chế độ `vertexai=True` | Pin phiên bản + pin **model ID** trong `system_configs` |

---

## 2. Thiết kế Bảo mật, Phiên Đăng nhập & Mã hóa Dữ liệu

### 2.1. Xác thực Same-Origin, Cookie & Chống CSRF
1. Khi `POST /api/v1/auth/login` thành công:
   - **Brute-force (nguồn sự thật duy nhất):** bộ đếm sai mật khẩu nằm ở Redis `auth:fail:{email}` (TTL 15 phút, khóa khi $\ge 5$). Khi khóa, API ghi `users.locked_until` **chỉ để Quản trị xem/mở khóa**; cột `users.failed_login_count` chỉ phản ánh số liệu hiển thị, không dùng để quyết định khóa.
   - API sinh `session_id` ngẫu nhiên 256-bit (`secrets.token_urlsafe(32)`), lưu metadata phiên vào Redis dưới khóa `sess:{sha256(session_id)}` (không lưu `session_id` thô) gồm (`user_id`, `role`, `csrf`, `version`, `idle`, `created_at`, `last_activity_at`; `version` phải khớp `users.session_version`) kèm TTL idle timeout (`1800s` cho `PSYCHOLOGIST`/`ADMIN`/`MANAGER`; `3600s` cho `EMPLOYEE`).
   - Trả về trình duyệt 2 cookie:
     - `ww_session`: `HttpOnly; Secure; SameSite=Lax; Path=/` (JavaScript không đọc được).
     - `ww_csrf`: `Secure; SameSite=Lax; Path=/` (Frontend đọc và gắn vào header `X-CSRF-Token` cho mọi request `POST`/`PUT`/`PATCH`/`DELETE`).
2. Middleware `SlidingIdleTimeout`: Mỗi API request hợp lệ cập nhật `last_activity_at` và gia hạn TTL Redis; khi người dùng bấm `Đăng xuất` hoặc `Đổi mật khẩu` hoặc `Quản trị khóa tài khoản`, hệ thống xóa ngay toàn bộ key phiên của `user_id` trong Redis.

### 2.2. Mã hóa Tầng Ứng dụng (AES-256-GCM với Key Versioning)
- Các cột dữ liệu nhạy cảm tuyệt đối **không** lưu dạng văn bản rõ trong PostgreSQL:
  - `ai_chat_messages.content_encrypted`
  - `ai_chat_sessions.ai_signal_summary_encrypted`
  - `assessment_submissions.open_answers_encrypted`
  - `psychology_cases.private_notes_encrypted`
  - `psychologist_advice.content_encrypted`
  - `psychology_cases.reason_for_contact_encrypted`, `appointments.details_encrypted`, `support_plans.*_encrypted`, `progress_checkins.*_encrypted` (`D36`)
  - Dữ liệu tạm: `email_outbox.payload_encrypted`, `user_imports.rows_encrypted`, `idempotency_keys.response_body_encrypted`
- **Cơ chế mã hóa:**
  - Dùng `AES-256-GCM` với **Nonce ngẫu nhiên 96-bit** riêng cho từng bản ghi và `AAD` (Associated Authenticated Data) gắn với `record_id` + `table_name` (chống tráo đổi bản ghi giữa các hàng/bảng).
  - **`id` bản ghi phải do ứng dụng sinh (`uuid4()`) trước khi mã hóa** để dùng làm AAD; không dựa vào `DEFAULT gen_random_uuid()` của DB cho các bảng có cột `*_encrypted`.
  - Mô hình dùng **master key trực tiếp có `key_version`** (không có DEK riêng từng bản ghi). Giới hạn nonce ngẫu nhiên 96-bit an toàn ở quy mô $\ll 2^{32}$ bản ghi/khóa (đủ cho 100–500 nhân sự); xoay khóa bằng cách tăng `key_version` và re-encrypt nền dần. Nếu sau này cần DEK theo bản ghi, nâng cấp lên envelope encryption thực sự bằng KMS.
  - Định dạng lưu trữ trong DB (`TEXT` hoặc `BYTEA`): `v{key_version}:{base64(nonce + ciphertext + tag)}`.
  - `APP_MASTER_KEYS` quản lý qua KMS hoặc biến môi trường bí mật tách biệt khỏi máy chủ CSDL (sao lưu CSDL tự động không giải mã được nếu không có Master Key). Hỗ trợ `key_version` để xoay khóa an toàn không gián đoạn.

### 2.3. Băm Giả danh Một chiều cho Thống kê (`employee_anon_hash` & `case_anon_hash`)
> **Lưu ý (pseudonymization):** HMAC chỉ không thể đảo ngược khi **không** có `STAT_HMAC_SECRET`. Ai nắm secret *và* bảng `users` có thể tính lại hash của một `user_id` cụ thể. Vì vậy `STAT_HMAC_SECRET` phải được lưu tách khỏi `APP_MASTER_KEYS` và khỏi DB, chỉ `api` đọc được, và phải được ghi nhận là biện pháp *giả danh hóa* trong hồ sơ DPIA; tính ẩn danh với Quản lý được bảo đảm bằng *k-anonymity* ở §4.1.
- Để đếm **Unique Employees** và lấy **Phiếu Đánh giá mới nhất/hồ sơ** mà không lưu `user_id` hay `case_id` trong bảng `anonymized_stat_events`:
  - `employee_anon_hash = HMAC_SHA256(STAT_HMAC_SECRET, f"{user_id}")` (64 ký tự hex).
  - `case_anon_hash = HMAC_SHA256(STAT_HMAC_SECRET, f"{case_id}")`.
- Nhờ thiết kế này, dù nhân viên xóa vĩnh viễn phiên chat nội bộ hay người nghỉ việc yêu cầu xóa sớm hồ sơ (`users` / `psychology_cases` bị xóa sạch PII), các sự kiện trong `anonymized_stat_events` vẫn tính chính xác `COUNT(DISTINCT employee_anon_hash)` và kiểm tra *k-anonymity* mà không thể dịch ngược ra cá nhân.

---

## 3. Lược đồ Cơ sở dữ liệu PostgreSQL 16 (Physical Schema DDL)

Toàn bộ các bảng được định nghĩa tương ứng 1-1 với **SQLAlchemy 2.0 Async ORM Models** và quản lý migration bằng **Alembic**.

### 3.1. Nhóm Bảng Tổ chức, Nhân sự & Xác thực

```sql
-- PostgreSQL >= 13 có sẵn gen_random_uuid(); KHÔNG cần extension pgcrypto.

-- Mã phòng ban và mã Khối không được trùng nhau, và không được là 'COMPANY' (dùng trong cột
-- manager_scope_codes của tệp import). Trùng trong cùng bảng: UNIQUE. Trùng giữa hai bảng: service
-- kiểm tra sau khi lấy pg_advisory_xact_lock, để hai request cùng lúc không cùng lọt qua.
CREATE TABLE department_groups (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(40) NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9-]*$' AND code <> 'COMPANY'),
    name        VARCHAR(120) NOT NULL UNIQUE,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE departments (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(40) NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9-]*$' AND code <> 'COMPANY'),
    name        VARCHAR(120) NOT NULL,
    group_id    UUID REFERENCES department_groups(id) ON DELETE SET NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email                     VARCHAR(255) NOT NULL UNIQUE CHECK (email = lower(email)),
    full_name                 VARCHAR(150) NOT NULL,
    phone_number              VARCHAR(30),
    personal_email            VARCHAR(255),
    password_hash             TEXT,
    -- D33: mỗi tài khoản đúng một vai trò
    role                      VARCHAR(20) NOT NULL
                              CHECK (role IN ('EMPLOYEE', 'PSYCHOLOGIST', 'ADMIN', 'MANAGER')),
    department_id             UUID REFERENCES departments(id) ON DELETE RESTRICT,
    primary_psychologist_id   UUID REFERENCES users(id) ON DELETE RESTRICT,
    backup_psychologist_id    UUID REFERENCES users(id) ON DELETE RESTRICT,
    is_absent                 BOOLEAN NOT NULL DEFAULT FALSE,
    status                    VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                              CHECK (status IN ('PENDING', 'ACTIVE', 'DEACTIVATED')),
    consent_at                TIMESTAMPTZ,
    consent_version           VARCHAR(32),
    ai_image_consent_at       TIMESTAMPTZ,
    ai_image_consent_version  VARCHAR(32),
    session_version           INTEGER NOT NULL DEFAULT 0, -- Tăng khi đổi mật khẩu, khóa hoặc mở lại; phiên mang số cũ hết hiệu lực ngay
    failed_login_count        INTEGER NOT NULL DEFAULT 0, -- chỉ để hiển thị; nguồn quyết định khóa là Redis auth:fail:{email}
    locked_until              TIMESTAMPTZ,                -- ghi khi bị khóa, để Quản trị xem/mở khóa
    deactivated_at            TIMESTAMPTZ,
    created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Nhân viên chưa khóa bắt buộc có phòng ban và hai Tâm lý viên.
    -- TLV được gán phải có role = 'PSYCHOLOGIST' và đang ACTIVE: service kiểm tra, có khóa hàng TLV.
    CONSTRAINT chk_employee_assignment CHECK (
        role <> 'EMPLOYEE' OR status = 'DEACTIVATED' OR (
            department_id IS NOT NULL
            AND primary_psychologist_id IS NOT NULL
            AND backup_psychologist_id IS NOT NULL
        )
    ),
    CONSTRAINT chk_only_employee_has_psychologist CHECK (
        role = 'EMPLOYEE' OR (primary_psychologist_id IS NULL AND backup_psychologist_id IS NULL)
    ),
    CONSTRAINT chk_active_has_password CHECK (status <> 'ACTIVE' OR password_hash IS NOT NULL),
    -- D5: TLV chính và dự phòng phải khác nhau
    CONSTRAINT chk_distinct_psychologists
        CHECK (primary_psychologist_id IS NULL
               OR backup_psychologist_id IS NULL
               OR primary_psychologist_id <> backup_psychologist_id)
);

CREATE INDEX idx_users_primary_psy ON users (primary_psychologist_id) WHERE primary_psychologist_id IS NOT NULL;
CREATE INDEX idx_users_backup_psy  ON users (backup_psychologist_id)  WHERE backup_psychologist_id IS NOT NULL;
CREATE INDEX idx_users_department  ON users (department_id);

-- D34: COMPANY | GROUP | DEPARTMENT
CREATE TABLE manager_scopes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    manager_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    scope_type      VARCHAR(12) NOT NULL CHECK (scope_type IN ('COMPANY', 'GROUP', 'DEPARTMENT')),
    department_id   UUID REFERENCES departments(id) ON DELETE CASCADE,
    group_id        UUID REFERENCES department_groups(id) ON DELETE CASCADE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_scope_target CHECK (
        (scope_type = 'COMPANY'    AND department_id IS NULL     AND group_id IS NULL) OR
        (scope_type = 'GROUP'      AND department_id IS NULL     AND group_id IS NOT NULL) OR
        (scope_type = 'DEPARTMENT' AND department_id IS NOT NULL AND group_id IS NULL)
    ),
    CONSTRAINT uq_manager_scope UNIQUE NULLS NOT DISTINCT (manager_user_id, scope_type, department_id, group_id)
);

CREATE TABLE invite_codes (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash   VARCHAR(128) NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    is_used     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_invite_user ON invite_codes (user_id);

CREATE TABLE password_reset_tokens (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  VARCHAR(128) NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    is_used     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_reset_user ON password_reset_tokens (user_id);

-- Kết quả kiểm tra tệp import; rows_encrypted bị xóa (NULL) khi commit hoặc hết hạn
CREATE TABLE user_imports (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status         VARCHAR(12) NOT NULL CHECK (status IN ('INVALID', 'READY', 'COMMITTED', 'EXPIRED')),
    file_name      VARCHAR(255) NOT NULL,
    total_rows     INTEGER NOT NULL,
    valid_rows     INTEGER NOT NULL,
    errors         JSONB NOT NULL DEFAULT '[]'::jsonb, -- chỉ số dòng, tên cột, mã lỗi; không chép lại giá trị ô
    rows_encrypted TEXT,
    expires_at     TIMESTAMPTZ NOT NULL,
    committed_at   TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- D38: chống tạo trùng khi client gửi lại. Ghi cùng transaction với nghiệp vụ; dọn sau 24 giờ
CREATE TABLE idempotency_keys (
    user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint                VARCHAR(120) NOT NULL, -- 'POST /admin/users'
    idempotency_key         UUID NOT NULL,
    request_hash            CHAR(64) NOT NULL,     -- SHA-256 của path params + body
    response_status         SMALLINT,
    response_body_encrypted TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, endpoint, idempotency_key)
);
CREATE INDEX idx_idempotency_created ON idempotency_keys (created_at);
```

### 3.2. Nhóm Bảng Hồ sơ Độc lập, Chat AI, Tự đánh giá & SOS

```sql
CREATE TABLE psychology_cases (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_code               VARCHAR(32) NOT NULL UNIQUE, -- VD: WW-CASE-2026-0001; lấy từ sequence case_code_seq (số tăng liên tục, ghép năm khi tạo)
    employee_id             UUID REFERENCES users(id) ON DELETE SET NULL,
    psychologist_id         UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status                  VARCHAR(25) NOT NULL DEFAULT 'PENDING_REVIEW'
                            CHECK (status IN (
                                'PENDING_REVIEW', 'REVIEWED', 'SCHEDULED',
                                'PLAN_ACTIVE', 'ARCHIVED', 'FROZEN_OFFBOARDED', 'PURGED'
                            )),
    reason_for_contact_encrypted TEXT,
    private_notes_encrypted TEXT,
    archived_at             TIMESTAMPTZ,
    purge_scheduled_at      TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_cases_employee ON psychology_cases (employee_id);
CREATE INDEX idx_cases_psychologist ON psychology_cases (psychologist_id);
-- Vòng đời (M3): PENDING_REVIEW -> REVIEWED (Tâm lý viên đánh dấu đã đọc bài đầu tiên)
--   -> SCHEDULED (đặt lịch; cần ít nhất 1 bài gửi, thiếu thì ERR-CASE-003 NO_SUBMISSION)
--   -> PLAN_ACTIVE (lập kế hoạch; cần lịch hẹn, thiếu thì ERR-CASE-003 NO_APPOINTMENT)
--   -> ARCHIVED (cần ít nhất 1 phiếu đánh giá, thiếu thì ERR-CASE-001).
-- Trạng thái chỉ tiến, không lùi. FROZEN_OFFBOARDED khi nhân viên nghỉ việc, PURGED sau khi xóa định danh.
-- ARCHIVED, FROZEN_OFFBOARDED, PURGED chỉ đọc: mọi thao tác ghi trả ERR-CASE-002.

-- D18: Tối đa 01 Hồ sơ đang mở cho mỗi nhân viên tại một thời điểm
CREATE UNIQUE INDEX uq_one_open_case_per_employee
    ON psychology_cases (employee_id)
    WHERE employee_id IS NOT NULL
      AND status NOT IN ('ARCHIVED', 'FROZEN_OFFBOARDED', 'PURGED');

CREATE TABLE ai_chat_sessions (
    id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id                  UUID REFERENCES users(id) ON DELETE CASCADE,
    case_id                      UUID REFERENCES psychology_cases(id) ON DELETE SET NULL,
    title                        VARCHAR(200) NOT NULL,
    visibility                   VARCHAR(25) NOT NULL DEFAULT 'PRIVATE'
                                 CHECK (visibility IN (
                                     'PRIVATE', 'SUBMITTED', 'SOS_PENDING_CONFIRM', 'SOS_ESCALATED'
                                 )),
    message_count                INTEGER NOT NULL DEFAULT 0,
    reply_expires_at             TIMESTAMPTZ, -- khóa 'AI đang trả lời'; tự hết hạn nên API chết giữa chừng không khóa phiên mãi (ERR-CHAT-006)
    ai_signal_summary_encrypted  TEXT,
    submitted_at                 TIMESTAMPTZ,
    reviewed_at                  TIMESTAMPTZ,
    created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ai_chat_messages (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id          UUID NOT NULL REFERENCES ai_chat_sessions(id) ON DELETE CASCADE,
    sender              VARCHAR(15) NOT NULL CHECK (sender IN ('EMPLOYEE', 'AI')),
    content_encrypted   TEXT NOT NULL,
    client_key          VARCHAR(80), -- Idempotency-Key của lượt gửi (không dùng bảng idempotency_keys vì là luồng SSE)
    triggered_sos       BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_chat_msg_client_key ON ai_chat_messages (session_id, client_key)
    WHERE client_key IS NOT NULL AND sender = 'EMPLOYEE';

CREATE TABLE sos_escalations (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id              UUID REFERENCES ai_chat_sessions(id) ON DELETE SET NULL,
    assessment_id           UUID, -- FK tới assessment_submissions, thêm sau khi tạo bảng đó
    case_id                 UUID REFERENCES psychology_cases(id) ON DELETE SET NULL,
    employee_id             UUID REFERENCES users(id) ON DELETE SET NULL,
    primary_psychologist_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    backup_psychologist_id  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    state                   VARCHAR(30) NOT NULL DEFAULT 'PENDING_AI_CONFIRM'
                            CHECK (state IN (
                                'PENDING_AI_CONFIRM', 'SENT_PRIMARY',
                                'PRIMARY_ESCALATED', 'ADMIN_NOTIFIED', 'ACCEPTED', 'ACKNOWLEDGED'
                            )), -- D43: không còn DISMISSED, LOW_RISK xóa hẳn bản ghi
    ai_risk_level           VARCHAR(20) CHECK (ai_risk_level IN ('HIGH_RISK', 'UNCERTAIN', 'TIMEOUT_FALLBACK')), -- TIMEOUT_FALLBACK gồm lỗi, quá hạn và nội dung bị chặn
    review_outcome          VARCHAR(20) CHECK (review_outcome IN ('CONFIRMED_RISK', 'FALSE_POSITIVE')),
    admin_notified_at       TIMESTAMPTZ, -- lúc báo Quản trị (ADMIN_NOTIFIED)
    level_started_at        TIMESTAMPTZ, -- D44: mốc bắt đầu của cấp hiện tại; số phút làm việc tính từ đây mỗi lần quét
    keyword_matched_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ai_confirmed_at         TIMESTAMPTZ,
    sent_at                 TIMESTAMPTZ,
    escalated_at            TIMESTAMPTZ,
    accepted_at             TIMESTAMPTZ, -- D32: bấm Tiếp nhận, dừng đồng hồ
    accepted_by_id          UUID REFERENCES users(id) ON DELETE SET NULL,
    acknowledged_at         TIMESTAMPTZ, -- có kết luận, tắt banner đỏ
    acknowledged_by_id      UUID REFERENCES users(id) ON DELETE SET NULL,
    legal_retain_until      TIMESTAMPTZ -- D25: Giữ metadata 24 tháng khi Xóa sớm
);

-- D41: ca đã kết luận mà phiên lại dính Nhóm 1 thì tạo ca mới,
-- nên chỉ cấm trùng giữa các ca CHƯA kết luận.
CREATE UNIQUE INDEX uq_sos_open_session ON sos_escalations (session_id)
    WHERE session_id IS NOT NULL AND state <> 'ACKNOWLEDGED';
CREATE UNIQUE INDEX uq_sos_open_assessment ON sos_escalations (assessment_id)
    WHERE assessment_id IS NOT NULL AND state <> 'ACKNOWLEDGED';
CREATE INDEX idx_sos_clock ON sos_escalations (state)
    WHERE state IN ('PENDING_AI_CONFIRM', 'SENT_PRIMARY', 'PRIMARY_ESCALATED');

CREATE TABLE assessment_submissions (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id             UUID REFERENCES users(id) ON DELETE SET NULL,
    case_id                 UUID REFERENCES psychology_cases(id) ON DELETE CASCADE, -- NULL khi còn nháp
    status                  VARCHAR(12) NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('DRAFT', 'SUBMITTED', 'EXPIRED')),
    question_set            SMALLINT NOT NULL DEFAULT 1 CHECK (question_set IN (1, 2)), -- bộ câu hỏi đã trả lời; bài mới ghi 2 (D53)
    open_answers_encrypted  TEXT NOT NULL,
    sos_answer_encrypted    TEXT, -- câu mở đã kích hoạt SOS, giữ riêng dù nhân viên sửa lại (D40)
    quiz_choices            JSONB, -- NULL khi còn nháp
    not_ready_count         INTEGER NOT NULL DEFAULT 0,
    triggered_sos           BOOLEAN NOT NULL DEFAULT FALSE,
    submitted_at            TIMESTAMPTZ, -- NULL khi còn nháp
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at             TIMESTAMPTZ,
    CHECK (status <> 'SUBMITTED' OR (case_id IS NOT NULL AND quiz_choices IS NOT NULL AND submitted_at IS NOT NULL))
);
-- D40: tối đa một nháp cho mỗi nhân viên
CREATE UNIQUE INDEX uq_one_draft_per_employee ON assessment_submissions (employee_id)
    WHERE status = 'DRAFT';

ALTER TABLE sos_escalations ADD CONSTRAINT fk_sos_assessment
    FOREIGN KEY (assessment_id) REFERENCES assessment_submissions(id) ON DELETE SET NULL;

CREATE TABLE psychologist_advice (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id             UUID NOT NULL REFERENCES psychology_cases(id) ON DELETE CASCADE,
    psychologist_id     UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    content_encrypted   TEXT NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE psychologist_evaluations (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id               UUID NOT NULL REFERENCES psychology_cases(id) ON DELETE CASCADE,
    psychologist_id       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    issue_category_codes  TEXT[] NOT NULL CHECK (cardinality(issue_category_codes) >= 1),
    severity_level        VARCHAR(20) NOT NULL CHECK (severity_level IN (
                              'L1_STABLE', 'L2_MILD', 'L3_MODERATE', 'L4_HIGH', 'L5_CRITICAL'
                          )),
    progress_status       VARCHAR(20) NOT NULL CHECK (progress_status IN (
                              'NEW', 'IN_PROGRESS', 'IMPROVING', 'STABILIZED', 'NEEDS_FOLLOWUP'
                          )),
    sources               TEXT[],
    evaluated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE appointments (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id       UUID NOT NULL UNIQUE REFERENCES psychology_cases(id) ON DELETE CASCADE, -- mỗi hồ sơ một lịch
    scheduled_at  TIMESTAMPTZ NOT NULL,
    details_encrypted TEXT NOT NULL,
    reminded_on   DATE, -- ngày đã gửi nhắc lịch, tránh nhắc hai lần
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE support_plans (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id             UUID NOT NULL UNIQUE REFERENCES psychology_cases(id) ON DELETE CASCADE, -- sửa tại chỗ
    goal_encrypted               TEXT NOT NULL,
    employee_actions_encrypted   TEXT NOT NULL,
    specialist_support_encrypted TEXT NOT NULL,
    review_date         DATE NOT NULL,
    review_notified_on  DATE, -- ngày rà soát đã được nhắc
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE progress_checkins (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id        UUID NOT NULL REFERENCES support_plans(id) ON DELETE CASCADE,
    progress_note_encrypted  TEXT NOT NULL,
    barriers_note_encrypted  TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.3. Nhóm Bảng Thông báo, Audit Log, Thống kê Ẩn danh, Yêu cầu Xóa sớm & Game

```sql
CREATE TABLE notifications (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel        VARCHAR(25) NOT NULL CHECK (channel IN ('IN_APP', 'EMAIL_DIGEST', 'EMAIL_IMMEDIATE')),
    priority       VARCHAR(25) NOT NULL DEFAULT 'NORMAL'
                   CHECK (priority IN ('NORMAL', 'HIGH_SOS', 'ADMIN_NO_CONTENT')),
    neutral_title  VARCHAR(255) NOT NULL,
    target_route   VARCHAR(255),
    is_read        BOOLEAN NOT NULL DEFAULT FALSE,
    email_sent_at  TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notif_digest_queue
    ON notifications (recipient_id, channel)
    WHERE channel = 'EMAIL_DIGEST' AND email_sent_at IS NULL;

-- Mọi email gửi ngay (mã mời, quên mật khẩu, SOS) đi qua outbox, ghi cùng transaction với nghiệp vụ.
-- Mã mời và token chỉ lưu dạng băm ở bảng gốc, nên nội dung email chờ gửi được mã hóa ở đây
-- và đặt về NULL ngay khi gửi xong. Celery task `dispatch_email_outbox` quét mỗi 1 phút.
CREATE TABLE email_outbox (
    id                UUID PRIMARY KEY, -- sinh phía app, dùng làm AAD
    notification_id   UUID REFERENCES notifications(id) ON DELETE SET NULL,
    recipient_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    template_code     VARCHAR(40) NOT NULL, -- INVITATION | PASSWORD_RESET | SOS_ALERT | ...
    priority          SMALLINT NOT NULL DEFAULT 0, -- D44: SOS = 10, gửi trước mọi email khác; thử lại tối đa 5 phút/lần
    payload_encrypted TEXT,
    status            VARCHAR(10) NOT NULL DEFAULT 'PENDING'
                      CHECK (status IN ('PENDING', 'SENT', 'CANCELLED', 'FAILED')),
    attempts          SMALLINT NOT NULL DEFAULT 0,
    next_attempt_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at        TIMESTAMPTZ, -- không gửi mã mời hay token đã hết hạn
    sent_at           TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_outbox_payload_cleared CHECK (status = 'PENDING' OR payload_encrypted IS NULL)
);
CREATE INDEX idx_outbox_pending ON email_outbox (priority DESC, next_attempt_at) WHERE status = 'PENDING';
CREATE INDEX idx_outbox_recipient ON email_outbox (recipient_user_id) WHERE status = 'PENDING';

CREATE TABLE audit_logs (
    id           UUID NOT NULL DEFAULT gen_random_uuid(),
    category     VARCHAR(15) NOT NULL CHECK (category IN ('SECURITY', 'ADMINISTRATION', 'CLINICAL')),
    case_id      UUID,
    actor_id     UUID,
    action_code  VARCHAR(80) NOT NULL,
    metadata     JSONB NOT NULL DEFAULT '{}'::jsonb, -- Tuyệt đối không chứa nội dung chat/ghi chú
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, created_at),
    -- Bản ghi gắn với hồ sơ luôn thuộc nhóm CLINICAL, để API Quản trị không lọt ra ai có hồ sơ
    CONSTRAINT chk_case_is_clinical CHECK (case_id IS NULL OR category = 'CLINICAL')
) PARTITION BY RANGE (created_at);
CREATE INDEX idx_audit_category_time ON audit_logs (category, created_at DESC);

-- Bất biến Append-Only cho Audit Log (NFR-SEC-07)
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'audit_logs is append-only; UPDATE and DELETE are forbidden';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

CREATE TRIGGER trg_audit_logs_no_truncate
    BEFORE TRUNCATE ON audit_logs
    FOR EACH STATEMENT EXECUTE FUNCTION prevent_audit_log_mutation();

-- Retention >= 24 tháng (NFR-SEC-07): trigger trên chặn cả DELETE, nên dọn dữ liệu quá hạn bằng cách
-- xóa cả phân vùng tháng. Hai hàm SECURITY DEFINER do `ww_migrator` sở hữu:
--   audit_create_partition(month date)  -- tạo trước phân vùng của các tháng tới
--   audit_drop_expired_partitions()     -- xóa mọi phân vùng quá 24 tháng, trả số phân vùng đã xóa;
--                                       -- mốc 24 tháng nằm trong hàm nên role gọi không đổi được
-- Chỉ role `ww_retention` được EXECUTE. Role ứng dụng `ww_app` chỉ có INSERT và SELECT trên audit_logs.

CREATE TABLE erasure_requests (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_psy_id      UUID REFERENCES users(id) ON DELETE SET NULL,
    status               VARCHAR(25) NOT NULL DEFAULT 'RECEIVED'
                         CHECK (status IN ('RECEIVED', 'IN_PROGRESS', 'COMPLETED', 'PARTIALLY_RETAINED')),
    legal_retention_note TEXT,
    requested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    due_at               TIMESTAMPTZ NOT NULL, -- requested_at + system_configs.erasure_due_hours (mặc định 72)
    completed_at         TIMESTAMPTZ,
    due_notified_on      DATE -- đã nhắc "đến hạn" trong email gom, không nhắc lại
);
-- Quản trị tạo được yêu cầu cho mọi người đã DEACTIVATED, kể cả người không có hồ sơ, nên việc tạo
-- không cho biết ai có hồ sơ tâm lý. Kết quả do hệ thống quyết: có sos_escalations thì PARTIALLY_RETAINED
-- (giữ metadata erasure_legal_retention_months tháng), không có thì COMPLETED.

-- Ô Dashboard đã từng bị ẩn thì ẩn mãi (mục 4.1). scope_key: 'COMPANY' | 'GROUP:<id>' | 'DEPARTMENT:<id>';
-- period_key: 'MONTH:2026-03' | 'QUARTER:2026-Q1' | 'WEEK:2026-03-02' | 'CUSTOM:<từ>:<đến>'.
CREATE TABLE dashboard_suppressions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scope_key   VARCHAR(60) NOT NULL,
    period_key  VARCHAR(40) NOT NULL,
    dimension   VARCHAR(30) NOT NULL,
    code        VARCHAR(40) NOT NULL,
    reason      VARCHAR(30) NOT NULL CHECK (reason IN ('BELOW_K_THRESHOLD', 'COMPLEMENTARY_SUPPRESSION')),
    decided_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (scope_key, period_key, dimension, code)
);

CREATE TABLE anonymized_stat_events (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id       UUID REFERENCES departments(id) ON DELETE SET NULL,
    group_id            UUID REFERENCES department_groups(id) ON DELETE SET NULL,
    employee_anon_hash  CHAR(64), -- NULL với SOS_KEYWORD_DISMISSED (D43)
    case_anon_hash      CHAR(64),
    event_type          VARCHAR(40) NOT NULL CHECK (event_type IN (
                            'AI_SESSION', 'CHAT_SUBMITTED', 'SOS_CONFIRMED',
                            'SOS_FALSE_POSITIVE', 'SOS_KEYWORD_DISMISSED',
                            'ASSESSMENT_SUBMITTED', 'EVALUATION_SAVED',
                            'PLAN_ACTIVE', 'RELAX_DONE', 'GAME_PLAYED'
                        )),
    metadata_codes      JSONB NOT NULL DEFAULT '{}'::jsonb,
    event_date          DATE NOT NULL, -- chỉ giữ ngày: so giờ phút với thời điểm phiên chat sẽ tìm ra người
    seq                 BIGINT GENERATED ALWAYS AS IDENTITY, -- thứ tự ghi; thay cho created_at
    CONSTRAINT chk_dismissed_no_hash CHECK (
        event_type <> 'SOS_KEYWORD_DISMISSED'
        OR (employee_anon_hash IS NULL AND department_id IS NULL AND group_id IS NULL AND case_anon_hash IS NULL)
    ),
    CONSTRAINT chk_other_has_hash CHECK (event_type = 'SOS_KEYWORD_DISMISSED' OR employee_anon_hash IS NOT NULL)
);

CREATE INDEX idx_stat_events_filter ON anonymized_stat_events (event_date, group_id, department_id, event_type);
CREATE INDEX idx_stat_events_case ON anonymized_stat_events (case_anon_hash, seq DESC)
    WHERE event_type = 'EVALUATION_SAVED';
-- Thu hồi phiên xóa sự kiện CHAT_SUBMITTED gần nhất của cùng nhân viên (seq lớn nhất)
CREATE INDEX idx_stat_events_submitted ON anonymized_stat_events (employee_anon_hash, seq DESC)
    WHERE event_type = 'CHAT_SUBMITTED';

-- Phân hệ Thư giãn & Trò chơi
CREATE TABLE relax_certificates (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_type   VARCHAR(20) NOT NULL CHECK (activity_type IN ('WATER', 'BREATH', 'MOVE', 'SENSES', 'WRITING')),
    completed_date  DATE NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, activity_type, completed_date)
);

CREATE TABLE ai_generation_quotas (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    quota_date  DATE NOT NULL,
    used_count  INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
    UNIQUE (user_id, quota_date)
);

CREATE TABLE secret_garden_flowers (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    flower_type  VARCHAR(20) NOT NULL CHECK (flower_type IN ('DAISY', 'TULIP', 'SUNFLOWER', 'LAVENDER', 'CHERRY',
                                                         'KELP', 'SEA_FAN', 'MUSHROOM', 'SEA_LILY', 'PEARL')),
    content      VARCHAR(280) NOT NULL,
    -- Vị trí trên rạn (D51): x theo cả dải 4 khu, y theo lớp đáy cát.
    pos_x        REAL NOT NULL,
    pos_y        REAL NOT NULL,
    -- Người hái (D51): mỗi bông một người đọc; không API nào trả cột này.
    picked_by    UUID REFERENCES users(id) ON DELETE SET NULL,
    picked_at    TIMESTAMPTZ,
    heart_count  INTEGER NOT NULL DEFAULT 0,
    report_count INTEGER NOT NULL DEFAULT 0,
    status       VARCHAR(25) NOT NULL DEFAULT 'VISIBLE'
                 CHECK (status IN ('VISIBLE', 'AUTO_HIDDEN', 'DELETED_BY_AUTHOR')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_flower_position CHECK (pos_x BETWEEN 0 AND 1 AND pos_y BETWEEN 0 AND 1),
    CONSTRAINT chk_flower_picked CHECK (picked_by IS NULL OR picked_at IS NOT NULL)
);

CREATE INDEX idx_flowers_visible ON secret_garden_flowers (status, created_at);
-- Đếm lượt hái trong ngày và Giỏ hoa đã hái.
CREATE INDEX idx_flowers_picked_by ON secret_garden_flowers (picked_by, picked_at);
-- Bông còn trên rạn.
CREATE INDEX idx_flowers_on_reef ON secret_garden_flowers (created_at)
    WHERE status = 'VISIBLE' AND picked_at IS NULL;

CREATE TABLE secret_garden_replies (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    flower_id    UUID NOT NULL REFERENCES secret_garden_flowers(id) ON DELETE CASCADE,
    author_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content      VARCHAR(280) NOT NULL,
    report_count INTEGER NOT NULL DEFAULT 0,
    status       VARCHAR(25) NOT NULL DEFAULT 'VISIBLE'
                 CHECK (status IN ('VISIBLE', 'AUTO_HIDDEN')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (flower_id, author_id) -- D21: Tối đa 1 lời đáp/người/hoa
);

CREATE TABLE secret_garden_hearts (
    flower_id   UUID NOT NULL REFERENCES secret_garden_flowers(id) ON DELETE CASCADE,
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (flower_id, user_id)
);

CREATE TABLE secret_garden_reports (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_type       VARCHAR(10) NOT NULL CHECK (target_type IN ('FLOWER', 'REPLY')),
    target_id         UUID NOT NULL,
    target_author_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- Chỉ dùng nội bộ check D24, cấm trả API
    reporter_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason            VARCHAR(60) NOT NULL CHECK (reason IN ('NEGATIVE', 'HARASSMENT', 'SPAM', 'INAPPROPRIATE')),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (target_type, target_id, reporter_id)
);

CREATE TABLE report_restrictions (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_until  TIMESTAMPTZ NOT NULL,
    reason_code    VARCHAR(50) NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Cấu hình động (Quản trị cấu hình tại FR-ADM-05)
CREATE TABLE banned_keywords (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_number        SMALLINT NOT NULL CHECK (group_number BETWEEN 1 AND 5),
    term                VARCHAR(150) NOT NULL, -- chữ thường, NFC, GIỮ NGUYÊN DẤU
    match_undiacritized BOOLEAN NOT NULL DEFAULT FALSE, -- khớp cả khi người dùng gõ không dấu (§4.3)
    channels            TEXT[] NOT NULL CHECK (
                            cardinality(channels) >= 1
                            AND channels <@ ARRAY['AI_CHAT', 'ASSESSMENT', 'SECRET_GARDEN']),
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (group_number, term),
    -- D31: Nhóm 2-5 chỉ áp dụng cho Khu vườn bí mật
    CONSTRAINT chk_group_channel CHECK (group_number = 1 OR channels = ARRAY['SECRET_GARDEN'])
);

CREATE TABLE fortune_quotes (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_number  SMALLINT NOT NULL CHECK (group_number BETWEEN 1 AND 4),
    content       TEXT NOT NULL,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Đếm lượt chơi: mỗi người, mỗi trò, mỗi ngày một sự kiện
CREATE INDEX idx_stat_events_game ON anonymized_stat_events (employee_anon_hash, event_date)
    WHERE event_type = 'GAME_PLAYED';

CREATE TABLE quick_prompts (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    topic_code   VARCHAR(40) NOT NULL,
    prompt_text  VARCHAR(300) NOT NULL,
    sort_order   INTEGER NOT NULL DEFAULT 0,
    is_active    BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE sos_hotlines (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    label       VARCHAR(120) NOT NULL,
    phone       VARCHAR(40) NOT NULL,
    hours_note  VARCHAR(200),
    info_url    VARCHAR(255),
    sort_order  INTEGER NOT NULL DEFAULT 0,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE system_configs (
    config_key    VARCHAR(80) PRIMARY KEY,
    config_value  JSONB NOT NULL,
    updated_by    UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 4. Thiết kế Thuật toán Trọng yếu

### 4.1. Thuật toán Tổng hợp Dashboard, *k-Anonymity* Từng ô & Ẩn bù (`D6`, `D20`)
1. **Lọc đầu vào an toàn:**
   - Khi `scopeType in ('DEPARTMENT', 'GROUP')`: kiểm tra bắt buộc `periodType in ('MONTH', 'QUARTER')` (nếu là `WEEK` hoặc `CUSTOM` $\to$ trả `422 ERR-MGR-001`).
   - Kiểm tra phạm vi yêu cầu phải nằm trong `manager_scopes` của `current_user.id`; `scopeType = 'COMPANY'` chỉ hợp lệ khi có dòng `scope_type = 'COMPANY'` (`D34`).
   - **Chống tấn công vi sai (differencing) giữa các kỳ chồng lấn:** ở cấp `DEPARTMENT`/`GROUP` chỉ chấp nhận kỳ **trùng đúng ranh giới lịch** (`MONTH` = tháng dương lịch; `QUARTER` = quý dương lịch), không cho `from/to` tùy ý. Nhờ đó mọi truy vấn là các ô *rời nhau* hoặc *lồng nhau theo cấu trúc cố định* (quý ⊃ 3 tháng); ô bị ẩn ở kỳ lớn thì cũng bị ẩn ở mọi kỳ con tương ứng và ngược lại (quyết định ẩn được lưu theo khóa `(scope, kỳ, nhóm vấn đề, mức độ)` và áp dụng nhất quán). Ghi `audit_logs` mọi truy vấn Dashboard để phát hiện mẫu quét liên tục.
2. **Truy vấn Lấy Phiếu Đánh giá Mới nhất trong kỳ của mỗi Hồ sơ (`D20`):**
   ```sql
   WITH latest_eval_per_case AS (
       SELECT DISTINCT ON (case_anon_hash)
              case_anon_hash,
              employee_anon_hash,
              department_id,
              group_id,
              metadata_codes->>'severity_level' AS severity_level,
              metadata_codes->>'progress_status' AS progress_status,
              metadata_codes->'issue_category_codes' AS issue_codes
       FROM anonymized_stat_events
       WHERE event_type = 'EVALUATION_SAVED'
         AND event_date BETWEEN :from_date AND :to_date
         AND (:group_id IS NULL OR group_id = :group_id)
         AND (:department_id IS NULL OR department_id = :department_id)
       ORDER BY case_anon_hash, seq DESC
   )
   SELECT severity_level, COUNT(DISTINCT employee_anon_hash) AS unique_emp_count
   FROM latest_eval_per_case
   GROUP BY severity_level;
   ```
3. **Thuật toán Ẩn sơ cấp & Ẩn bù (`Complementary Suppression`):**
   - Duyệt từng ô `cell` trong một dãy phân bổ có tổng cố định:
     - Nếu `0 < cell.unique_emp_count < k` (với `k >= 5`): đánh dấu `cell.suppressed = True`, `cell.display_value = "<5"`, `cell.reason = "BELOW_K_THRESHOLD"`. (Ô có giá trị `0` được hiển thị `0`.)
     - **Lưu ý:** một nhân viên có thể có nhiều hồ sơ (1-N, `D18`) với mức độ khác nhau trong cùng kỳ ⇒ tổng các ô theo mức độ có thể lớn hơn số nhân viên duy nhất; Dashboard phải tính "Tổng nhân viên duy nhất" riêng bằng `COUNT(DISTINCT employee_anon_hash)` trên toàn tập, không cộng các ô.
   - Đếm số ô bị ẩn sơ cấp (`suppressed_count`):
     - **Nếu `suppressed_count == 1`**: Kẻ tấn công có thể lấy `Tổng - Tổng_các_ô_hiện` để suy ngược chính xác số lượng của ô bị ẩn! Do đó, hệ thống chọn thêm **01 ô khác có giá trị nhỏ nhất (khác 0)** trong cùng dãy và đánh dấu ẩn bù: `suppressed = True`, `display_value = "Ẩn bảo mật"` (**không** dùng `"<5"` vì giá trị thật của ô ẩn bù có thể $\ge 5$), `reason = "COMPLEMENTARY_SUPPRESSION"`.
4. **Ẩn bù giữa các phạm vi:** các phạm vi nối với nhau bằng phép cộng (Công ty = các Khối + phòng ban không thuộc Khối; Khối = các phòng ban của nó), nên phải xét **mọi phạm vi cùng lúc**, không chỉ phạm vi đang xem. Cây phạm vi dựng từ phòng ban và Khối ghi trên sự kiện. Với từng ô của từng phép cộng:
   - Tổng đang hiện thì số phạm vi con bị ẩn phải là 0 hoặc từ 2 trở lên; nếu là 1 thì ẩn thêm phạm vi con nhỏ nhất khác 0, không còn thì ẩn tổng.
   - Tổng đang ẩn thì phải có ít nhất một phạm vi con bị ẩn, để không cộng lại mà ra.
   - Sự kiện không thuộc phòng ban nào không hiển thị ở đâu: che được cho một phạm vi con đã ẩn, và khi ít hơn `k` người thì chính nó cũng phải được che.
5. **Tổng của nhiều ô bị ẩn:** nhãn tự nói khoảng giá trị (`"<5"` là 1 đến 4; `"Ẩn bảo mật"` là từ 5 trở lên, hoặc 0 khi ô ẩn ở một tháng được ẩn theo ở tháng khác cùng quý). Khi biết tổng các ô bị ẩn mà tổng ấy chỉ khớp một cách chia, ví dụ hai ô `"<5"` có tổng 2 hoặc 8, hay một ô `"<5"` và một ô `"Ẩn bảo mật"` có tổng 6, thì ẩn thêm ô khác 0 nhỏ nhất đang hiện; không còn ô nào thì ẩn tổng. Biết được tổng ở hai chỗ:
   - Phép cộng giữa các phạm vi, khi phần không thuộc phạm vi con nào bằng 0.
   - Dãy mức độ và dãy tiến triển của cùng phạm vi và kỳ: mỗi phiếu có đúng một mức và một trạng thái, nên hai dãy cùng tổng.
   Với số lượt (không phải số người), `"<5"` chỉ chặn dưới vì nhãn nói về số người.
6. **Kỳ chồng lấn (`D49`):** phạm vi Công ty với kỳ Tuần hoặc Tùy chọn chỉ trả số sử dụng; số về hỗ trợ tâm lý và ba dãy phân bổ là `null` hoặc rỗng (`sensitiveRestricted`).
7. **Lặp và lưu:** các chiều ẩn (trong dãy, giữa hai dãy, giữa các kỳ lồng nhau, giữa các phạm vi) lặp tới khi không thêm ô nào. Quyết định được lưu cho mọi phạm vi trong `dashboard_suppressions`.
   - *Giới hạn còn lại:* chỉ kiểm từng phép cộng một, không giải cả hệ phương trình. Một nhân viên chuyển phòng ban giữa kỳ được tính ở cả hai phòng, nên tổng của phạm vi lớn có thể nhỏ hơn tổng các phạm vi con; phép kiểm coi đó là phép cộng đúng.

### 4.2. Thuật toán Tính Giờ làm việc `working_hours` cho Leo thang SOS (`D3`, `D23`)
- Tham số cấu hình mặc định trong `system_configs`:
  - `working_hours`: Thứ 2 – Thứ 6, `08:00–12:00` (240 phút) và `13:30–17:30` (240 phút) múi giờ `Asia/Ho_Chi_Minh`.
  - `holidays`: mảng các ngày lễ `["2026-09-02", ...]`. **Seed mặc định chỉ nạp các ngày lễ cố định theo dương lịch** (01/01, 30/4, 01/5, 02/9 của 2026–2027); **Tết Nguyên đán, Giỗ Tổ Hùng Vương (âm lịch) và các ngày nghỉ bù thay đổi theo thông báo hằng năm của Chính phủ nên Quản trị phải nhập thủ công** từ văn bản chính thức. Nếu `holidays` thiếu ngày lễ của năm hiện tại/kế tiếp (không có mục nào thuộc năm đó), màn hình `SCR-ADM-05` hiện cảnh báo bắt buộc.
  - `sos_escalation_step_minutes`: `30` phút.
- Mỗi **1 phút**, Celery Beat chạy tác vụ `tick_sos_escalations` (`D44`). **Không cộng dồn phút** (sẽ lệch khi Beat/worker dừng và cần nhiều cột phụ): mỗi ca lưu `level_started_at` (mốc bắt đầu của cấp hiện tại), và mỗi lần quét tính `elapsed = số phút làm việc nằm giữa level_started_at và now` (cắt theo từng ca `08:00–12:00`/`13:30–17:30`, bỏ cuối tuần & `holidays`, múi giờ `Asia/Ho_Chi_Minh`). Dù tác vụ bị trễ hoặc chạy bù, kết quả vẫn đúng. Mỗi ca được xử lý trong một transaction (`SELECT ... FOR UPDATE SKIP LOCKED`).
  - Chỉ áp dụng cho các ca ở trạng thái `SENT_PRIMARY` hoặc `PRIMARY_ESCALATED` (trạng thái khác bỏ qua). Vì vậy bấm **"Tiếp nhận"** (`ACCEPTED`, `D32`) là đồng hồ dừng. Chỉ mở xem thì không đổi gì.
  - **`level_started_at`:** đặt bằng thời điểm ca được gửi cho TLV chính (`SENT_PRIMARY`); đặt lại bằng `now` khi leo thang sang cấp kế tiếp, và khi chuyển giao (`D45`). Ca gửi lúc 22:10 có `level_started_at = 22:10` nhưng `elapsed` chỉ bắt đầu tăng từ 08:00 hôm sau vì 22:10–08:00 không có phút làm việc.
  - **Cấp 1 → cấp 2:** khi `state == 'SENT_PRIMARY'` và (`elapsed >= X` HOẶC `primary_psychologist.is_absent`): chuyển `PRIMARY_ESCALATED`, ghi `escalated_at = now`, `level_started_at = now`; ghi `notifications` + `email_outbox` (ưu tiên SOS) cho `backup_psychologist_id` **trong cùng transaction**. Mỗi cấp nhận tối đa 1 email trên mỗi ca; vì mỗi cấp chuyển trạng thái đúng một lần nên không cần cột cờ riêng.
  - **Cấp 2 → Quản trị:** khi `state == 'PRIMARY_ESCALATED'` và (`elapsed >= X` tính từ `level_started_at` mới HOẶC `backup_psychologist.is_absent`): chuyển `ADMIN_NOTIFIED`, phát thông báo `ADMIN_NO_CONTENT` cho mọi `ADMIN` đang `ACTIVE` (không gắn `employee_id`, `session_id` hay nội dung).
  - **Cả hai vắng (`D44`):** nếu `primary.is_absent` và `backup.is_absent` thì chuyển thẳng tới `ADMIN_NOTIFIED` ngay, **kể cả ngoài giờ làm việc**.
  - **Người ở cấp vắng bị bỏ qua:** nếu TLV chính vắng thì ca vào cấp dự phòng ngay khi gửi; nếu TLV dự phòng vắng thì cấp 2 kết thúc ngay và báo Quản trị.
  - **Ca chờ xác nhận AI (`PENDING_AI_CONFIRM`):** cùng tác vụ quét nhặt các ca quá **30 giây** mà chưa có kết quả (API chết giữa chừng) và áp dụng `sos_ai_confirm_timeout_action` (`TIMEOUT_FALLBACK`), gửi cho TLV chính.
  - **Chuyển giao (`D45`):** khi Quản trị chuyển giao TLV chính/dự phòng của nhân viên, mọi ca chưa kết luận của nhân viên đó được định tuyến lại sang người mới: `level_started_at = now`, gửi cảnh báo mới cho người đang ở cấp hiện tại, người cũ mất quyền xem. Không khóa được tài khoản TLV còn ca chưa kết luận (`ERR-AUTH-006`).

### 4.3. Thuật toán Kiểm duyệt Từ cấm 5 Nhóm (`FR-AI-06`)
- Đọc `banned_keywords` đang `is_active = True` **thẳng từ CSDL mỗi tin nhắn**, không cache Redis: chỉ vài chục dòng nên rất nhanh, và Quản trị sửa là có hiệu lực ngay (không cần làm mới cache, không có cửa sổ thiếu từ cấm).
- Mỗi kênh chỉ dùng các từ có kênh đó trong `channels` (`D31`): `AI_CHAT` và `ASSESSMENT` chỉ có Nhóm 1; `SECRET_GARDEN` có cả 5 nhóm. Lọc `AI_CHAT` chạy **trước** giới hạn 50 lượt (`D42`). Tắt hoặc sửa từ Nhóm 1 qua API cần `confirmed: true` (`ERR-ADM-011`).
- **Không được bỏ dấu toàn bộ câu rồi mới so.** Thuật toán v1.4 làm vậy nên biến `các` thành `cặc`, `đi` thành `đĩ`, `từ từ` thành `tự tử`; thử 10 câu bình thường thì 9 câu bị chặn.
- Hàm `scan_text(raw_text, channel)`:
  1. **Tách từ:** hạ chữ thường, chuẩn hóa `NFC`, lấy các chuỗi chữ/số bằng `re.findall(r"[^\W_]+", s)`.
  2. **Dạng chuẩn có dấu của một từ:** tách `NFD`, đưa dấu thanh (huyền, sắc, ngã, hỏi, nặng) về cuối từ, giữ dấu mũ/móc/trăng. Nhờ vậy `thủy` và `thuỷ` bằng nhau.
  3. **Dạng bỏ dấu:** bỏ mọi ký tự `unicodedata.category(c) == "Mn"`, thay `đ` thành `d`.
  4. **So từng cụm liên tiếp.** Một từ trong câu khớp một từ của từ cấm khi:
     - dạng chuẩn có dấu bằng nhau; **hoặc**
     - từ trong câu không có dấu, bằng dạng bỏ dấu của từ cấm, **và** `match_undiacritized = true`; với Nhóm 2–5 còn cần cả câu không có dấu nào.
  5. **Lách luật:** ghép các chuỗi từ 3 chữ cái rời liên tiếp trở lên rồi so với dạng bỏ dấu viết liền (`t u t u`, `c ặ c`). Riêng Nhóm 1 so cả từ viết liền có từ 4 ký tự trở lên (`tusat`).
  6. Kiểm tra **Nhóm 1 trước**, rồi mới tới Nhóm 2–5. Kênh `SECRET_GARDEN` chạy thêm Regex URL, Email, chuỗi $\ge 8$ chữ số và số điện thoại có dấu chấm bắt đầu bằng `0` hoặc `+84`.
  7. **Nhóm 2–5 ở `SECRET_GARDEN`** đi qua `_garden_group` thay cho bước 4: làm sạch ký tự (`NFKC`, bỏ loại `Cf`, chữ Kirin giống Latin), bỏ qua cụm trong `_SAFE_PHRASES`, rồi so mỗi từ ở thêm dạng rút chữ lặp, dạng đổi số về chữ, dạng che bằng `*`, `#`, `_` và dạng viết liền từ 5 ký tự. Cụm trong `_AMBIGUOUS` chỉ tính khi câu có chữ có dấu hoặc cả lời nhắn chỉ có cụm đó. Nhóm 1 và hai kênh còn lại không đi qua bước này.
- **Giá trị mặc định của `match_undiacritized`:** Nhóm 1 là `true`. Nhóm 2–5 là `true` với cụm từ hai âm tiết trở lên, trừ các cụm dễ nhầm khi bỏ dấu: `con chó`, `đồ chó`, `tâm thần`, `đánh đập`, `bắn cá`, `cá độ`, `lô đề`, `vô dụng`, `biến đi`, `cút đi`, `chết đi`, `đa cấp`, `con ngu`, `mày ngu`, `mẹ mày`, `thằng điên`, `con điên`, `đồ khùng`, `thằng khùng`, `gái gọi`. Từ một âm tiết là `false`.
- **Đã thử trước khi viết vào đây:** 59 trường hợp (câu bình thường, câu nạn nhân kể chuyện, câu nguy cơ có dấu và không dấu, câu thô tục) đều ra đúng kết quả. Bộ thử này do đội tự soạn và còn nhỏ; M2 mở rộng nó thành bộ kiểm thử chính thức trong `backend/tests` (mục tiêu dưới 200 ms mỗi lần quét); Tâm lý viên góp thêm câu trước go-live (`RK-07`).

---

## 5. Kiến trúc Trợ lý AI & Lớp Trừu tượng Google Vertex AI / Gemini (`D26`, `D30`)

### 5.1. Thiết kế Lớp Trừu tượng (`Adapter Pattern`)
Để tách biệt nghiệp vụ khỏi nhà cung cấp AI và sẵn sàng chuyển sang OpenAI hoặc Self-hosted (vLLM/Ollama/ComfyUI) trong tương lai:
```python
class LLMProvider(Protocol):
    def stream_reply(
        self, messages: list[AnonymizedMessage]
    ) -> AsyncIterator[str]: ...

    async def classify_risk(
        self, messages: list[AnonymizedMessage]
    ) -> RiskClassification: ...  # HIGH_RISK | LOW_RISK | UNCERTAIN; lỗi hoặc bị chặn -> ngoại lệ, gọi bên áp TIMEOUT_FALLBACK

    async def summarize(
        self, messages: list[AnonymizedMessage]
    ) -> SignalSummary: ...

class ImageGenerationProvider(Protocol):
    # Trả byte ảnh; AiUnavailable khi lỗi kỹ thuật/quá hạn, AiBlocked khi bị từ chối hoặc không có ảnh.
    async def generate_childhood(self, image: bytes, mime: str) -> bytes: ...
```
- **Cài đặt mặc định (`GeminiLLMProvider` & `GeminiImageProvider`):**
  - Sử dụng SDK chính thức `google-genai`. **Production bắt buộc chạy `genai.Client(vertexai=True, project=..., location=...)` (Vertex AI)**; Gemini Developer API (API key) chỉ dùng cho `dev`/`staging` với dữ liệu giả.
  - **Vì sao không dùng Gemini Developer API gói trả phí cho Production (`D30`):** gói trả phí chỉ cam kết *không dùng dữ liệu để cải thiện sản phẩm*, nhưng Google vẫn lưu log prompt/response một thời gian để phát hiện vi phạm chính sách ⇒ **không phải Zero Data Retention**. ZDR đạt được trên Vertex AI khi đồng thời: (a) không bật ghi log request-response và tắt cache lưu đĩa của project, (b) không dùng tính năng buộc lưu dữ liệu (ví dụ *Grounding with Google Search*; cache chỉ dùng loại giữ trong RAM theo tài liệu Google), (c) có **miễn trừ abuse-monitoring logging** được Google phê duyệt (không cần nếu tài khoản thuộc invoiced billing), (d) chọn region theo kết quả đánh giá chuyển dữ liệu. *Đính chính ở `v1.6` (`D46`):* tài liệu Google chỉ nêu tham số `store` cho Interactions API chứ không cho `generateContent`, nên điều kiện (a) thực tế là: tắt cache lưu đĩa của project (`cacheConfig` với `disableCache: true`) và không bật ghi log request-response; và gói trả theo lượng dùng chỉ có `global`, `us`, `eu` (Singapore cần mua công suất cố định, không có hai model đang dùng), nên `asia-southeast1` không còn là ưu tiên. `global` không bảo đảm nơi xử lý dữ liệu.
  - **Cổng kiểm tra an toàn khởi động (`Startup Guard`):** Nếu `APP_ENV == "production"`, Backend từ chối gọi API bên ngoài trừ khi **đồng thời**: `AI_BACKEND == "vertex"`, có `GOOGLE_CLOUD_PROJECT` + `GOOGLE_CLOUD_LOCATION` hợp lệ, **không** có `GEMINI_API_KEY` trong môi trường, `GOOGLE_CLOUD_LOCATION != "global"`, `STAT_HMAC_SECRET` không phải giá trị mẫu, và cờ `AI_ZERO_RETENTION_VERIFIED == "true"` (do Quản trị/Pháp chế xác nhận sau khi nhận văn bản miễn trừ); vi phạm → từ chối khởi động (`NFR-SEC-08`, `D46`). Máy demo chạy `APP_ENV == "staging"`: kiểm tra giống hệt production, trừ cờ `AI_ZERO_RETENTION_VERIFIED`. Khi khởi động, staging ghi cảnh báo, giao diện hiện dải băng "chỉ dùng thông tin giả", và tuyệt đối không nhập dữ liệu thật. **Ngoại lệ tạm thời trong giai đoạn thử:** khi `ALLOW_GEMINI_API_KEY=true` và `AI_BACKEND=gemini_api`, staging và production chỉ đòi `GEMINI_API_KEY`, không đòi project, location và cờ zero-retention; các kiểm tra khác giữ nguyên. Chỉ dùng dữ liệu giả, và phải bỏ cờ trước go-live.
  - **Cấu hình AI là biến môi trường, không hard-code và không ở `system_configs` (`D46`):** `AI_BACKEND` (`vertex`/`gemini_api`/`fake`), `GEMINI_API_KEY` (chỉ dev), `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `AI_ZERO_RETENTION_VERIFIED`, `LLM_CHAT_MODEL`, `LLM_SOS_MODEL`, `LLM_SUMMARY_MODEL`, `LLM_IMAGE_MODEL` (để trống thì tắt tạo ảnh, `aiEnabled=false`), `DLM_URL_SECRET`, `DLM_REDIS_BUDGET_MB`, `STAT_HMAC_SECRET`. Mặc định: chat và phân loại SOS `gemini-3.8-flash` (mức suy luận `low`), tóm tắt `gemini-3.5-flash-lite`. Đổi/nâng model phải chạy lại bộ đánh giá `backend/evals/` (chạy tay với model thật và dữ liệu giả, không nằm trong CI) vì model bị ngừng hoặc đổi hành vi theo thời gian. `FakeProvider` dùng cho test, CI và máy chưa có khóa.
  - `messages` truyền sang Gemini **chỉ gồm `role` (`user`/`model`) và `content`**, tuyệt đối không gửi `user_id`, `full_name`, `email` hay `department`.
  - **Chưa kiểm chứng (M4):** model ảnh có chịu tạo ảnh "thời thơ ấu" từ ảnh người thật hay không. Adapter `GeminiImageProvider` đã có; chủ dự án thử bằng `python -m app.cli check-ai --image <ảnh khuôn mặt tổng hợp>` trước khi mở cho người test. Model trả chữ thay cho ảnh hoặc bị chặn thì trả `ERR-GAME-008`. Giai đoạn thử dùng khóa API AI Studio (`ALLOW_GEMINI_API_KEY`) như chat, chỉ với ảnh tổng hợp.

### 5.2. Pipeline cho Tin nhắn Chat AI có Sơ lọc SOS (`D39`, `D42`)
1. Người dùng gửi `POST /api/v1/chat/sessions/:id/messages` kèm `Idempotency-Key` (dùng làm `client_key`).
2. **Giao dịch ngắn, không giữ kết nối DB trong lúc chờ AI:** khóa hàng phiên → `scan_text(content, channel="AI_CHAT")` ($<200$ms) → kiểm tra trạng thái (`SUBMITTED` → `ERR-CHAT-005`; `reply_expires_at` còn hạn hoặc đang `SOS_PENDING_CONFIRM` → `ERR-CHAT-006`) → nếu không dính Nhóm 1 thì kiểm tra giới hạn tần suất (20 tin/phút, 300 tin/ngày mỗi nhân viên, dùng chung với câu mở tự đánh giá; vượt thì `429`) → kiểm tra `message_count < 50` **sau** bước lọc (`D42`: dính Nhóm 1 thì bỏ qua cả hai giới hạn) → lưu tin nhắn đã mã hóa (gặp lại cùng `client_key` thì không lưu lại, dùng tin cũ) → đặt `reply_expires_at`.
3. **Việc gọi AI chạy trong tác vụ nền tách khỏi kết nối** (đóng tab thì câu trả lời vẫn được lưu và SOS vẫn chạy), kết quả đẩy về luồng SSE nếu còn kết nối:
   - **Không khớp Nhóm 1:** `llm_provider.stream_reply(...)` stream từng chunk qua `event: message_delta`; xong thì lưu phản hồi (mã hóa AES-256-GCM), tăng `message_count`, xóa `reply_expires_at`, gửi `message_done`. AI lỗi/bị chặn: gửi `event: reply_failed` (kèm đường dây nóng), xóa `reply_expires_at`; nhân viên gửi lại cùng `Idempotency-Key` để thử lại (đã có câu trả lời thì phát lại, chưa có thì sinh lại).
   - **Khớp Nhóm 1:** đặt `session.visibility = 'SOS_PENDING_CONFIRM'` (hoặc giữ `SOS_ESCALATED` nếu đã leo thang trước đó — ca mới chờ AI, `D41`), tạo `sos_escalations (state='PENDING_AI_CONFIRM')`, **đẩy ngay** `event: sos_triggered` kèm hotline 115 / Ngày Mai; gọi `llm_provider.classify_risk(history)` (timeout 10 giây, Structured JSON Output) rồi **chốt kết quả trong một transaction**:
     - `LOW_RISK` (`D43`): trả `session.visibility = 'PRIVATE'`, **xóa bản ghi `sos_escalations`**, đặt lại `triggered_sos` của tin nhắn, ghi `anonymized_stat_events ('SOS_KEYWORD_DISMISSED')` không có mã băm nhân viên/phòng ban, không Audit Log; gửi `sos_confirmation_result` (`PRIVATE`).
     - `HIGH_RISK`, hoặc `UNCERTAIN`/lỗi/quá hạn/bị chặn (`sos_ai_confirm_timeout_action == 'SEND_TO_PSYCHOLOGIST'`, `ai_risk_level = TIMEOUT_FALLBACK`): tìm/mở hồ sơ độc lập đang mở qua `cases/clinical.py`, chuyển `session.visibility = 'SOS_ESCALATED'`, `state = 'SENT_PRIMARY'`, đặt `level_started_at = now`, **trong cùng transaction** ghi `notifications` (`HIGH_SOS`), `email_outbox` (`SOS_ALERT`, `priority = 10`) và Audit Log, rồi gửi `sos_confirmation_result` (`SOS_ESCALATED`, `retractable: false`). Outbox: nếu task mất do Redis/worker restart, `dispatch_email_outbox` mỗi 1 phút gửi lại, email SOS đi trước mọi email khác.
   - **API chết trước khi chốt:** `tick_sos_escalations` (mỗi phút) nhặt ca `PENDING_AI_CONFIRM` quá 30 giây và áp dụng hành động quá hạn (xem 4.2).
4. **Phiên `SOS_ESCALATED` vẫn nhắn tiếp được:** tin mới hiện cho Tâm lý viên trong hồ sơ, không gửi thêm email. Nếu tin mới lại dính Nhóm 1 và ca trước **đã kết luận** thì tạo ca mới (`D41`); nếu ca trước chưa kết luận thì không tạo ca thứ hai.

### 5.3. Pipeline cho Câu mở Tự đánh giá (`D40`)
1. `PUT /api/v1/assessments/open-answers/{position}` khi nhân viên rời ô nhập: `scan_text(content, channel="ASSESSMENT")`.
2. Không khớp: **không lưu gì**, trả `{ sosTriggered: false }`.
3. Khớp: lưu `assessment_submissions (status='DRAFT', sos_answer_encrypted=...)` (tối đa một nháp cho mỗi nhân viên), tạo `sos_escalations (assessment_id=..., state='PENDING_AI_CONFIRM')`, trả khối SOS ngay và chạy `classify_risk` ở nền với cùng luật chốt kết quả như mục 5.2 (`LOW_RISK` xóa bản ghi ca và xóa nháp).
4. `POST /api/v1/assessments` (nộp bài): chỉ nhận `questionSet = 2`, trang mở từ bản cũ nhận `422` để câu trả lời không bị đọc nhầm câu hỏi (`D53`; migration `0008` chuyển nháp của bộ 1 sang `EXPIRED`); có nháp SOS trong 24 giờ thì hoàn tất chính nháp đó (`status='SUBMITTED'`, gắn `case_id`), không tạo ca trùng; câu đã kích hoạt SOS giữ ở `sos_answer_encrypted` dù nhân viên sửa lại. Nháp quá 24 giờ chuyển sang `status='EXPIRED'` (khi nhân viên gửi câu mở hoặc nộp bài, và trong tác vụ `purge_expired_data`): không được hoàn tất nữa, nhưng vẫn giữ nguyên để Tâm lý viên đọc từ ca SOS của nó; câu mở dính Nhóm 1 sau đó tạo nháp và ca mới.

---

## 6. Cấu trúc Thư mục Dự án Đề xuất (Monorepo Blueprint)

```text
psychological-support-system/
├── docs/                                # Toàn bộ đặc tả v1.6 (01..10 + openapi.yaml)
├── infra/
│   ├── nginx/nginx.conf.template        # Reverse proxy Same-Origin, nằm trong image web
│   ├── postgres/01-roles.sh             # Tạo ba role DB khi khởi tạo
│   ├── .env.example                     # Biến môi trường mẫu cho phát triển
│   └── docker-compose.yml               # Điều phối nginx (kèm bản build frontend), api, worker, beat, postgres, redis, [mailpit]
├── backend/                             # Python 3.12 + FastAPI, quản lý bằng uv
│   ├── alembic/                         # Database migrations
│   ├── app/
│   │   ├── main.py                      # Tạo ứng dụng FastAPI
│   │   ├── asgi.py                      # Điểm vào của uvicorn
│   │   ├── container.py                 # Dựng và nối các service; API, worker, CLI dùng chung
│   │   ├── models.py                    # Nạp mọi bảng cho Alembic
│   │   ├── cli.py                       # Lệnh vận hành: create-admin, seed
│   │   ├── core/                        # Config, DB, Redis, mã hóa, phiên, CSRF, lỗi, idempotency
│   │   ├── modules/                     # Mỗi nghiệp vụ một module, xem tài liệu 10 mục 1
│   │   │   ├── audit/
│   │   │   ├── configuration/
│   │   │   ├── notifications/
│   │   │   ├── ai/                      # LLMProvider: GeminiProvider, FakeProvider (M2)
│   │   │   ├── identity/
│   │   │   ├── organization/
│   │   │   ├── cases/                   # có thêm clinical.py: cửa riêng cho safety/chat/assessment (M2)
│   │   │   ├── analytics/               # Ghi sự kiện thống kê ẩn danh (M2)
│   │   │   ├── safety/                  # Ca SOS, đồng hồ leo thang, bộ lọc từ cấm (M2)
│   │   │   ├── chat/                    # Phiên chat AI, SSE (M2)
│   │   │   ├── assessment/              # Tự đánh giá, nháp SOS (M2)
│   │   │   └── workforce/
│   │   └── workers/                     # Celery app, Beat schedule, task vỏ mỏng
│   ├── evals/                           # Bộ đánh giá AI với model thật (chạy tay, không vào CI)
│   └── tests/                           # Unit, tích hợp, phân quyền, contract
└── frontend/                            # Vite + React + TypeScript + Tailwind CSS (D47)
    └── src/
        ├── routes/                      # React Router: public, employee, psychologist, manager, admin
        ├── components/                  # Calming UI, Chat SSE, Games Canvas, Charts k-Anonymity
        └── lib/                         # Typed API client sinh từ docs/openapi.yaml
```

---

## 7. Vận hành, Bảo mật Triển khai & Observability (`D29`)

| Hạng mục | Quyết định |
|---|---|
| **TLS** | Nginx là điểm kết thúc TLS 1.3; chứng chỉ do công ty cấp hoặc ACME (Let's Encrypt/`certbot`); bật HSTS. Cổng 80 chỉ redirect. |
| **Secret** | `APP_MASTER_KEYS`, `STAT_HMAC_SECRET`, `DLM_URL_SECRET`, thông tin xác thực Vertex (Workload Identity hoặc service-account key) nạp qua Docker secrets / secret manager của hạ tầng, **không** commit, không nằm trong image, không nằm cùng host/volume với bản sao lưu DB. |
| **Quyền DB** | 3 role: `ww_app` (CRUD; riêng `audit_logs` chỉ INSERT/SELECT), `ww_retention` (chỉ gọi hai hàm tạo/xóa phân vùng audit) và `ww_migrator` (sở hữu bảng, chỉ dùng khi chạy migration). |
| **Sao lưu (`NFR-OPS-02`)** | `pg_dump`/`pg_basebackup` hằng ngày, mã hóa (age/GPG) trước khi rời máy chủ; kiểm thử khôi phục hằng quý (RTO $\le$ 4h). Redis không cần sao lưu (session/ảnh tạm/broker đều có thể mất; email SOS khôi phục bằng Outbox từ PostgreSQL). |
| **Log & Giám sát (`NFR-OPS-03`)** | Log JSON có `request_id`; **bộ lọc redaction bắt buộc** loại body request/response của `/chat/*`, `/assessments`, `/psychologist/*/notes|advice`, ảnh. Sentry/OTel đặt `send_default_pii=False`, `before_send` xóa body. Healthcheck `/healthz` (liveness) và `/readyz` (Postgres + Redis). |
| **Cảnh báo** | Giám sát: hàng đợi Outbox tồn $>$ 2 phút, `beat` không tick $>$ 3 phút, tỷ lệ lỗi Vertex $>$ 5%, `used_memory` Redis $>$ 70% `maxmemory`. |
| **Email (SOS/Digest)** | SMTP relay có SPF/DKIM/DMARC cho tên miền gửi; nội dung chỉ chứa link đăng nhập (không chứa PII/nội dung chat). |
| **CI/CD** | Pipeline: lint + unit + Anti-IDOR + k-anonymity + Red-Team AI + contract test OpenAPI; quét ảnh container (Trivy) và phụ thuộc (pip-audit/npm audit); build ảnh pin digest. |
| **Máy demo (staging)** | Render ([render.yaml](../render.yaml), hướng dẫn [infra/render/README.md](../infra/render/README.md)), giữ đúng kiến trúc một origin: Nginx kèm giao diện là web service public; API là private service; worker chạy kèm beat; Postgres và Key Value chỉ nhận kết nối nội bộ. Proxy của Render kết thúc TLS, Nginx ở chế độ `render` lấy địa chỉ khách từ `True-Client-IP` và bật HSTS. Postgres không có superuser: `prepare-db` tạo ba role rồi migrate. `APP_ENV=staging`: thư thật qua Gmail, Vertex thật, chưa xác nhận zero-retention, nên chỉ dùng dữ liệu giả. |
