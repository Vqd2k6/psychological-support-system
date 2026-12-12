# 08. Thiết kế Kiến trúc Kỹ thuật & Cơ sở dữ liệu (System Architecture & Database Design)

> **Mã tài liệu:** `WW-DESIGN-08` | **Phiên bản:** `1.4` *(Design-Locked Baseline · D1–D30)* | **Liên kết:** [← 07. Screen Spec & API Contract](./07_Screen_Spec_Va_API_Contract.md) · [Mục lục](./README.md) · [09. OpenAPI & Seed Data →](./09_OpenAPI_Va_Seed_Data.md)

Tài liệu này đặc tả chi tiết **kiến trúc hạ tầng Docker, mô hình bảo mật Same-Origin & Mã hóa, lược đồ CSDL PostgreSQL 16 (mapping SQLAlchemy 2.0), các thuật toán lõi (k-anonymity từng ô + ẩn bù, đồng hồ giờ làm việc SOS, lọc từ cấm 5 nhóm), kiến trúc Celery Worker (có Outbox) và Google Vertex AI (Gemini) Adapter**.

> **Thay đổi v1.4 so với v1.3 (`D29`, `D30`):** (1) bỏ container `minio` — MinIO Community Edition đã ngừng phát hành bản dựng sẵn/maintenance mode và lifecycle S3 chỉ theo *ngày* nên không thể đảm bảo TTL 15 phút; ảnh tạm *Dear Little Me* lưu mã hóa trong Redis với `EXPIRE 900` (`D29`). (2) Production dùng **Vertex AI** để có Zero Data Retention thật; Gemini Developer API chỉ cho dev/staging (`D30`). (3) Sửa các lỗi kỹ thuật: regex Unicode, Celery sync/async, độ tin cậy email SOS (Outbox), đồng hồ SOS theo mốc thời gian, nguồn sự thật brute-force, đường dẫn Nginx cho SSE, thêm bảng phiên bản nền và mục Vận hành (§7).

---

## 1. Kiến trúc Hệ thống Tổng thể & Docker Compose Topology (`D27`)

### 1.1. Sơ đồ Kiến trúc Triển khai (Deployment Architecture)

```mermaid
flowchart TB
    Browser["Trình duyệt Nhân viên / Tâm lý viên / Quản lý / Quản trị"] -->|"HTTPS TLS 1.3 (Same-Origin)"| Nginx["Nginx Reverse Proxy"]

    Nginx -->|"/* (App Router & Static)"| Web["web: Next.js (TypeScript + Tailwind CSS)"]
    Nginx -->|"/api/v1/* (REST + SSE Stream)"| Api["api: Python FastAPI (Async + Pydantic v2 + SQLAlchemy 2.0)"]

    Api -->|"asyncpg"| Pg[("postgres: PostgreSQL 16")]
    Api -->|"Session, Rate-limit, SSE Pub/Sub, ảnh tạm TTL 900s (db 0-2)"| Redis[("redis: AOF bật")]
    Api -->|"Vertex AI, Zero Data Retention (No PII)"| Gemini["Google Vertex AI - Gemini (Chat, SOS Classifier, Image Gen)"]

    Beat["beat: Celery Beat Scheduler"] -->|"Enqueue Periodic Tasks"| Redis
    Redis -->|"Consume Tasks (broker db 3, acks_late)"| Worker["worker: Celery Worker"]
    Worker -->|"psycopg (sync)"| Pg
    Worker -->|"Immediate SOS & 08:00/13:30 Digest (Outbox)"| Smtp["SMTP Server (Prod) / Mailpit (Dev)"]
```

### 1.2. Đặc tả Các Container Dịch vụ (Docker Compose Blueprint)

| Service | Image / Runtime | Vai trò & Cấu hình Trọng yếu |
|---|---|---|
| `nginx` | `nginx:stable-alpine` *(pin minor/digest khi build)* | Điểm vào duy nhất (Same-Origin). Route `/` $\to$ `web:3000`; route `/api/v1/` $\to$ `api:8000`. **`proxy_buffering off`, `proxy_http_version 1.1`, `proxy_read_timeout 300s`** chỉ áp cho 2 location SSE: `location ~ ^/api/v1/chat/sessions/[^/]+/messages$` và `location = /api/v1/notifications/stream` (Nginx **không** hỗ trợ mẫu glob `/chat/*/messages`). Giới hạn kích thước upload `client_max_body_size 12m` cho ảnh *Dear Little Me*. Gắn Security Headers (`Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, CSP chặt chẽ). |
| `web` | `node:24-alpine` (Next.js App Router) | Frontend TypeScript + Tailwind CSS + HTML5 Canvas PNG renderer (Chứng chỉ, *Dear Little Me*, *Gieo quẻ*, *Energy Map*). Giao tiếp backend qua `/api/v1/*` dùng chung Origin (Cookie tự động đính kèm, không lộ API key ra trình duyệt). **Lưu ý triển khai:** (a) Server Components/SSR gọi `api:8000` qua mạng Docker nội bộ **phải tự forward cookie `ww_session`** của request gốc; (b) route guard 5 portal dựa trên kết quả `GET /api/v1/me` (Next middleware chạy ở edge, không truy cập được Redis); (c) luồng Chat dùng `fetch` + `ReadableStream` để đọc SSE vì `EventSource` không hỗ trợ `POST`. |
| `api` | `python:3.12-slim` (FastAPI + Gunicorn/Uvicorn) | Xác thực Session, RBAC & Anti-IDOR Guards, Mã hóa AES-256-GCM, băm mật khẩu **Argon2id (`argon2-cffi`)**, Lọc từ cấm 5 nhóm ($<200$ms), SSE Streaming Gemini Chat, SOS 2 bước, Dashboard *k-anonymity* SQL, Import CSV/Excel (`openpyxl`/`csv`), Export PDF (`weasyprint`/`reportlab`) & CSV. **Gọi `ImageGenerationProvider` cho *Dear Little Me* chạy trực tiếp trong `api`** (async, timeout cứng 60s theo `NFR-PERF-04`, không qua Celery) và lưu ảnh tạm vào Redis (§1.3). Dùng SQLAlchemy **async** + `asyncpg`. |
| `worker` | `python:3.12-slim` (Celery Worker) | Chạy bất đồng bộ: (1) Gửi Email tức thì SOS / Mã mời / Quên MK; (2) Gửi Email Digest tổng hợp đầu ca; (3) Sinh AI Signal Summary khi nhân viên gửi phiên chat; (4) Thực thi dọn sạch dữ liệu định danh Offboarding 12 tháng; (5) **Outbox Dispatcher** gửi lại mọi `notifications` `EMAIL_IMMEDIATE` chưa có `email_sent_at`. **Task Celery là hàm đồng bộ ⇒ worker dùng engine SQLAlchemy *sync* (`psycopg`)**, không dùng `AsyncSession`. Cấu hình bắt buộc: `task_acks_late=True`, `task_reject_on_worker_lost=True`, task idempotent. |
| `beat` | `python:3.12-slim` (Celery Beat) | Lập lịch Cron theo `Asia/Ho_Chi_Minh`: (a) Mỗi **1 phút** kiểm tra đồng hồ leo thang SOS trong `working_hours`; (b) **08:00 & 13:30** hằng ngày gửi Email Digest; (c) **02:00** hằng ngày chạy Daily Offboarding Purge; (d) Mỗi **1 phút** chạy `dispatch_email_outbox` (quét lại email SOS/mã mời chưa gửi). Cấu hình `timezone="Asia/Ho_Chi_Minh"`, `enable_utc=True`. Chỉ chạy **đúng 1 instance** `beat`. |
| `postgres` | `postgres:16-alpine` | CSDL quan hệ chính; lưu timestamp `UTC` (`TIMESTAMPTZ`); chạy migrations qua **Alembic**. |
| `redis` | `redis:8-alpine` *(hoặc `valkey/valkey:8`, tương thích giao thức; pin minor)* | Bật **AOF (`appendonly yes`, `appendfsync everysec`)** và `maxmemory` + `maxmemory-policy noeviction`. Tách theo DB logic: `db0` session token (khóa là **hash SHA-256 của `session_id`**) & bộ đếm brute-force `auth:fail:{email}`; `db1` rate limiter + Pub/Sub SSE; `db2` ảnh tạm *Dear Little Me* (`dlm:{uuid}`, **`EXPIRE 900`**, blob đã mã hóa AES-256-GCM, tối đa 12 MB/khóa); `db3` Celery broker/result (`visibility_timeout` $\ge$ 1h). |
| `mailpit` | `axllent/mailpit` *(chỉ profile dev/staging)* | Giả lập SMTP server kiểm thử Email SOS tức thì & Digest 08:00/13:30 mà không gửi ra hộp thư thật. |

### 1.3. Lưu trữ Ảnh tạm *Dear Little Me* trong Redis (`D29`) & Bảng Phiên bản nền

**Luồng ảnh (TTL cứng ≤ 900s, không phụ thuộc tác vụ dọn):**
1. `POST /api/v1/games/dear-little-me/generate` (multipart, $\le 10$ MB): `api` kiểm tra consent `D7` + quota, đọc ảnh vào RAM, gọi `ImageGenerationProvider` **ngay trong request** (không ghi đĩa).
2. Ảnh kết quả được mã hóa AES-256-GCM (AAD = `dlm:{uuid}` + `user_id`) và `SET dlm:{uuid} <blob> EX 900` trong Redis `db2`. Ảnh upload gốc **không** được lưu.
3. `api` trả về URL tải dạng `/api/v1/games/dear-little-me/image/{uuid}?exp=…&sig=…` với `sig = HMAC_SHA256(DLM_URL_SECRET, uuid|user_id|exp)`, `exp` $\le$ 15 phút; endpoint kiểm tra session, `user_id`, chữ ký, rồi stream giải mã. `DEL` ngay khi nhân viên bấm *Tải xuống/Hủy*; mọi trường hợp còn lại Redis tự xóa khi hết `EX`.
4. Vì TTL do Redis thực thi, **không cần** bucket lifecycle hay tác vụ dọn. Redis `db2` dùng chung instance nên cần `maxmemory` đủ (100 đồng thời $\times$ $\le$ 12 MB $\approx$ 1.2 GB tối đa; thực tế thấp hơn nhiều) và giám sát `used_memory`.

**Bảng phiên bản nền (tối thiểu; pin minor trong `Dockerfile`/`pyproject.toml`/`package.json`, kiểm tra lại mỗi quý):**

| Thành phần | Baseline | Ghi chú |
|---|---|---|
| Python | 3.12 | Hỗ trợ bảo mật tới 10/2028 |
| FastAPI / Pydantic | FastAPI $\ge$ 0.115, Pydantic v2 | Sinh OpenAPI 3.1 |
| SQLAlchemy / Alembic / asyncpg / psycopg | SQLAlchemy 2.0.x, Alembic 1.13+, asyncpg (API), psycopg 3 (worker) | Alembic autogenerate **không** phát hiện trigger/partial index ⇒ viết tay trong migration |
| Celery | 5.4+ (broker Redis) | `acks_late`, Outbox |
| PostgreSQL | 16 (hỗ trợ tới 11/2028) | `gen_random_uuid()` có sẵn từ PG 13 |
| Node.js / Next.js | Node 24 LTS / Next.js 15+ (App Router) | Node 22 ở chế độ Maintenance |
| Nginx | nhánh `stable` | Không dùng nhánh mainline cũ (1.27) |
| Redis | 8.x (hoặc Valkey 8) | `redis:7` đổi giấy phép; chọn bản có AOF |
| `google-genai` | bản mới nhất, chế độ `vertexai=True` | Pin phiên bản + pin **model ID** trong `system_configs` |

---

## 2. Thiết kế Bảo mật, Phiên Đăng nhập & Mã hóa Dữ liệu

### 2.1. Xác thực Same-Origin, Cookie & Chống CSRF
1. Khi `POST /api/v1/auth/login` thành công:
   - **Brute-force (nguồn sự thật duy nhất):** bộ đếm sai mật khẩu nằm ở Redis `auth:fail:{email}` (TTL 15 phút, khóa khi $\ge 5$). Khi khóa, API ghi `users.locked_until` **chỉ để Quản trị xem/mở khóa**; cột `users.failed_login_count` chỉ phản ánh số liệu hiển thị, không dùng để quyết định khóa.
   - API sinh `session_id` ngẫu nhiên 256-bit (`secrets.token_urlsafe(32)`), lưu metadata phiên vào Redis dưới khóa `sess:{sha256(session_id)}` (không lưu `session_id` thô) gồm (`user_id`, `active_portal_role`, `roles`, `last_activity_at`) kèm TTL idle timeout (`1800s` cho `PSYCHOLOGIST`/`ADMIN`/`MANAGER`; `3600s` cho `EMPLOYEE`).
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

CREATE TABLE department_groups (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(120) NOT NULL UNIQUE,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE departments (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(40) NOT NULL UNIQUE,
    name        VARCHAR(120) NOT NULL,
    group_id    UUID REFERENCES department_groups(id) ON DELETE SET NULL,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email                     VARCHAR(255) NOT NULL UNIQUE,
    full_name                 VARCHAR(150) NOT NULL,
    phone_number              VARCHAR(30),
    personal_email            VARCHAR(255),
    password_hash             TEXT,
    roles                     TEXT[] NOT NULL,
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
    failed_login_count        INTEGER NOT NULL DEFAULT 0, -- chỉ để hiển thị; nguồn quyết định khóa là Redis auth:fail:{email}
    locked_until              TIMESTAMPTZ,                -- ghi khi bị khóa, để Quản trị xem/mở khóa
    deactivated_at            TIMESTAMPTZ,
    created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- D11: Cấm đồng thời ADMIN và PSYCHOLOGIST
    CONSTRAINT chk_no_admin_and_psychologist
        CHECK (NOT ('ADMIN' = ANY(roles) AND 'PSYCHOLOGIST' = ANY(roles))),
    -- D5: TLV chính và dự phòng phải khác nhau
    CONSTRAINT chk_distinct_psychologists
        CHECK (primary_psychologist_id IS NULL
               OR backup_psychologist_id IS NULL
               OR primary_psychologist_id <> backup_psychologist_id)
);

CREATE TABLE manager_scopes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    manager_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    department_id   UUID REFERENCES departments(id) ON DELETE CASCADE,
    group_id        UUID REFERENCES department_groups(id) ON DELETE CASCADE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_scope_target CHECK (
        (department_id IS NOT NULL AND group_id IS NULL) OR
        (department_id IS NULL AND group_id IS NOT NULL)
    )
);

CREATE TABLE invite_codes (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash   VARCHAR(128) NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    is_used     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE password_reset_tokens (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  VARCHAR(128) NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    is_used     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.2. Nhóm Bảng Hồ sơ Độc lập, Chat AI, Tự đánh giá & SOS

```sql
CREATE TABLE psychology_cases (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_code               VARCHAR(32) NOT NULL UNIQUE, -- VD: WW-CASE-2026-0001
    employee_id             UUID REFERENCES users(id) ON DELETE SET NULL,
    psychologist_id         UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status                  VARCHAR(25) NOT NULL DEFAULT 'PENDING_REVIEW'
                            CHECK (status IN (
                                'PENDING_REVIEW', 'REVIEWED', 'SCHEDULED',
                                'PLAN_ACTIVE', 'ARCHIVED', 'FROZEN_OFFBOARDED', 'PURGED'
                            )),
    reason_for_contact      TEXT,
    private_notes_encrypted TEXT,
    archived_at             TIMESTAMPTZ,
    purge_scheduled_at      TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
    triggered_sos       BOOLEAN NOT NULL DEFAULT FALSE,
    matched_group_codes TEXT[],
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sos_escalations (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id              UUID UNIQUE REFERENCES ai_chat_sessions(id) ON DELETE SET NULL,
    assessment_id           UUID UNIQUE,
    case_id                 UUID REFERENCES psychology_cases(id) ON DELETE SET NULL,
    employee_id             UUID REFERENCES users(id) ON DELETE SET NULL,
    primary_psychologist_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    backup_psychologist_id  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    state                   VARCHAR(30) NOT NULL DEFAULT 'PENDING_AI_CONFIRM'
                            CHECK (state IN (
                                'PENDING_AI_CONFIRM', 'DISMISSED', 'SENT_PRIMARY',
                                'PRIMARY_ESCALATED', 'ADMIN_NOTIFIED', 'ACKNOWLEDGED'
                            )),
    ai_risk_level           VARCHAR(20) CHECK (ai_risk_level IN ('HIGH_RISK', 'LOW_RISK', 'UNCERTAIN', 'TIMEOUT_FALLBACK')),
    review_outcome          VARCHAR(20) CHECK (review_outcome IN ('CONFIRMED_RISK', 'FALSE_POSITIVE')),
    primary_email_sent      BOOLEAN NOT NULL DEFAULT FALSE,
    backup_email_sent       BOOLEAN NOT NULL DEFAULT FALSE,
    admin_notified          BOOLEAN NOT NULL DEFAULT FALSE,
    working_minutes_elapsed INTEGER NOT NULL DEFAULT 0,
    last_tick_at            TIMESTAMPTZ,
    keyword_matched_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ai_confirmed_at         TIMESTAMPTZ,
    sent_at                 TIMESTAMPTZ,
    escalated_at            TIMESTAMPTZ,
    acknowledged_at         TIMESTAMPTZ,
    acknowledged_by_id      UUID REFERENCES users(id) ON DELETE SET NULL,
    legal_retain_until      TIMESTAMPTZ -- D25: Giữ metadata 24 tháng khi Xóa sớm
);

CREATE TABLE assessment_submissions (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id             UUID REFERENCES users(id) ON DELETE SET NULL,
    case_id                 UUID NOT NULL REFERENCES psychology_cases(id) ON DELETE CASCADE,
    open_answers_encrypted  TEXT NOT NULL,
    quiz_choices            JSONB NOT NULL,
    not_ready_count         INTEGER NOT NULL DEFAULT 0,
    triggered_sos           BOOLEAN NOT NULL DEFAULT FALSE,
    submitted_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at             TIMESTAMPTZ
);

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
    case_id       UUID NOT NULL REFERENCES psychology_cases(id) ON DELETE CASCADE,
    scheduled_at  TIMESTAMPTZ NOT NULL,
    details       TEXT NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE support_plans (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id             UUID NOT NULL REFERENCES psychology_cases(id) ON DELETE CASCADE,
    goal                TEXT NOT NULL,
    employee_actions    TEXT NOT NULL,
    specialist_support  TEXT NOT NULL,
    review_date         DATE NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE progress_checkins (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id        UUID NOT NULL REFERENCES support_plans(id) ON DELETE CASCADE,
    progress_note  TEXT NOT NULL,
    barriers_note  TEXT,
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

-- Outbox: Celery task `dispatch_email_outbox` quét mỗi 1 phút; email SOS không được mất khi Redis/worker restart
CREATE INDEX idx_notif_immediate_outbox
    ON notifications (created_at)
    WHERE channel = 'EMAIL_IMMEDIATE' AND email_sent_at IS NULL;

CREATE TABLE audit_logs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id      UUID,
    actor_id     UUID,
    action_code  VARCHAR(80) NOT NULL,
    metadata     JSONB NOT NULL DEFAULT '{}'::jsonb, -- Tuyệt đối không chứa nội dung chat/ghi chú
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

-- Retention >= 24 tháng (NFR-SEC-07): trigger trên chặn cả DELETE, nên việc dọn dữ liệu quá hạn
-- phải làm bằng PARTITION theo tháng (audit_logs PARTITION BY RANGE (created_at)) và DROP PARTITION
-- do role DB riêng `ww_retention` (chỉ job retention dùng). Role ứng dụng `ww_app` KHÔNG có quyền
-- UPDATE/DELETE/TRUNCATE/DROP trên audit_logs.

CREATE TABLE erasure_requests (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_psy_id      UUID REFERENCES users(id) ON DELETE SET NULL,
    status               VARCHAR(25) NOT NULL DEFAULT 'RECEIVED'
                         CHECK (status IN ('RECEIVED', 'IN_PROGRESS', 'COMPLETED', 'PARTIALLY_RETAINED')),
    legal_retention_note TEXT,
    requested_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    due_at               TIMESTAMPTZ NOT NULL,
    completed_at         TIMESTAMPTZ
);

CREATE TABLE anonymized_stat_events (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id       UUID REFERENCES departments(id) ON DELETE SET NULL,
    group_id            UUID REFERENCES department_groups(id) ON DELETE SET NULL,
    employee_anon_hash  CHAR(64) NOT NULL,
    case_anon_hash      CHAR(64),
    event_type          VARCHAR(40) NOT NULL CHECK (event_type IN (
                            'AI_SESSION', 'CHAT_SUBMITTED', 'SOS_CONFIRMED',
                            'SOS_FALSE_POSITIVE', 'SOS_KEYWORD_DISMISSED',
                            'ASSESSMENT_SUBMITTED', 'EVALUATION_SAVED',
                            'PLAN_ACTIVE', 'RELAX_DONE', 'GAME_PLAYED'
                        )),
    metadata_codes      JSONB NOT NULL DEFAULT '{}'::jsonb,
    event_date          DATE NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_stat_events_filter ON anonymized_stat_events (event_date, group_id, department_id, event_type);
CREATE INDEX idx_stat_events_case ON anonymized_stat_events (case_anon_hash, created_at DESC)
    WHERE event_type = 'EVALUATION_SAVED';

-- Phân hệ Thư giãn & Trò chơi
CREATE TABLE relax_certificates (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    activity_type   VARCHAR(20) NOT NULL CHECK (activity_type IN ('BREATH', 'SENSES', 'WRITING')),
    completed_date  DATE NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
    flower_type  VARCHAR(20) NOT NULL CHECK (flower_type IN ('DAISY', 'TULIP', 'SUNFLOWER', 'LAVENDER', 'CHERRY')),
    content      VARCHAR(280) NOT NULL,
    heart_count  INTEGER NOT NULL DEFAULT 0,
    report_count INTEGER NOT NULL DEFAULT 0,
    status       VARCHAR(25) NOT NULL DEFAULT 'VISIBLE'
                 CHECK (status IN ('VISIBLE', 'AUTO_HIDDEN', 'DELETED_BY_AUTHOR')),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
    reason            VARCHAR(60) NOT NULL,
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
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_number     SMALLINT NOT NULL CHECK (group_number BETWEEN 1 AND 5),
    original_term    VARCHAR(150) NOT NULL,
    normalized_term  VARCHAR(150) NOT NULL,
    is_regex         BOOLEAN NOT NULL DEFAULT FALSE,
    is_active        BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (group_number, normalized_term)
);

CREATE TABLE fortune_quotes (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_number  SMALLINT NOT NULL CHECK (group_number BETWEEN 1 AND 4),
    content       TEXT NOT NULL,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE
);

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
   - Kiểm tra `scopeId` phải nằm trong bảng `manager_scopes` của `current_user.id`.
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
       ORDER BY case_anon_hash, created_at DESC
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

### 4.2. Thuật toán Tính Giờ làm việc `working_hours` cho Leo thang SOS (`D3`, `D23`)
- Tham số cấu hình mặc định trong `system_configs`:
  - `working_hours`: Thứ 2 – Thứ 6, `08:00–12:00` (240 phút) và `13:30–17:30` (240 phút) múi giờ `Asia/Ho_Chi_Minh`.
  - `holidays`: mảng các ngày lễ `["2026-09-02", ...]`. **Seed mặc định chỉ nạp các ngày lễ cố định theo dương lịch** (01/01, 30/4, 01/5, 02/9 của 2026–2027); **Tết Nguyên đán, Giỗ Tổ Hùng Vương (âm lịch) và các ngày nghỉ bù thay đổi theo thông báo hằng năm của Chính phủ nên Quản trị phải nhập thủ công** từ văn bản chính thức. Nếu `holidays` thiếu ngày lễ của năm hiện tại/kế tiếp (không có mục nào thuộc năm đó), màn hình `SCR-ADM-05` hiện cảnh báo bắt buộc.
  - `sos_escalation_step_minutes`: `30` phút.
- Mỗi **1 phút**, Celery Beat chạy tác vụ `tick_sos_escalations`. **Không cộng cứng `+1`** (sẽ lệch khi Beat/worker dừng): tác vụ tính `delta = số phút làm việc nằm giữa last_tick_at và now` (cắt theo từng ca `08:00–12:00`/`13:30–17:30`, bỏ cuối tuần & `holidays`, múi giờ `Asia/Ho_Chi_Minh`), sau đó `working_minutes_elapsed += delta` và `last_tick_at = now` trong cùng một transaction (`SELECT ... FOR UPDATE SKIP LOCKED`). Nhờ đó, dù tác vụ bị trễ hoặc chạy bù, đồng hồ vẫn chính xác.
  - Chỉ áp dụng cho các `sos_escalations` ở trạng thái `SENT_PRIMARY` hoặc `PRIMARY_ESCALATED` (trạng thái khác bỏ qua, không cập nhật `last_tick_at`).
  - Khi `state == 'SENT_PRIMARY'` và (`working_minutes_elapsed >= X` HOẶC `primary_psychologist.is_absent == True`):
    - Chuyển `state = 'PRIMARY_ESCALATED'`, ghi `escalated_at = NOW()`.
    - Gửi In-app + Email khẩn tức thì cho `backup_psychologist_id` (chỉ gửi nếu `backup_email_sent == False`, đảm bảo tối đa 1 Email/cấp nhận, `D19`).
  - Khi `state == 'PRIMARY_ESCALATED'` và `working_minutes_elapsed >= 2 * X`:
    - Chuyển `state = 'ADMIN_NOTIFIED'`, đặt `admin_notified = True`.
    - Phát thông báo `ADMIN_NO_CONTENT` cho toàn bộ tài khoản `ADMIN` đang `ACTIVE` (tuyệt đối không gắn `employee_id`, `session_id` hay nội dung chat).

### 4.3. Thuật toán Kiểm duyệt Từ cấm 5 Nhóm (`FR-AI-06`)
- Cache toàn bộ `banned_keywords` (đang `is_active = True`) vào Redis (làm mới ngay khi `ADMIN` cập nhật tại `FR-ADM-05`).
- Hàm `scan_text(raw_text, channel)` trong Python thực thi trong $< 5\text{ms}$:
  1. Chuẩn hóa Unicode NFD, loại bỏ dấu thanh bằng `"".join(c for c in s if unicodedata.category(c) != "Mn")` (**không dùng `\p{Mn}`** — module `re` của Python không hỗ trợ thuộc tính Unicode `\p{..}`; nếu cần regex Unicode thì dùng thư viện `regex`), thay `đ/Đ -> d`, hạ chữ thường, tạo 2 chuỗi song song: `spaced_norm` (ký tự không phải chữ/số đổi thành space) và `compact_norm` (loại bỏ toàn bộ space/ký tự đặc biệt để bắt biến thể lách luật như `t u t u`, `đ*o`).
  2. **Khớp theo ranh giới từ để tránh dương tính giả (vấn đề kiểu *Scunthorpe*):** trên `spaced_norm` khớp theo *từ/cụm từ nguyên vẹn* (`(?<![a-z0-9])term(?![a-z0-9])`); không khớp chuỗi con (ví dụ từ cấm `ngu` không được khớp trong `nguoi`). `compact_norm` chỉ dùng cho các cụm của **Nhóm 1** có độ dài $\ge 6$ ký tự sau chuẩn hóa. Bộ kiểm thử bắt buộc có danh sách câu bình thường (false-positive) và danh sách biến thể lách luật (false-negative).
  3. Kiểm tra **Nhóm 1 (Tự hại / Nguy cơ an toàn)** trước tiên trên cả 2 chuỗi -> trả `MATCHED_GROUP_1`.
  4. Kiểm tra lần lượt **Nhóm 2–5**; riêng kênh `SECRET_GARDEN` chạy thêm Regex phát hiện URL (`https?://`, `www.`, `.vn/.com/.net`), Email và chuỗi $\ge 8$ chữ số điện thoại.

---

## 5. Kiến trúc Trợ lý AI & Lớp Trừu tượng Google Vertex AI / Gemini (`D26`, `D30`)

### 5.1. Thiết kế Lớp Trừu tượng (`Adapter Pattern`)
Để tách biệt nghiệp vụ khỏi nhà cung cấp AI và sẵn sàng chuyển sang OpenAI hoặc Self-hosted (vLLM/Ollama/ComfyUI) trong tương lai:
```python
class LLMProvider(Protocol):
    async def stream_counseling_reply(
        self, system_prompt: str, messages: list[AnonymizedMessage]
    ) -> AsyncIterator[str]: ...

    async def classify_sos_context(
        self, messages: list[AnonymizedMessage]
    ) -> SosClassificationResult: ...  # HIGH_RISK | LOW_RISK | UNCERTAIN

    async def generate_signal_summary(
        self, messages: list[AnonymizedMessage]
    ) -> SignalSummaryResult: ...

class ImageGenerationProvider(Protocol):
    async def generate_childhood_portrait(
        self, current_portrait_bytes: bytes, mime_type: str
    ) -> GeneratedImageResult: ...
```
- **Cài đặt mặc định (`GeminiLLMProvider` & `GeminiImageProvider`):**
  - Sử dụng SDK chính thức `google-genai`. **Production bắt buộc chạy `genai.Client(vertexai=True, project=..., location=...)` (Vertex AI)**; Gemini Developer API (API key) chỉ dùng cho `dev`/`staging` với dữ liệu giả.
  - **Vì sao không dùng Gemini Developer API gói trả phí cho Production (`D30`):** gói trả phí chỉ cam kết *không dùng dữ liệu để cải thiện sản phẩm*, nhưng Google vẫn lưu log prompt/response một thời gian để phát hiện vi phạm chính sách ⇒ **không phải Zero Data Retention**. ZDR đạt được trên Vertex AI khi đồng thời: (a) đặt `store=false`/không bật lưu dữ liệu ở mọi request, (b) không dùng tính năng buộc lưu dữ liệu (ví dụ *Grounding with Google Search*; cache chỉ dùng loại giữ trong RAM theo tài liệu Google), (c) có **miễn trừ abuse-monitoring logging** được Google phê duyệt (không cần nếu tài khoản thuộc invoiced billing), (d) chọn region theo kết quả đánh giá chuyển dữ liệu (ưu tiên `asia-southeast1`).
  - **Cổng kiểm tra an toàn khởi động (`Startup Guard`):** Nếu `APP_ENV == "production"`, Backend từ chối gọi API bên ngoài trừ khi **đồng thời**: `AI_BACKEND == "vertex"`, có `GOOGLE_CLOUD_PROJECT` + `GOOGLE_CLOUD_LOCATION` hợp lệ, **không** có `GEMINI_API_KEY` trong môi trường, và cờ `AI_ZERO_RETENTION_VERIFIED == "true"` (do Quản trị/Pháp chế xác nhận sau khi nhận văn bản miễn trừ). Mọi request gửi đi bắt buộc `store=false`; vi phạm → từ chối khởi động (`NFR-SEC-08`).
  - **Model ID là cấu hình, không hard-code:** `llm_chat_model`, `llm_sos_classifier_model`, `image_gen_model` nằm trong `system_configs` (kèm phiên bản được pin); đổi/nâng model phải qua *Red-Team AI Test* (`backend/tests`) vì model bị ngừng/đổi hành vi theo thời gian.
  - `messages` truyền sang Gemini **chỉ gồm `role` (`user`/`model`) và `content`**, tuyệt đối không gửi `user_id`, `full_name`, `email` hay `department`.

### 5.2. Pipeline Hai Pha cho Tin nhắn Chat AI có Sơ lọc SOS
1. Người dùng gửi `POST /api/v1/chat/sessions/:id/messages`.
2. Backend kiểm tra `session.message_count < max_turns_per_session` (`50`, `D17`).
3. Chạy `scan_text(content, channel="AI_CHAT")` ($<200$ms):
   - **Nếu khớp Nhóm 1:**
     - Lưu `ai_chat_messages (triggered_sos=True)`, cập nhật `session.visibility = 'SOS_PENDING_CONFIRM'`, tạo `sos_escalations (state='PENDING_AI_CONFIRM')`.
     - **Đẩy ngay** sự kiện SSE `event: sos_triggered` kèm hotline 115 / Ngày Mai để Frontend mở khối SOS ngay lập tức không phải chờ AI.
     - Gọi `llm_provider.classify_sos_context(history)` (timeout 10 giây, Structured JSON Output):
       - Nếu `LOW_RISK`: trả `session.visibility = 'PRIVATE'`, `sos_escalations.state = 'DISMISSED'`, ghi `anonymized_stat_events ('SOS_KEYWORD_DISMISSED')`, gửi SSE `event: sos_confirmation_result` (`PRIVATE`).
       - Nếu `HIGH_RISK`, hoặc `UNCERTAIN`/lỗi/timeout (`sos_ai_confirm_timeout_action == 'SEND_TO_PSYCHOLOGIST'`): tự tìm/tạo hồ sơ độc lập đang mở (`psychology_cases`), chuyển `session.visibility = 'SOS_ESCALATED'`, **trong cùng một transaction** ghi `notifications` (`EMAIL_IMMEDIATE`, `HIGH_SOS`) rồi kích hoạt Celery task gửi In-app + Email khẩn (chỉ link đăng nhập) cho TLV chính (**Outbox**: nếu task mất do Redis/worker restart, `dispatch_email_outbox` mỗi 1 phút sẽ gửi lại; gửi idempotent nhờ cờ `primary_email_sent`), và trả SSE `event: sos_confirmation_result` (`SOS_ESCALATED`, `retractable: false`).
   - **Nếu khớp Nhóm 2–5:** trả HTTP `422 ERR-CHAT-001` kèm thông điệp dịu dàng.
   - **Nếu hợp lệ:** lưu tin nhắn người dùng, gọi `llm_provider.stream_counseling_reply(...)` stream từng chunk về trình duyệt qua SSE `event: message_delta`, sau khi hoàn tất lưu phản hồi AI (mã hóa AES-256-GCM) và tăng `message_count`.

---

## 6. Cấu trúc Thư mục Dự án Đề xuất (Monorepo Blueprint)

```text
psychological-support-system/
├── docs/                                # Toàn bộ đặc tả v1.4 (01..09 + openapi.yaml)
├── infra/
│   ├── nginx/nginx.conf                 # Reverse proxy Same-Origin + SSE config (location regex)
│   └── docker-compose.yml               # Điều phối 7-8 containers (nginx, web, api, worker, beat, postgres, redis, [mailpit])
├── backend/                             # Python 3.12 + FastAPI
│   ├── alembic/                         # Database migrations
│   ├── app/
│   │   ├── core/                        # Config, Security, AES-256-GCM, CSRF, RBAC Guards
│   │   ├── models/                      # SQLAlchemy 2.0 Models khớp Mục 3
│   │   ├── schemas/                     # Pydantic v2 Request/Response DTOs
│   │   ├── providers/                   # LLMProvider & ImageGenerationProvider (Vertex/Gemini + Mock)
│   │   ├── services/                    # SafetyFilter, WorkingHours, k-Anonymity, Erasure
│   │   ├── api/v1/                      # Routers (auth, emp, psy, mgr, adm, games, public)
│   │   ├── workers/                     # Celery tasks & Beat schedule
│   │   └── seeds/                       # Seed từ Drive (5 nhóm từ cấm, 46 câu quẻ, 12 câu TN...)
│   └── tests/                           # Unit, Anti-IDOR, k-Anonymity & Red-Team AI Tests
└── frontend/                            # Next.js App Router (TypeScript + Tailwind CSS)
    └── src/
        ├── app/                         # Routes cho (public), (employee), (psychologist), (manager), (admin)
        ├── components/                  # Calming UI, Chat SSE, Games Canvas, Charts k-Anonymity
        └── lib/                         # Typed API client sinh từ docs/openapi.yaml
```

---

## 7. Vận hành, Bảo mật Triển khai & Observability (`D29`)

| Hạng mục | Quyết định |
|---|---|
| **TLS** | Nginx là điểm kết thúc TLS 1.3; chứng chỉ do công ty cấp hoặc ACME (Let's Encrypt/`certbot`); bật HSTS. Cổng 80 chỉ redirect. |
| **Secret** | `APP_MASTER_KEYS`, `STAT_HMAC_SECRET`, `DLM_URL_SECRET`, thông tin xác thực Vertex (Workload Identity hoặc service-account key) nạp qua Docker secrets / secret manager của hạ tầng, **không** commit, không nằm trong image, không nằm cùng host/volume với bản sao lưu DB. |
| **Quyền DB** | 2 role: `ww_app` (CRUD, **không** UPDATE/DELETE/TRUNCATE `audit_logs`) và `ww_retention` (chỉ job dọn/partition). Migration chạy bằng role riêng `ww_migrator`. |
| **Sao lưu (`NFR-OPS-02`)** | `pg_dump`/`pg_basebackup` hằng ngày, mã hóa (age/GPG) trước khi rời máy chủ; kiểm thử khôi phục hằng quý (RTO $\le$ 4h). Redis không cần sao lưu (session/ảnh tạm/broker đều có thể mất; email SOS khôi phục bằng Outbox từ PostgreSQL). |
| **Log & Giám sát (`NFR-OPS-03`)** | Log JSON có `request_id`; **bộ lọc redaction bắt buộc** loại body request/response của `/chat/*`, `/assessments`, `/psychologist/*/notes|advice`, ảnh. Sentry/OTel đặt `send_default_pii=False`, `before_send` xóa body. Healthcheck `/healthz` (liveness) và `/readyz` (Postgres + Redis). |
| **Cảnh báo** | Giám sát: hàng đợi Outbox tồn $>$ 2 phút, `beat` không tick $>$ 3 phút, tỷ lệ lỗi Vertex $>$ 5%, `used_memory` Redis $>$ 70% `maxmemory`. |
| **Email (SOS/Digest)** | SMTP relay có SPF/DKIM/DMARC cho tên miền gửi; nội dung chỉ chứa link đăng nhập (không chứa PII/nội dung chat). |
| **CI/CD** | Pipeline: lint + unit + Anti-IDOR + k-anonymity + Red-Team AI + contract test OpenAPI; quét ảnh container (Trivy) và phụ thuộc (pip-audit/npm audit); build ảnh pin digest. |
