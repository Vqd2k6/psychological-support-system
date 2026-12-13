# 10. Kiến trúc Backend & Quy ước API

> **Mã tài liệu:** `WW-DESIGN-10` | **Phiên bản:** `1.6` *(D31–D46)* | **Liên kết:** [← 09. OpenAPI & Seed Data](./09_OpenAPI_Va_Seed_Data.md) · [Mục lục](./README.md) · [openapi.yaml](./openapi.yaml)

Tài liệu này là luật chung cho mọi code backend. Mục 1 nói code được chia thế nào và phần nào được gọi phần nào (`D37`). Mục 2 nói API phải trông và hành xử ra sao (`D38`). Mục 3 là bảng hợp đồng của Milestone 1. Hạ tầng, DDL và thuật toán nằm ở [08](./08_Thiet_Ke_Kien_Truc_Va_CSDL.md).

Khi tài liệu này và `openapi.yaml` khác nhau về đường dẫn hay schema, `openapi.yaml` đúng.

---

## 1. Kiến trúc Backend (`D37`)

Backend là một **modular monolith**: một ứng dụng FastAPI và một Celery worker, dùng chung code, chia theo nghiệp vụ. Không tách microservice, vì quy mô 100–500 nhân viên không cần và tách ra sẽ mất transaction chung giữa nghiệp vụ, audit và email.

### 1.1. Module và tầng phụ thuộc

Module chỉ được gọi module ở **tầng thấp hơn**. Không gọi ngược, không gọi ngang tầng.

```mermaid
flowchart TB
    subgraph T7["Tầng 7"]
        workforce["workforce: nhân sự, import, chuyển giao, /me"]
    end
    subgraph T6["Tầng 6"]
        chat["chat: phiên chat AI, SSE"]
        assessment["assessment: tự đánh giá"]
    end
    subgraph T5["Tầng 5"]
        safety["safety: ca SOS, đồng hồ leo thang, từ cấm"]
    end
    subgraph T4["Tầng 4"]
        analytics["analytics: sự kiện thống kê ẩn danh"]
    end
    subgraph T3["Tầng 3"]
        organization["organization: phòng ban, Khối, phạm vi"]
        cases["cases: hồ sơ tâm lý"]
    end
    subgraph T2["Tầng 2"]
        identity["identity: tài khoản, phiên, mã mời"]
    end
    subgraph T1["Tầng 1"]
        ai["ai: LLMProvider"]
        configuration["configuration: cấu hình, hotline, câu hỏi mẫu"]
        notifications["notifications: thông báo, email outbox"]
    end
    subgraph T0["Tầng 0"]
        audit["audit: nhật ký"]
    end
    core["core: DB, Redis, mã hóa, lỗi, idempotency"]
    T7 --> T6 --> T5 --> T4 --> T3 --> T2 --> T1 --> T0 --> core
```

| Tầng | Module | Sở hữu bảng | Trách nhiệm | Mốc |
|---|---|---|---|---|
| 7 | `workforce` | `user_imports` | Tạo, sửa, import, chuyển giao, khóa, mở lại nhân sự; `/me`. M2: chuyển giao và vắng mặt phải định tuyến lại ca SOS (`D45`), không khóa được TLV còn ca chưa kết luận | M1, M2 |
| 6 | `chat` | `ai_chat_sessions`, `ai_chat_messages` | Phiên chat, gửi tin nhắn qua SSE, gửi và thu hồi phiên, tóm tắt | M2 |
| 6 | `assessment` | `assessment_submissions` | Nháp câu mở (SOS), nộp bài tự đánh giá | M2 |
| 5 | `safety` | `sos_escalations`, `banned_keywords` | Bộ lọc từ khóa, chốt ca SOS, đồng hồ giờ làm việc theo từng cấp, leo thang, cổng Tâm lý viên và Quản trị | M2 |
| 4 | `analytics` | `anonymized_stat_events` | Ghi sự kiện thống kê ẩn danh (M2 chỉ ghi; M3 đọc cho Dashboard) | M2, M3 |
| 3 | `organization` | `departments`, `department_groups`, `manager_scopes` | Phòng ban, Khối, phạm vi Quản lý | M1 |
| 3 | `cases` | `psychology_cases` | M1: đóng băng và chuyển giao hồ sơ. M2: `clinical.py` tìm hoặc mở hồ sơ cho ca SOS và phiên gửi. M3: toàn bộ vòng đời hồ sơ | M1, M2, M3 |
| 2 | `identity` | `users`, `invite_codes`, `password_reset_tokens` | Đăng nhập, phiên, mã mời, mật khẩu | M1 |
| 1 | `ai` | – | `LLMProvider` (`stream_reply`, `classify_risk`, `summarize`), `GeminiProvider`, `FakeProvider`; không sở hữu bảng | M2 |
| 1 | `configuration` | `system_configs`, `sos_hotlines`, `quick_prompts` | Cấu hình động, đường dây nóng, câu hỏi mẫu | M1, M2 |
| 1 | `notifications` | `notifications`, `email_outbox` | Ghi thông báo, đọc thông báo (M2), gửi email, ưu tiên email SOS (M2) | M1, M2, M3 |
| 0 | `audit` | `audit_logs` | Ghi và tra cứu nhật ký | M1 |
| – | `core` | `idempotency_keys` | Kỹ thuật dùng chung, **không chứa nghiệp vụ** | M1 |

Mốc M2 thêm `ai`, `analytics`, `safety`, `chat`, `assessment`; `workforce` lên tầng cao nhất vì khóa và chuyển giao nhân sự phải xử lý cả ca SOS. Mốc sau thêm `support`, `erasure` (M3), `games` (M4); tầng của chúng được chốt trong plan của mốc đó.

**Luật riêng của M2**
- **`safety` không biết chat hay bài đánh giá.** Nó khai báo `Protocol` `SosSubject` (lấy nội dung để gửi Tâm lý viên và để phân loại, báo kết quả); `chat` và `assessment` cài đặt, nối ở `app/container.py`, cùng cách M1 nối `ActorDirectory`.
- **`cases/clinical.py` là cửa riêng** (tìm hoặc mở hồ sơ). Chỉ `safety`, `chat`, `assessment` được import, kiểm tra ở `tests/test_architecture.py`. Nhờ vậy code quản trị vẫn không có đường biết ai có hồ sơ (luật 8 bên dưới).
- **`analytics` M2 chỉ ghi.** Hàm ghi không nhận `user_id` thô: nhận mã băm đã tạo bằng `STAT_HMAC_SECRET`.

**Mỗi bảng có đúng một module sở hữu.** Module khác muốn đọc hay ghi bảng đó phải gọi hàm trong `public.py` của chủ sở hữu. Khóa ngoại trong DB giữa các bảng khác module vẫn dùng bình thường.

### 1.2. Các lớp trong một module

```text
backend/app/modules/<module>/
├── router.py       # HTTP: nhận DTO, khai báo vai trò, gọi service, trả DTO
├── schemas.py      # Pydantic DTO vào/ra (camelCase ở ngoài, snake_case trong code)
├── service.py      # Luật nghiệp vụ, transaction
├── repository.py   # Truy vấn DB
├── models.py       # Bảng SQLAlchemy
└── public.py       # Cửa duy nhất cho module khác
```

| # | Luật | Cách kiểm tra |
|---|---|---|
| 1 | Chiều gọi trong module: `router → service → repository → models`. Service lớn được tách thành nhiều file cùng lớp | `import-linter` |
| 2 | Module khác chỉ được import `public.py`, và chỉ từ tầng thấp hơn. Tầng thấp cần thứ của tầng cao thì khai báo `Protocol`, nối ở `app/main.py` | `tests/test_architecture.py`, `import-linter` |
| 3 | `public.py` trả dataclass bất biến, không trả model DB | mypy, review |
| 4 | Router không chứa nghiệp vụ, không truy vấn DB, không ném `HTTPException` | `import-linter`, review |
| 5 | Service ném `AppError` mang mã `ERR-*`; `core` đổi sang HTTP ở một chỗ duy nhất | Test |
| 6 | Hàm service được router hoặc worker gọi chạy trong **đúng một** transaction do lớp ngoài cùng mở và commit (`unit_of_work` lồng được; khi có `Idempotency-Key` thì lớp idempotency là ngoài cùng). Hàm trong `public.py` nhận session có sẵn và không commit. Riêng đăng nhập và đổi mật khẩu tách việc băm mật khẩu ra ngoài transaction | Test rollback, review |
| 7 | Audit và email outbox ghi **trong cùng transaction** với thao tác nghiệp vụ | Test rollback |
| 8 | `cases.public` không có hàm nào trả nội dung hồ sơ hay cho biết ai có hồ sơ. Code quản trị vì vậy không có đường đọc | Test, review |

**Interface (`Protocol`) chỉ dùng cho hệ thống bên ngoài:** gửi email, đồng hồ, sau này là LLM và tạo ảnh. Không bọc interface cho repository, vì test chạy trên PostgreSQL thật.

### 1.3. Luồng một request

```text
Nginx → request-id → xác thực phiên → CSRF → kiểm tra vai trò → validate DTO
      → idempotency → service (một transaction: nghiệp vụ + audit + outbox) → envelope
```

- **Xác thực phiên:** đọc phiên trong Redis, rồi đọc lại trạng thái tài khoản trong DB. Nhờ vậy khóa tài khoản có hiệu lực ngay ở request kế tiếp.
- **Kiểm tra vai trò:** mọi route phải khai báo vai trò được phép, hoặc khai báo rõ là công khai. Route quên khai báo thì test fail.
- **Kiểm tra quyền sở hữu** (nhân viên này có thuộc Tâm lý viên này không) nằm ở service, không nằm ở router.

### 1.4. Worker

Task Celery chỉ là vỏ mỏng, gọi đúng service mà API dùng. Service là bất đồng bộ, nên task chạy qua `asyncio.run` với kết nối DB riêng cho từng task (`NullPool`). Cách này thay cho phương án worker dùng driver đồng bộ ở v1.4, vốn bắt mỗi nghiệp vụ phải viết hai lần.

Mọi task phải chạy lại được nhiều lần mà không gây hại, vì Celery có thể giao lại task khi worker chết.

---

## 2. Quy ước API (`D38`)

Dựa trên [8 nguyên tắc thiết kế API của ByteByteGo](https://bytebytego.com/guides/8-tips-for-efficient-api-design/).

| # | Nguyên tắc | Quy ước của WorkWell |
|---|---|---|
| 1 | Bám mô hình nghiệp vụ | Tài nguyên trùng tên thực thể trong spec. Giữ tiền tố `/admin`, `/psychologist`, `/manager`; mỗi cổng có DTO riêng để không lộ nhầm trường. |
| 2 | Đúng HTTP method | `GET` chỉ đọc. `POST` tạo mới hoặc chuyển trạng thái. `PUT` thay toàn bộ. `PATCH` sửa một phần: trường vắng mặt giữ nguyên, `null` là xóa. `DELETE` xóa. |
| 3 | Idempotent | Mục 2.1. |
| 4 | Đúng status code | Chỉ dùng tập mã ở mục 2.2. |
| 5 | Versioning | Mục 2.3. |
| 6 | Đường dẫn có nghĩa | Danh từ số nhiều, kebab-case, id nằm trong path. Động từ chỉ dùng cho chuyển trạng thái và luôn ở cuối path. `/auth/*` là ngoại lệ. |
| 7 | Xử lý theo lô | Từ khóa `batch` ở cuối path, hoặc tài nguyên riêng (`/user-imports`, `/handovers`). Danh sách id gửi lên tối đa 500 mục. Được hết hoặc không gì cả; lỗi ghi rõ từng mục trong `details`. |
| 8 | Query | Mục 2.4. |

Các động từ chuyển trạng thái được phép: `deactivate`, `reactivate`, `unlock`, `commit`, `submit`, `retract`, `accept`, `read`, `archive`, `execute`. Muốn thêm động từ mới thì sửa tài liệu này trước.

### 2.1. Idempotency

| Loại thao tác | Cách bảo đảm |
|---|---|
| `GET`, `PUT`, `DELETE` | Gọi lại cho cùng trạng thái trên server. |
| Chuyển trạng thái (`POST .../deactivate`) | Đã ở trạng thái đích thì trả `200` với trạng thái hiện tại. Không gửi lại email, không ghi lại audit. |
| `POST` tạo mới sau đăng nhập | Bắt buộc header `Idempotency-Key` (UUID). |
| `POST /auth/*` | Không dùng key. Mã mời và token tự nó chỉ dùng được một lần. |
| `POST /games/plays` | Không dùng key: không tạo tài nguyên, mỗi ngày chỉ tính một lượt. |

Luật của `Idempotency-Key`:
- Phạm vi: một người dùng + một endpoint. Giữ 24 giờ.
- Cùng key, cùng nội dung: trả lại đúng status và body cũ, không chạy lại nghiệp vụ.
- Cùng key, khác nội dung: `409`. Thiếu key: `400`.
- Hai request cùng key đến cùng lúc: request sau chờ request trước xong rồi nhận cùng kết quả.
- Key được ghi trong PostgreSQL, cùng transaction với nghiệp vụ. Request thất bại thì key không được lưu, nên client sửa lỗi rồi gửi lại được.
- Body lưu lại được mã hóa AES-256-GCM. Body tệp được so bằng mã băm nội dung.

### 2.2. Envelope, status code và mã lỗi chung

```json
{ "data": { }, "meta": { "page": 1, "limit": 20, "total": 100 } }
{ "error": { "code": "ERR-COMMON-422", "message": "Dữ liệu chưa hợp lệ.", "details": [ { "field": "email", "message": "Email không đúng định dạng." } ] } }
```

`meta` chỉ có ở danh sách. `204` không có body. Lỗi validate mặc định của FastAPI cũng phải đổi sang envelope này.

| Status | Khi nào | Mã lỗi chung |
|---|---|---|
| `200` | Thành công | – |
| `201` | Đã tạo; kèm header `Location` nếu tài nguyên đọc lại được | – |
| `204` | Thành công, không có nội dung trả về | – |
| `400` | JSON hỏng, thiếu `Idempotency-Key`, mã mời hoặc token không hợp lệ | `ERR-COMMON-400` |
| `401` | Chưa đăng nhập hoặc hết phiên | `ERR-COMMON-401` |
| `403` | Sai vai trò, sai CSRF, ngoài phạm vi phụ trách | `ERR-COMMON-403` |
| `404` | Không tồn tại | `ERR-COMMON-404` |
| `409` | Xung đột trạng thái, trùng dữ liệu | `ERR-COMMON-409` |
| `413` / `415` | Tệp quá lớn / sai định dạng | `ERR-COMMON-413` / `ERR-COMMON-415` |
| `422` | Dữ liệu không hợp lệ | `ERR-COMMON-422` |
| `423` | Khóa đăng nhập tạm | `ERR-AUTH-002` |
| `429` | Quá tần suất; kèm header `Retry-After` | `ERR-COMMON-429` |
| `500` / `503` | Lỗi hệ thống / phụ thuộc mất kết nối | `ERR-COMMON-500` / `ERR-COMMON-503` |

Mã lỗi nghiệp vụ nằm ở [07 §4](./07_Screen_Spec_Va_API_Contract.md). Có mã nghiệp vụ thì dùng mã đó, không dùng mã chung.

**403 hay 404:** với tài nguyên trong các cổng `/psychologist`, `/chat`, `/assessments`, `/employee`, "không tồn tại" và "không được phép" trả **cùng một phản hồi 403**, để không dò được ai đang có hồ sơ. Ở cổng `/admin`, tài nguyên không tồn tại trả `404` bình thường.

**Không lưu cache:** mọi phản hồi sau đăng nhập kèm `Cache-Control: no-store`.

### 2.3. Versioning

- Phiên bản nằm trong đường dẫn: `/api/v1`.
- Trong v1 chỉ được **thêm**: endpoint mới, trường trả về mới, trường gửi lên không bắt buộc. Client phải bỏ qua trường lạ trong phản hồi.
- Đổi tên, bỏ trường, đổi kiểu, hoặc thêm trường bắt buộc là thay đổi phá vỡ, phải lên `/api/v2`. Endpoint cũ trả header `Deprecation` và `Sunset` cho tới ngày gỡ.
- Luật này có hiệu lực từ khi frontend đầu tiên dùng API trên môi trường thật. Trước đó (hiện tại) được sửa trực tiếp v1.
- `info.version` trong `openapi.yaml` theo SemVer.

### 2.4. Phân trang, sắp xếp, lọc

| Tham số | Quy tắc |
|---|---|
| `page` | Từ 1, mặc định 1 |
| `limit` | 1–100, mặc định 20 |
| `sort` | Nhiều trường cách nhau bằng dấu phẩy, tiền tố `-` là giảm dần: `sort=-createdAt,fullName`. Mỗi endpoint có danh sách trường cho phép |
| `q` | Tìm gần đúng, không phân biệt hoa thường |
| Lọc | Theo đúng tên trường: `status=ACTIVE&departmentId=...`. Khoảng thời gian dùng `from`, `to` |

Tham số lạ hoặc trường không cho phép trả `422`, không âm thầm bỏ qua. Server luôn thêm `id` vào cuối thứ tự sắp xếp để các trang không trùng hay sót dòng.

### 2.5. Quy ước dữ liệu

- JSON dùng camelCase, enum dùng `UPPER_SNAKE_CASE`, id là UUID.
- Thời điểm là ISO-8601 UTC (`2026-12-13T01:00:00Z`). Ngày, ca làm việc và hạn mức theo ngày tính theo `Asia/Ho_Chi_Minh`.
- Trường không có giá trị trả `null`, không bỏ trường.
- Trường lạ trong body gửi lên trả `422`.

### 2.6. Danh sách kiểm cho một endpoint mới

- [ ] Path là danh từ số nhiều, hoặc kết thúc bằng động từ trong danh sách cho phép.
- [ ] Đã khai báo vai trò; nếu là dữ liệu của một người, service đã kiểm tra quyền sở hữu.
- [ ] `POST` tạo mới có `Idempotency-Key`; chuyển trạng thái gọi lại an toàn.
- [ ] Danh sách có `page`, `limit`, `sort` và `meta`.
- [ ] Đã ghi đủ 4xx và schema trong `openapi.yaml`, không dùng schema chung.
- [ ] Thao tác nhạy cảm có audit trong cùng transaction.
- [ ] Phản hồi không cho người không có quyền suy ra ai đang được hỗ trợ tâm lý.

---

## 3. Hợp đồng API Milestone 1

Cột **Lặp lại**: `K` = cần `Idempotency-Key`; `S` = chuyển trạng thái, gọi lại an toàn; `–` = tự nhiên hoặc không áp dụng. Mọi endpoint sau đăng nhập còn có thể trả `401`, `403`. Schema đầy đủ ở [openapi.yaml](./openapi.yaml).

| Method & path | Quyền | Thành công | Lỗi nghiệp vụ | Lặp lại |
|---|---|---|---|---|
| `GET /public/sos-hotlines` | Khách | 200 | – | – |
| `POST /auth/login` | Khách | 200 | `ERR-AUTH-001`, `002` | – |
| `POST /auth/activate` | Khách | 200 | `ERR-AUTH-003`, `004` | – |
| `POST /auth/forgot-password` | Khách | 200, luôn trung tính | – | – |
| `POST /auth/reset-password` | Khách | 200 | `ERR-AUTH-007` | – |
| `POST /auth/logout` | Đã đăng nhập | 204 | – | S |
| `GET /me` | Đã đăng nhập | 200 | – | – |
| `PATCH /me/contact` | Nhân viên | 200 | – | – |
| `PUT /me/password` | Đã đăng nhập | 204 | `ERR-AUTH-008`, `002` | – |
| `GET /admin/users` · `GET /admin/users/{id}` | Quản trị | 200 | – | – |
| `POST /admin/users` | Quản trị | 201 | `ERR-ADM-001`, `ERR-AUTH-005` | K |
| `PATCH /admin/users/{id}` | Quản trị | 200 | `ERR-ADM-002`, `ERR-AUTH-005` | – |
| `POST /admin/users/{id}/deactivate` | Quản trị | 200 | `ERR-AUTH-006`, `ERR-ADM-003` | S |
| `POST /admin/users/{id}/reactivate` | Quản trị | 200 | `ERR-ADM-002`, `ERR-AUTH-005` | S |
| `POST /admin/users/{id}/unlock` | Quản trị | 200 | – | S |
| `POST /admin/users/{id}/invitations` | Quản trị | 201 | `ERR-ADM-004` | K |
| `PUT /admin/users/{id}/manager-scopes` | Quản trị | 200 | `ERR-ADM-002` | – |
| `POST /admin/user-imports` | Quản trị | 201, kèm lỗi từng dòng | – | K |
| `GET /admin/user-imports/{id}` | Quản trị | 200 | – | – |
| `POST /admin/user-imports/{id}/commit` | Quản trị | 200 | `ERR-ADM-005` | S |
| `POST /admin/handovers` | Quản trị | 201 | `ERR-ADM-006`, `ERR-AUTH-005` | K |
| `GET` · `POST /admin/departments` | Quản trị | 200 · 201 | `ERR-ADM-007` | K (POST) |
| `PATCH /admin/departments/{id}` | Quản trị | 200 | `ERR-ADM-007`, `008` | – |
| `GET` · `POST /admin/department-groups` | Quản trị | 200 · 201 | `ERR-ADM-007` | K (POST) |
| `PATCH /admin/department-groups/{id}` | Quản trị | 200 | `ERR-ADM-007`, `008` | – |
| `GET /admin/system-configs` | Quản trị | 200 | – | – |
| `PUT /admin/system-configs/{key}` | Quản trị | 200 | `ERR-ADM-009` | – |
| `GET` · `POST /admin/sos-hotlines` | Quản trị | 200 · 201 | – | K (POST) |
| `PATCH /admin/sos-hotlines/{id}` | Quản trị | 200 | `ERR-ADM-010` | – |
| `GET /admin/audit-logs` | Quản trị | 200 | – | – |
| `POST /psychologist/employees/{id}/invitations` | Tâm lý viên chính của nhân viên đó | 201 | `ERR-ADM-004` | K |

`GET /healthz` (tiến trình còn sống) và `GET /readyz` (PostgreSQL và Redis sẵn sàng) nằm ngoài `/api/v1`, Nginx không mở ra ngoài.

### 3.1. Luật nghiệp vụ cần làm rõ cho M1

**Vai trò (`D33`)**
- Mỗi tài khoản đúng một vai trò. Ai cần hai vai trò thì có hai tài khoản với hai email khác nhau.
- Chỉ đổi được vai trò khi tài khoản còn `PENDING`.

**Kích hoạt**
- Cấp mã mới thì mọi mã cũ chưa dùng của người đó bị hủy.
- Mã mời được dùng bằng một câu `UPDATE` có điều kiện, nên hai request cùng lúc chỉ một thành công.
- API không bao giờ trả mã mời, kể cả cho Quản trị. Mã chỉ đi qua email công ty.

**Import**
- Tệp tối đa 500 dòng. Tâm lý viên trong tệp phải có tài khoản `ACTIVE` từ trước, nên cần tạo và kích hoạt Tâm lý viên trước khi import nhân viên.
- Kết quả kiểm tra có hiệu lực 30 phút. Lúc `commit` hệ thống kiểm tra lại toàn bộ; có thay đổi làm một dòng không còn hợp lệ thì trả `ERR-ADM-005` và không tạo ai.

**Chuyển giao**
- Chuyển vai chính thì mọi hồ sơ của nhân viên đó, gồm cả hồ sơ đã lưu trữ hoặc đóng băng, chuyển theo.
- Không truyền `employeeIds` thì chuyển toàn bộ, gồm cả nhân viên đã nghỉ. Nếu không, hồ sơ đóng băng của họ sẽ không còn ai xử lý yêu cầu xóa sớm.
- Khi người nhận đang giữ vai còn lại của cùng nhân viên (ví dụ nâng dự phòng lên chính), cần `fallbackPsychologistId` để lấp vai trống. Khi đó **người nhận luôn thành Tâm lý viên chính, người kia thành dự phòng**. Thiếu thì trả `ERR-ADM-006` kèm danh sách nhân viên vướng.

**Khóa và mở lại (`D35`)**
- Tâm lý viên chỉ khóa được khi không còn nhân viên phụ trách và không còn đứng tên hồ sơ nào.
- Không khóa được chính mình hoặc Quản trị `ACTIVE` cuối cùng.
- Mở lại đưa tài khoản về `PENDING`, xóa mật khẩu và đồng thuận cũ, gửi mã mời mới. Hồ sơ `FROZEN_OFFBOARDED` giữ nguyên trạng thái và hạn xóa.

**Nhật ký kiểm toán**
- Mỗi bản ghi thuộc một nhóm: `SECURITY`, `ADMINISTRATION` hoặc `CLINICAL`.
- `GET /admin/audit-logs` **không trả nhóm `CLINICAL`** và không cho biết nhóm đó có bao nhiêu bản ghi. Chỉ riêng dòng "nhân viên A phát sinh SOS" đã lộ người đang gặp khủng hoảng, dù không có nội dung chat.
- Chỉ ghi sự kiện đăng nhập của Tâm lý viên, Quản trị và Quản lý. **Không ghi của nhân viên**, vì giờ đăng nhập cho thấy ai đang dùng công cụ hỗ trợ tâm lý.
- Metadata chỉ nhận các khóa đã khai báo cho từng sự kiện; sửa tài khoản chỉ ghi tên trường, không ghi giá trị.
- Đóng băng hay chuyển giao hồ sơ ghi vào nhóm `CLINICAL`. Phản hồi của `deactivate` và `handovers` không cho biết ai có hồ sơ.
- Sự kiện mới của Milestone 3:
  - Nhóm `CLINICAL` (gắn `case_id`): `SUBMISSION_READ`, `ADVICE_SENT`, `EVALUATION_SAVED`, `APPOINTMENT_SET`, `PLAN_SAVED`, `PRIVATE_NOTES_UPDATED` (không ghi nội dung), `CASE_ARCHIVED`, `CHECKIN_SUBMITTED`, `ASSESSMENT_INVITED`, `ERASURE_EXECUTED` (metadata: kết quả).
  - Nhóm `ADMINISTRATION`: `ERASURE_REQUESTED`, `ERASURE_REASSIGNED`, `DASHBOARD_VIEWED` và `DASHBOARD_EXPORTED` (metadata: phạm vi, kỳ, định dạng; để phát hiện quét liên tục).

**Quản trị đầu tiên**
- Tạo bằng lệnh `python -m app.cli create-admin --email ... --full-name ...` trên máy chủ. Lệnh tạo tài khoản `PENDING` và in mã mời ra màn hình. Không có tài khoản hay mật khẩu mặc định.

---

## 4. Hợp đồng API Milestone 2

Cùng quy ước cột như mục 3. `PUT /assessments/open-answers/{position}` và `GET /psychologist/sos-escalations` là endpoint **mới** so với bản v1.5. Schema đầy đủ ở [openapi.yaml](./openapi.yaml).

| Method & path | Quyền | Thành công | Lỗi nghiệp vụ | Lặp lại |
|---|---|---|---|---|
| `GET /chat/quick-prompts` | Nhân viên | 200 | – | – |
| `GET` · `POST /chat/sessions` | Nhân viên | 200 · 201 | – | K (POST) |
| `GET /chat/sessions/{id}` | Chủ phiên | 200 | – | – |
| `PATCH /chat/sessions/{id}` | Chủ phiên | 200 | `ERR-CHAT-005` | – |
| `DELETE /chat/sessions/{id}` | Chủ phiên | 204 | `ERR-CHAT-003` | – |
| `POST /chat/sessions/{id}/messages` (SSE) | Chủ phiên | 200 `text/event-stream` | `ERR-CHAT-002`, `005`, `006` | K |
| `POST /chat/sessions/{id}/submit` | Chủ phiên | 200 | `ERR-CHAT-006` | S |
| `POST /chat/sessions/{id}/retract` | Chủ phiên | 200 | `ERR-CHAT-004`, `006` | S |
| `PUT /assessments/open-answers/{position}` | Nhân viên | 200 `{sosTriggered, sos?}` | – | – |
| `POST /assessments` | Nhân viên | 201 | – | K |
| `GET /psychologist/sos-escalations` | Tâm lý viên | 200 | – | – |
| `GET /psychologist/sos-escalations/{id}` | Người được định tuyến | 200 | – | – |
| `POST /psychologist/sos-escalations/{id}/accept` | Người được định tuyến | 200 | `ERR-SOS-001` | S |
| `PUT /psychologist/sos-escalations/{id}/outcome` | Người được định tuyến | 200 | `ERR-SOS-001`, `002` | S |
| `GET /admin/sos-escalations` | Quản trị | 200 | – | – |
| `GET` · `POST /admin/banned-keywords` | Quản trị | 200 · 201 | – | K (POST) |
| `PATCH /admin/banned-keywords/{id}` | Quản trị | 200 | `ERR-ADM-011` | – |
| `GET` · `POST /admin/quick-prompts` | Quản trị | 200 · 201 | – | K (POST) |
| `PATCH /admin/quick-prompts/{id}` | Quản trị | 200 | – | – |
| `GET /notifications` | Đã đăng nhập | 200 | – | – |
| `PATCH /notifications/{id}` · `PATCH /notifications/batch` | Đã đăng nhập | 200 | – | – |

Phiên của người khác và phiên không tồn tại trả **cùng một `403`** (không tiết lộ phiên có tồn tại). Mọi phản hồi của cổng nhân viên và Tâm lý viên có `Cache-Control: no-store`.

### 4.1. Luật nghiệp vụ cần làm rõ cho M2

**Gửi tin nhắn (SSE)**
- `Idempotency-Key` của `messages` dùng làm `client_key` trong `ai_chat_messages`, **không** dùng bảng `idempotency_keys`, vì đây là luồng SSE. Gửi lại cùng key: đã có câu trả lời thì phát lại, chưa có thì sinh lại (cách thử lại khi AI lỗi).
- `ai_chat_sessions.reply_expires_at` là khóa "đang trả lời" và tự hết hạn, nên API chết giữa chừng không khóa phiên mãi. Gửi tin khi phiên đang bận: `ERR-CHAT-006`.
- Phiên `SUBMITTED` chỉ đọc (`ERR-CHAT-005`). Phiên `SOS_ESCALATED` vẫn nhắn tiếp được; tin mới hiện cho Tâm lý viên và không gửi thêm email.
- Thứ tự trong một giao dịch ngắn: khóa phiên → lọc Nhóm 1 → kiểm tra trạng thái và số lượt (sau khi lọc, `D42`) → lưu tin nhắn mã hóa. Không giữ kết nối DB trong lúc chờ AI.
- Việc gọi AI chạy ở tác vụ nền tách khỏi kết nối: đóng tab thì câu trả lời vẫn được lưu và SOS vẫn chạy. Tác vụ quét mỗi phút nhặt ca `PENDING_AI_CONFIRM` quá 30 giây.
- Sự kiện SSE: `message_delta`, `message_done`, `sos_triggered`, `sos_confirmation_result`, `reply_failed`.

**Gửi và thu hồi phiên**
- `submit` trên phiên đã `SUBMITTED` hoặc `SOS_ESCALATED` trả `200` (idempotent). `retract` trên `SOS_PENDING_CONFIRM`, `SOS_ESCALATED` hoặc phiên đã đọc trả `ERR-CHAT-004`.
- Thu hồi xóa tóm tắt, xóa thông báo chưa đọc và xóa sự kiện `CHAT_SUBMITTED` gần nhất của cùng nhân viên. Hồ sơ rỗng sau thu hồi vẫn giữ ở `PENDING_REVIEW`.

**Ca SOS**
- Chỉ `outcome` cũng bao hàm tiếp nhận: nếu người khác đã tiếp nhận thì `ERR-SOS-001`; kết luận khác sau khi đã kết luận thì `ERR-SOS-002`; cùng kết luận gọi lại thì `200`.
- Mỗi cấp có đồng hồ X phút làm việc riêng tính từ `level_started_at` (`D44`). Người ở cấp vắng bị bỏ qua; cả hai vắng thì báo Quản trị ngay, kể cả ngoài giờ.
- TLV dự phòng xem ca từ lúc `escalated_at` đến khi ca có kết luận; trước đó nhận `403`. Chuyển giao giữa ca: ca đi theo người mới, gửi cảnh báo lại, đồng hồ tính lại, người cũ mất quyền (`D45`).
- Quản trị chỉ thấy trạng thái, thời gian chờ, tên hai Tâm lý viên. Không có id ca hay id nhân viên. Tên hai Tâm lý viên có thể thu hẹp tập ứng viên theo phân công; đây là đánh đổi để Quản trị biết nhắc ai.
- `LOW_RISK` xóa bản ghi ca, không audit (`D43`). `ai_risk_level` chỉ lưu `HIGH_RISK`, `UNCERTAIN`, `TIMEOUT_FALLBACK`.
- Email SOS có `priority` cao hơn mọi email khác trong `email_outbox` và thử lại với khoảng cách tối đa 5 phút cho tới khi gửi được hoặc ca đã có người nhận.
- Khóa tài khoản nhân viên không dừng ca SOS đang chạy; ca vẫn leo thang đến khi có kết luận.

**Tự đánh giá**
- `PUT /assessments/open-answers/{position}`: không dính Nhóm 1 thì không lưu gì; dính thì lưu nháp mã hóa (tối đa một nháp cho mỗi nhân viên), trả khối SOS và chạy phân loại ở nền.
- `POST /assessments`: có nháp SOS trong 24 giờ thì hoàn tất chính nháp đó, không tạo ca trùng.

**Từ cấm và câu hỏi mẫu**
- Từ cấm đọc thẳng từ DB mỗi tin nhắn (không cache), nên Quản trị sửa là có hiệu lực ngay.
- Tắt hoặc sửa từ Nhóm 1 cần `confirmed: true`, thiếu thì `ERR-ADM-011`; ghi audit nhóm `ADMINISTRATION`.

**Nhật ký kiểm toán (nhóm `CLINICAL`)**
- Gồm: phát sinh ca SOS đã chốt gửi, leo thang, tiếp nhận, kết luận, gửi và thu hồi phiên, nộp bài. Metadata chỉ gồm khóa đã khai báo, bắt buộc `case_id`, không có nội dung chat. `LOW_RISK` không ghi gì.
