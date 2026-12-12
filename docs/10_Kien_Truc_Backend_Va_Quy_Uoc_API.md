# 10. Kiến trúc Backend & Quy ước API

> **Mã tài liệu:** `WW-DESIGN-10` | **Phiên bản:** `1.5` *(D31–D38)* | **Liên kết:** [← 09. OpenAPI & Seed Data](./09_OpenAPI_Va_Seed_Data.md) · [Mục lục](./README.md) · [openapi.yaml](./openapi.yaml)

Tài liệu này là luật chung cho mọi code backend. Mục 1 nói code được chia thế nào và phần nào được gọi phần nào (`D37`). Mục 2 nói API phải trông và hành xử ra sao (`D38`). Mục 3 là bảng hợp đồng của Milestone 1. Hạ tầng, DDL và thuật toán nằm ở [08](./08_Thiet_Ke_Kien_Truc_Va_CSDL.md).

Khi tài liệu này và `openapi.yaml` khác nhau về đường dẫn hay schema, `openapi.yaml` đúng.

---

## 1. Kiến trúc Backend (`D37`)

Backend là một **modular monolith**: một ứng dụng FastAPI và một Celery worker, dùng chung code, chia theo nghiệp vụ. Không tách microservice, vì quy mô 100–500 nhân viên không cần và tách ra sẽ mất transaction chung giữa nghiệp vụ, audit và email.

### 1.1. Module và tầng phụ thuộc

Module chỉ được gọi module ở **tầng thấp hơn**. Không gọi ngược, không gọi ngang tầng.

```mermaid
flowchart TB
    subgraph T4["Tầng 4"]
        workforce["workforce: nhân sự, import, chuyển giao, /me"]
    end
    subgraph T3["Tầng 3"]
        organization["organization: phòng ban, Khối, phạm vi"]
        cases["cases: hồ sơ tâm lý"]
    end
    subgraph T2["Tầng 2"]
        identity["identity: tài khoản, phiên, mã mời"]
    end
    subgraph T1["Tầng 1"]
        configuration["configuration: cấu hình, hotline"]
        notifications["notifications: thông báo, email outbox"]
    end
    subgraph T0["Tầng 0"]
        audit["audit: nhật ký"]
    end
    core["core: DB, Redis, mã hóa, lỗi, idempotency"]
    T4 --> T3 --> T2 --> T1 --> T0 --> core
```

| Tầng | Module | Sở hữu bảng | Trách nhiệm | Mốc |
|---|---|---|---|---|
| 4 | `workforce` | `user_imports` | Tạo, sửa, import, chuyển giao, khóa, mở lại nhân sự; `/me` | M1 |
| 3 | `organization` | `departments`, `department_groups`, `manager_scopes` | Phòng ban, Khối, phạm vi Quản lý | M1 |
| 3 | `cases` | `psychology_cases` | M1: đóng băng và chuyển giao hồ sơ. M3: toàn bộ vòng đời hồ sơ | M1, M3 |
| 2 | `identity` | `users`, `invite_codes`, `password_reset_tokens` | Đăng nhập, phiên, mã mời, mật khẩu | M1 |
| 1 | `configuration` | `system_configs`, `sos_hotlines`, `quick_prompts` | Cấu hình động, đường dây nóng, câu hỏi mẫu | M1, M2 |
| 1 | `notifications` | `notifications`, `email_outbox` | Ghi thông báo, gửi email | M1, M3 |
| 0 | `audit` | `audit_logs` | Ghi và tra cứu nhật ký | M1 |
| – | `core` | `idempotency_keys` | Kỹ thuật dùng chung, **không chứa nghiệp vụ** | M1 |

Mốc sau thêm module `safety`, `chat`, `assessment` (M2), `support`, `analytics`, `erasure` (M3), `games` (M4). Tầng của chúng được chốt trong plan của mốc đó.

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

**Quản trị đầu tiên**
- Tạo bằng lệnh `python -m app.cli create-admin --email ... --full-name ...` trên máy chủ. Lệnh tạo tài khoản `PENDING` và in mã mời ra màn hình. Không có tài khoản hay mật khẩu mặc định.
