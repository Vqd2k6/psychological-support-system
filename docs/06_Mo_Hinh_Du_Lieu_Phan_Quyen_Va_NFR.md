# 06. Mô hình Dữ liệu, Ma trận Phân quyền & Yêu cầu Phi chức năng (Data Model, RBAC & NFR)

> **Mã tài liệu:** `WW-ARCH-06` | **Phiên bản:** `1.6` *(đã đồng bộ D1–D46: Tech Stack Vite/React SPA (D47) + FastAPI + PostgreSQL/SQLAlchemy + Redis/Celery Outbox + Google Vertex AI Zero-Retention + Retention SOS 24 tháng)* | **Liên kết:** [← 05. SRS Thư giãn & 6 Trò chơi](./05_SRS_Thu_Gian_Va_Tro_Choi.md) · [Mục lục](./README.md) · [07. Screen Spec & API Contract →](./07_Screen_Spec_Va_API_Contract.md) · [08. Kiến trúc & CSDL →](./08_Thiet_Ke_Kien_Truc_Va_CSDL.md)

Tài liệu này mô tả **Mô hình Dữ liệu Khái niệm (ERD)**, **Từ điển thực thể cốt lõi**, **Ma trận Phân quyền RBAC & Tường lửa Quyền riêng tư** và toàn bộ **Yêu cầu Phi chức năng (NFR)** làm nền tảng thiết kế kiến trúc kỹ thuật và kiểm thử bảo mật.

---

## 1. Mô hình Dữ liệu Khái niệm (Conceptual ERD)

### 1.1. Sơ đồ Thực thể — Quan hệ (Core Clinical, Auth & Analytics)

```mermaid
erDiagram
    DEPARTMENT_GROUP ||--o{ DEPARTMENT : "groups"
    DEPARTMENT ||--o{ USER : "contains"
    USER ||--o{ USER : "primary_psychologist"
    USER ||--o{ USER : "backup_psychologist"
    USER ||--o{ MANAGER_SCOPE : "manages_scope"
    DEPARTMENT_GROUP ||--o{ MANAGER_SCOPE : "scoped_to"
    AI_CHAT_SESSION ||--o{ SOS_ESCALATION : "may_escalate"
    USER ||--o{ SOS_ESCALATION : "routed_to"
    USER ||--o{ ERASURE_REQUEST : "requests_erasure"
    USER ||--o{ INVITE_CODE : "receives"
    USER ||--o{ AI_CHAT_SESSION : "owns"
    AI_CHAT_SESSION ||--o{ AI_CHAT_MESSAGE : "has"
    USER ||--o{ ASSESSMENT_SUBMISSION : "submits"
    USER ||--o{ PSYCHOLOGY_CASE : "has_independent_cases"
    PSYCHOLOGY_CASE ||--o{ AI_CHAT_SESSION : "links_submitted"
    PSYCHOLOGY_CASE ||--o{ ASSESSMENT_SUBMISSION : "links_assessment"
    PSYCHOLOGY_CASE ||--o{ PSYCHOLOGIST_ADVICE : "has_advice"
    PSYCHOLOGY_CASE ||--o{ PSYCHOLOGIST_EVALUATION : "has_evaluations"
    PSYCHOLOGY_CASE ||--o{ APPOINTMENT : "has_appointments"
    PSYCHOLOGY_CASE ||--o{ SUPPORT_PLAN : "has_plans"
    SUPPORT_PLAN ||--o{ PROGRESS_CHECKIN : "receives_checkins"
    PSYCHOLOGY_CASE ||--o{ AUDIT_LOG : "records"
    USER ||--o{ NOTIFICATION : "receives"

    DEPARTMENT_GROUP {
        uuid id PK
        string code UK
        string name
        boolean is_active
    }
    DEPARTMENT {
        uuid id PK
        string code UK
        string name
        uuid group_id FK "Khối do Quản trị cấu hình (D16)"
        boolean is_active
    }
    MANAGER_SCOPE {
        uuid id PK
        uuid manager_user_id FK
        enum scope_type "COMPANY_GROUP_DEPARTMENT (D34)"
        uuid department_id FK "Chỉ có khi DEPARTMENT"
        uuid group_id FK "Chỉ có khi GROUP"
    }
    SOS_ESCALATION {
        uuid id PK
        uuid session_id FK "Một trong session_id / assessment_id (D40)"
        uuid assessment_id FK "Nháp hoặc bài tự đánh giá kích hoạt SOS"
        uuid primary_psychologist_id FK
        uuid backup_psychologist_id FK
        enum state "PENDING_AI_CONFIRM_SENT_PRIMARY_ESCALATED_BACKUP_ADMIN_NOTIFIED_ACCEPTED_ACKNOWLEDGED (D43: bỏ DISMISSED)"
        enum review_outcome "NULL_CONFIRMED_RISK_FALSE_POSITIVE"
        enum ai_risk_level "HIGH_RISK_UNCERTAIN_TIMEOUT_FALLBACK"
        timestamp level_started_at "Mốc bắt đầu của cấp hiện tại; đồng hồ tính từ đây (D44)"
        timestamp keyword_matched_at
        timestamp ai_confirmed_at
        timestamp sent_at
        timestamp escalated_at
        timestamp accepted_at "Bấm Tiếp nhận, dừng đồng hồ (D32)"
        timestamp acknowledged_at "Có kết luận, tắt banner đỏ"
    }
    ERASURE_REQUEST {
        uuid id PK
        uuid user_id FK
        enum status "RECEIVED_IN_PROGRESS_COMPLETED_PARTIALLY_RETAINED"
        text legal_retention_note "Do pháp chế xác nhận; không chứa nội dung cá nhân"
        timestamp requested_at
        timestamp completed_at
    }
    USER {
        uuid id PK
        string email UK
        string full_name
        string phone_number "SĐT liên hệ khẩn cho TLV khi ca nặng (D17)"
        string personal_email "Email riêng tùy chọn (D17)"
        string password_hash
        enum role "EMPLOYEE_PSYCHOLOGIST_ADMIN_MANAGER (đúng một vai trò, D33)"
        uuid department_id FK
        uuid primary_psychologist_id FK
        uuid backup_psychologist_id FK
        boolean is_absent "TLV vắng mặt do Quản trị đánh dấu"
        enum status "PENDING_ACTIVE_DEACTIVATED"
        timestamp consent_at
        int failed_login_count
        timestamp locked_until
    }
    INVITE_CODE {
        uuid id PK
        uuid user_id FK
        string code_hash UK
        timestamp expires_at
        boolean is_used
    }
    AI_CHAT_SESSION {
        uuid id PK
        uuid employee_id FK
        uuid case_id FK
        string title
        enum visibility "PRIVATE_SUBMITTED_SOS_PENDING_CONFIRM_SOS_ESCALATED"
        text ai_signal_summary
        timestamp reply_expires_at "Khóa 'AI đang trả lời', tự hết hạn (ERR-CHAT-006)"
        timestamp submitted_at
        timestamp reviewed_at
        timestamp created_at
    }
    AI_CHAT_MESSAGE {
        uuid id PK
        uuid session_id FK
        enum sender "EMPLOYEE_AI"
        text content_encrypted
        string client_key "Idempotency-Key của lượt gửi, chống gửi trùng"
        boolean triggered_sos
        timestamp created_at
    }
    ASSESSMENT_SUBMISSION {
        uuid id PK
        uuid employee_id FK
        uuid case_id FK "NULL khi còn nháp"
        enum status "DRAFT_SUBMITTED (D40)"
        int question_set "Bộ câu hỏi đã trả lời: 1 cũ, 2 hiện hành (D53)"
        json open_answers_encrypted
        text sos_answer_encrypted "Câu mở đã kích hoạt SOS, giữ riêng dù sửa lại"
        json quiz_choices "NULL khi còn nháp"
        int not_ready_count
        boolean triggered_sos
        timestamp submitted_at "NULL khi còn nháp"
        timestamp reviewed_at
    }
    PSYCHOLOGY_CASE {
        uuid id PK
        string case_code UK "Mã hồ sơ độc lập từng đợt (D18)"
        uuid employee_id FK
        uuid psychologist_id FK "TLV chính; TLV dự phòng chỉ có quyền đầy đủ khi Quản trị chuyển giao"
        enum status "PENDING_REVIEW_REVIEWED_SCHEDULED_PLAN_ACTIVE_ARCHIVED_FROZEN"
        text reason_for_contact_encrypted
        text private_notes_encrypted
        timestamp archived_at "Đóng cứng chỉ đọc khi ARCHIVED"
        timestamp purge_scheduled_at
    }
    PSYCHOLOGIST_ADVICE {
        uuid id PK
        uuid case_id FK
        uuid psychologist_id FK
        text content_encrypted "Lời khuyên & nhắn nhủ 1 chiều tới NV (D17)"
        timestamp created_at
    }
    PSYCHOLOGIST_EVALUATION {
        uuid id PK
        uuid case_id FK
        uuid psychologist_id FK
        json issue_category_codes
        enum severity_level "L1_to_L5"
        enum progress_status "NEW_INPROGRESS_IMPROVING_STABILIZED_FOLLOWUP"
        timestamp evaluated_at
    }
    APPOINTMENT {
        uuid id PK
        uuid case_id FK
        timestamp scheduled_at
        text details_encrypted
        timestamp created_at
    }
    SUPPORT_PLAN {
        uuid id PK
        uuid case_id FK
        text goal_encrypted
        text employee_actions_encrypted
        text specialist_support_encrypted
        date review_date
        timestamp updated_at
    }
    PROGRESS_CHECKIN {
        uuid id PK
        uuid plan_id FK
        text progress_note_encrypted
        text barriers_note_encrypted
        timestamp created_at
    }
    NOTIFICATION {
        uuid id PK
        uuid recipient_id FK
        enum channel "IN_APP_EMAIL_DIGEST_EMAIL_IMMEDIATE"
        enum priority "NORMAL_HIGH_SOS_ADMIN_NO_CONTENT"
        string neutral_title
        boolean is_read
        timestamp email_sent_at
    }
    AUDIT_LOG {
        uuid id PK
        uuid case_id FK
        uuid actor_id FK
        enum category "SECURITY_ADMINISTRATION_CLINICAL"
        string action_code
        timestamp created_at
    }
    USER ||--o{ USER_IMPORT : "uploads (ADMIN)"
    USER ||--o{ EMAIL_OUTBOX : "receives"
    USER ||--o{ IDEMPOTENCY_KEY : "sends"
    USER_IMPORT {
        uuid id PK
        uuid created_by FK
        enum status "INVALID_READY_COMMITTED_EXPIRED"
        json errors "Số dòng, cột, mã lỗi; không chép giá trị ô"
        text rows_encrypted "Xóa khi commit hoặc sau 30 phút"
        timestamp expires_at
    }
    EMAIL_OUTBOX {
        uuid id PK
        uuid recipient_user_id FK
        string template_code
        text payload_encrypted "Xóa ngay khi gửi xong"
        enum status "PENDING_SENT_CANCELLED_FAILED"
        timestamp next_attempt_at
    }
    IDEMPOTENCY_KEY {
        uuid user_id PK
        string endpoint PK
        uuid idempotency_key PK
        string request_hash
        text response_body_encrypted
        timestamp created_at "Dọn sau 24 giờ"
    }
```

### 1.2. Sơ đồ Thực thể — Phân hệ Thư giãn, Trò chơi, Cấu hình & Thống kê Ẩn danh

```mermaid
erDiagram
    USER ||--o{ RELAX_CERTIFICATE : "earns"
    USER ||--o{ AI_GENERATION_QUOTA : "tracks_daily_limit"
    USER ||--o{ SECRET_GARDEN_FLOWER : "plants_anonymously"
    SECRET_GARDEN_FLOWER ||--o{ SECRET_GARDEN_REPLY : "receives"
    SECRET_GARDEN_FLOWER ||--o{ SECRET_GARDEN_REPORT : "flagged_by"
    SECRET_GARDEN_FLOWER ||--o{ SECRET_GARDEN_HEART : "liked_by"

    USER ||--o{ REPORT_RESTRICTION : "may_be_restricted"

    REPORT_RESTRICTION {
        uuid id PK
        uuid user_id FK
        timestamp blocked_until "Tự động khóa quyền Báo cáo 7 ngày (D15)"
        string reason_code "Chỉ mã kỹ thuật, không chứa thông tin tác giả bài"
    }
    RELAX_CERTIFICATE {
        uuid id PK
        uuid user_id FK
        enum activity_type "WATER_BREATH_MOVE_SENSES_WRITING"
        date completed_date
    }
    AI_GENERATION_QUOTA {
        uuid id PK
        uuid user_id FK
        date quota_date
        int used_count
    }
    SECRET_GARDEN_FLOWER {
        uuid id PK
        uuid author_id FK
        enum flower_type "5_types"
        string content
        int heart_count
        int report_count
        enum status "VISIBLE_AUTO_HIDDEN_DELETED_BY_AUTHOR"
        timestamp created_at
    }
    SECRET_GARDEN_REPLY {
        uuid id PK
        uuid flower_id FK
        uuid author_id FK
        string content
        int report_count
        enum status "VISIBLE_AUTO_HIDDEN"
        timestamp created_at
    }
    SECRET_GARDEN_REPORT {
        uuid id PK
        uuid target_id FK
        enum target_type "FLOWER_REPLY"
        uuid reporter_id FK
        string reason
        timestamp created_at
    }
    SECRET_GARDEN_HEART {
        uuid flower_id FK
        uuid user_id FK
        timestamp created_at
    }
    ANONYMIZED_STAT_EVENT {
        uuid id PK
        uuid department_id FK "Snapshot phòng ban tại thời điểm phát sinh (D20)"
        uuid group_id FK "Snapshot Khối tại thời điểm phát sinh (D20)"
        string employee_anon_hash "NULL với SOS_KEYWORD_DISMISSED (D43)"
        string case_anon_hash "Phục vụ lấy Phiếu đánh giá mới nhất/hồ sơ trong kỳ (D20)"
        enum event_type "AI_SESSION_SENT_SOS_CONFIRMED_SOS_FALSE_POS_SOS_KEYWORD_DISMISSED_ASSESSMENT_EVAL_GAME"
        json metadata_codes
        date event_date "Chỉ giữ ngày, không giữ giờ phút (so giờ với phiên chat sẽ tìm ra người)"
        bigint seq "Thứ tự ghi; dùng để thu hồi sự kiện CHAT_SUBMITTED gần nhất"
    }
    BANNED_KEYWORD {
        uuid id PK
        int group_number "1_to_5"
        string term "Giữ nguyên dấu"
        boolean match_undiacritized
        string channels "Kênh áp dụng (D31)"
        boolean is_active
    }
    FORTUNE_QUOTE {
        uuid id PK
        int group_number "1_to_4"
        text content
        boolean is_active
    }
    SYSTEM_CONFIG {
        string config_key PK
        string config_value
        timestamp updated_at
    }
```

### 1.3. Giải thích Thiết kế Tách lớp Bảo vệ Quyền riêng tư (Data Separation)
- **`ANONYMIZED_STAT_EVENT` (Tầng Thống kê Định lượng Ẩn danh):**
  - Lưu sự kiện phục vụ Dashboard **Quản lý** tách biệt khỏi dữ liệu nội dung chat/hồ sơ.
  - Dùng `employee_anon_hash` (mã băm một chiều theo chu kỳ kỳ thống kê với salt bí mật không thể dịch ngược về `user_id`) để đếm chính xác **Unique Employees** và kiểm tra **k-anonymity (k cấu hình được, mặc định $\ge 5$) cho TỪNG Ô số liệu** (theo `department_id` / `group_id` × nhóm vấn đề × mức độ) mà **không lưu danh tính nhân viên**, đồng thời bảo toàn số đếm ngay cả khi nhân viên bấm xóa vĩnh viễn (`hard delete`) phiên chat nội bộ, khi hồ sơ bị xóa sạch dữ liệu định danh sau 12 tháng Offboarding hoặc khi người nghỉ việc yêu cầu xóa sớm.
  - **Không có chiều phân tích theo từng Tâm lý viên** trong bất kỳ bảng tổng hợp nào (chặn suy ra danh tính qua khối lượng ca của TLV).
- **`SOS_ESCALATION` (D2, D3, D5, D39–D45):** Quản lý trạng thái ca SOS tách khỏi nội dung chat. Vai trò Quản trị chỉ được đọc các trường **trạng thái, mốc thời gian và tên hai Tâm lý viên** (để nhận thông báo không nội dung), tuyệt đối không join sang `AI_CHAT_MESSAGE`. Mỗi phiên hoặc bài có tối đa một ca **chưa kết luận** (index unique một phần, `D41`). Không có cột đếm email hay đồng hồ cộng dồn: số phút làm việc được tính từ `level_started_at` mỗi lần quét (`D44`). `LOW_RISK` xóa bản ghi ca (`D43`).
- **`ERASURE_REQUEST` (D13):** Quản trị chỉ thấy trạng thái yêu cầu (không thấy nội dung hồ sơ); TLV thực hiện xóa/ẩn danh. Trường `legal_retention_note` chỉ ghi nhận loại dữ liệu được pháp chế xác nhận giữ lại, mặc định rỗng.
- **`SECRET_GARDEN_FLOWER.author_id` / `SECRET_GARDEN_REPLY.author_id` / `SECRET_GARDEN_REPORT.reporter_id` (D9):** Chỉ dùng cho truy vấn nội bộ trả về tab *"Lịch sử hoa đã trồng"* và *"Hộp thư lời đáp"* của chính nhân viên đang đăng nhập, và để chặn báo cáo trùng. API hái hoa/đọc lời đáp **tuyệt đối không bao giờ chọn (SELECT) hoặc trả về `author_id`**. **Không có vai trò nào (kể cả Quản trị, Quản lý, TLV) có API hoặc giao diện tra ngược tác giả/người báo cáo**; truy xuất chỉ qua quy trình ngoài hệ thống khi có yêu cầu của cơ quan chức năng và phải được khai báo trung thực ở màn hình Đồng thuận bảo mật.
- **`REPORT_RESTRICTION` (D15):** Khóa quyền Báo cáo tự động, không phát sinh thông báo/cờ cho bất kỳ vai trò nào.
- **Ảnh *Dear Little Me* gửi nhà cung cấp AI ngoài (D7):** Ảnh chỉ được gửi sau khi nhân viên bấm đồng thuận riêng; việc gọi nhà cung cấp đi qua một **lớp trừu tượng (`ImageGenerationProvider`)** để thay bằng mô hình chạy local ở giai đoạn sau mà không đổi nghiệp vụ.
- **Ảnh *Dear Little Me*:** Không lưu bảng CSDL lâu dài; ảnh upload gốc chỉ xử lý trong RAM; ảnh kết quả lưu mã hóa trong Redis với `EXPIRE 900` (`D29`) nên **TTL tối đa 15 phút** do Redis thực thi.

---

## 2. Ma trận Phân quyền RBAC & Tường lửa Dữ liệu (Access Control Matrix)

Ký hiệu: **C** = Tạo (Create), **R** = Xem (Read), **U** = Sửa (Update), **D** = Xóa (Delete), **✕** = **Cấm tuyệt đối (HTTP 403 Forbidden)**.

| Tài nguyên / Dữ liệu | Nhân viên (`EMPLOYEE`) | Tâm lý viên (`PSYCHOLOGIST`) | Quản trị (`ADMIN`) | Quản lý (`MANAGER`) | Ghi chú & Ràng buộc Tường lửa |
|---|---|---|---|---|---|
| **Phiên Chat AI — Lưu nội bộ (`PRIVATE`)** | **C, R, U, D** *(chỉ của mình; Hard Delete)* | **✕** | **✕** | **✕** | Chỉ chuyển quyền `R` cho TLV nếu nhân viên bấm Gửi hoặc ca SOS được AI xác nhận. |
| **Phiên Chat AI — Đã gửi (`SUBMITTED`)** | **R** *(Thu hồi nếu TLV chưa đọc)* | **R, U** *(đánh dấu đã đọc — chỉ NV mình là TLV chính)* | **✕** | **✕** | Quản trị/Quản lý không bao giờ thấy nội dung hay danh tính. |
| **Phiên Chat AI — SOS chờ xác nhận (`SOS_PENDING_CONFIRM`)** | **R** *(vẫn thấy khối SOS; không thu hồi)* | **✕** *(chưa được gửi)* | **✕** | **✕** | Chỉ hệ thống (AI xác nhận ngữ cảnh) mới đổi sang `SOS_ESCALATED` hoặc trả về `PRIVATE`. Quá 30 giây chưa có kết quả thì tác vụ định kỳ áp dụng `sos_ai_confirm_timeout_action`. |
| **Nháp câu mở Tự đánh giá kích hoạt SOS (`ASSESSMENT_SUBMISSION.status = DRAFT`, `D40`)** | **C, R, U** *(chỉ của mình; xóa khi `LOW_RISK`)* | **R** *(chỉ qua ca SOS được gửi, TLV chính; dự phòng khi đã leo thang)* | **✕** | **✕** | Nộp bài trong 24 giờ thì hoàn tất chính nháp đó, không tạo ca trùng. |
| **Phiên Chat AI — Khẩn cấp (`SOS_ESCALATED`)** | **R** *(không được thu hồi)* | **R, U** *(TLV chính; **TLV dự phòng** chỉ thấy đúng phiên SOS được định tuyến cho mình)* | **✕** | **✕** | Email SOS chỉ chứa liên kết đăng nhập, không có nội dung/tên (D14). |
| **Trạng thái ca SOS & thông báo leo thang (`SOS_ESCALATION`)** | **✕** | **R, U** *(ca của mình; TLV dự phòng chỉ từ lúc leo thang tới mình cho tới khi có kết luận, `D44`; người cũ mất quyền khi chuyển giao, `D45`)* | **R** *(chỉ trạng thái, thời gian chờ và tên hai TLV; không id ca/nhân viên, không nội dung)* | **✕** | Quản trị nhận thông báo "có ca SOS chưa xử lý" khi cả TLV chính và dự phòng chưa tiếp nhận quá X phút giờ làm việc, hoặc ngay khi cả hai cùng vắng. |
| **Bài Tự đánh giá (3 mở + 12 trắc nghiệm)** | **C, R** | **R, U** *(chỉ NV mình là TLV chính)* | **✕** | **✕** | TLV khác không xem được. |
| **Phiếu Đánh giá chuẩn hóa (chi tiết theo NV)** | **✕** | **C, R, U** *(chỉ NV mình là TLV chính)* | **✕** | **✕** *(chỉ số liệu gộp ẩn danh)* | Bắt buộc $\ge 1$ phiếu trước khi lưu trữ hồ sơ. |
| **Lời khuyên & Nhắn nhủ của Tâm lý viên (`PSYCHOLOGIST_ADVICE`, D17)** | **R** *(chỉ của mình, 1 chiều)* | **C, R** *(chỉ NV mình là TLV chính; khóa khi hồ sơ đóng)* | **✕** | **✕** | Không mở chat 1-1 trên web. |
| **SĐT & Email liên hệ khẩn của Nhân viên (D17)** | **R, U** *(cập nhật của chính mình)* | **R** *(chỉ NV mình là TLV chính, hoặc trên ca SOS định tuyến cho TLV dự phòng)* | **C, R, U** *(quản trị nhân sự)* | **✕** | Dùng để TLV chủ động gọi/nhắn ngoài hệ thống với ca nặng; không bao giờ lộ lên Dashboard. |
| **Lịch hẹn & Kế hoạch hỗ trợ 2 chiều** | **R** *(chỉ của mình)* | **C, R, U** *(TLV chính)* | **✕** | **✕** | Đồng bộ real-time giữa TLV và NV. |
| **Cập nhật tiến trình (Check-in)** | **C, R** *(khi có Kế hoạch Active)* | **R** *(TLV chính)* | **✕** | **✕** | Khóa tạo mới khi hồ sơ lưu trữ/đóng băng. |
| **Ghi chú chuyên môn của Tâm lý viên** | **✕** | **C, R, U** *(chỉ của mình)* | **✕** | **✕** | Mã hóa at-rest; chuyển giao chỉ khi Quản trị đổi TLV chính. |
| **Nâng quyền TLV dự phòng lên đầy đủ (chuyển giao)** | **✕** | **✕** | **U** *(đánh dấu TLV chính vắng / chuyển giao)* | **✕** | Mỗi lần nâng quyền ghi `AUDIT_LOG`; Quản trị không nhận thêm quyền xem hồ sơ. |
| **Dashboard Thống kê Định lượng Ẩn danh & Xuất PDF/CSV** | **✕** | **✕** | **✕** | **R** *(chỉ phạm vi phòng ban/Khối/toàn công ty được gán; 100% định lượng; k từng ô)* | Chỉ Tháng/Quý khi lọc phòng ban/Khối; không phân tích theo TLV; chặn trừ chéo kỳ. |
| **Danh sách nhân viên toàn công ty** | **✕** | **R** *(chỉ NV mình phụ trách)* | **C, R, U** *(khóa tài khoản; không xóa cứng khi chưa hết hạn)* | **✕** | Quản lý không thấy danh sách nhân viên. |
| **Tạo tài khoản, Import CSV, Gán TLV chính + dự phòng, Offboarding** | **✕** | **R** *(danh sách NV mình phụ trách; cấp lại mã mời)* | **C, R, U** | **✕** | Nhân viên không thể tự đổi TLV. Mỗi tài khoản đúng một vai trò (D33). Quản trị mở lại được tài khoản đã khóa (D35). |
| **Phân quyền Quản lý theo phòng ban/Khối/toàn công ty (`MANAGER_SCOPE`, D34)** | **✕** | **✕** | **C, R, U, D** | **R** *(phạm vi của mình)* | Ghi Audit Log. |
| **Yêu cầu xóa sớm (`ERASURE_REQUEST`)** | **C, R** *(người đã nghỉ gửi qua kênh được cấp)* | **R, U** *(thực hiện xóa/ẩn danh)* | **R, U** *(tiếp nhận & theo dõi trạng thái; không xem nội dung)* | **✕** | Ngoại lệ giữ lại theo luật do pháp chế xác nhận (D13). |
| **Cấu hình Từ cấm, Câu hỏi AI, Câu Quẻ, Lịch Email, Hạn mức AI, Khối, X phút leo thang, k** | **✕** | **R** *(tham khảo bộ câu hỏi/từ cấm)* | **C, R, U, D** *(cảnh báo 2 bước nếu sửa Nhóm 1)* | **✕** | Mọi thay đổi ghi Audit Log. |
| **Thư giãn 1 phút, Chứng chỉ & 6 Mini-games** | **C, R, U, D** *(cá nhân; Khu vườn bí mật ẩn danh)* | **✕** | **✕** *(chỉ cấu hình)* | **✕** *(chỉ tổng lượt ẩn danh trên Dashboard)* | Tách biệt 100% với hồ sơ tâm lý. |
| **Nhật ký kiểm toán — nhóm `SECURITY`, `ADMINISTRATION`** | **✕** | **✕** | **R** | **✕** | Chỉ thêm mới, không ai sửa hay xóa. |
| **Nhật ký kiểm toán — nhóm `CLINICAL`** *(hồ sơ, gửi chat, SOS)* | **✕** | **R** *(nhật ký của hồ sơ mình phụ trách)* | **✕** | **✕** | Chỉ riêng việc ai có sự kiện này đã lộ người đang được hỗ trợ, dù không có nội dung. |
| **Truy tác giả/người báo cáo Khu vườn bí mật** | **✕** | **✕** | **✕** | **✕** | Không vai trò nào có chức năng này (D9). |

---

## 3. Yêu cầu Phi chức năng (Non-Functional Requirements — NFR)

### 3.1. Bảo mật & Quyền riêng tư (`NFR-SEC`)

| Mã | Yêu cầu chi tiết | Tiêu chuẩn kiểm chứng |
|---|---|---|
| `NFR-SEC-01` | **Mã hóa đường truyền & lưu trữ:** Toàn bộ lưu lượng bắt buộc qua **HTTPS / TLS 1.3**. Dữ liệu nhạy cảm trong CSDL (mọi cột `*_encrypted` ở [08 §3](./08_Thiet_Ke_Kien_Truc_Va_CSDL.md), gồm chat, câu trả lời mở, ghi chú, lời khuyên, lý do liên hệ, kế hoạch, check-in và chi tiết lịch hẹn — `D36`) mã hóa ở tầng ứng dụng hoặc CSDL bằng **AES-256-GCM** kèm quản lý khóa tách biệt (KMS). | Quét SSL Labs đạt hạng A+; kiểm tra trực tiếp bản ghi DB không thấy văn bản rõ của nội dung chat/ghi chú. |
| `NFR-SEC-02` | **Bảo vệ mật khẩu & phiên đăng nhập:** Mật khẩu tối thiểu 12 ký tự, băm bằng **Argon2id** (hoặc PBKDF2-HMAC-SHA256 $\ge 180.000$ vòng kèm salt ngẫu nhiên riêng biệt). Cookie phiên đặt cờ `HttpOnly`, `Secure`, `SameSite=Lax/Strict`. Khóa tạm 15 phút sau 5 lần sai mật khẩu. Idle timeout 30 phút (TLV/Quản trị/Quản lý) và 60 phút (Nhân viên). | Kiểm thử xâm nhập (Pentest) Brute-force & Session Hijacking đạt 100%. |
| `NFR-SEC-03` | **Kiểm soát phân quyền tầng API (Anti-IDOR):** Mọi API truy xuất hồ sơ, phiên chat, bài đánh giá đều bắt buộc xác thực quyền sở hữu (`employee_id == current_user.id` hoặc `primary_psychologist_id == current_user.id`; riêng TLV dự phòng chỉ qua `sos_escalation.backup_psychologist_id == current_user.id` cho đúng phiên SOS được định tuyến) ở tầng server; tuyệt đối không chỉ ẩn trên giao diện. | Automated Security Tests kiểm thử truy cập chéo ID giữa 2 nhân viên, giữa 2 Tâm lý viên, từ TLV dự phòng sang hồ sơ không được định tuyến, và từ Quản trị/Quản lý sang API Chat đều trả `HTTP 403`; phản hồi giống hệt khi hồ sơ không tồn tại. |
| `NFR-SEC-04` | **Tuân thủ *k-Anonymity theo từng ô* & Zero Free-text (D6):** API Dashboard Quản lý kiểm tra cứng ngưỡng k (mặc định 5, không cho đặt dưới 5) trên **từng ô số liệu** (phòng ban/Khối × nhóm vấn đề × mức độ), không chỉ trên quy mô phòng ban; ô $< k$ trả về "<5" hoặc gộp vào "Khác / Toàn công ty" kèm **ẩn bù (complementary suppression)** — ô ẩn bù hiển thị "Ẩn bảo mật" (không phải "<5") — để chặn suy ra bằng phép trừ giữa các ô. Lọc phòng ban/Khối chỉ cho phép kỳ **Tháng/Quý trùng đúng ranh giới tháng/quý dương lịch** (`from`/`to` không tự do); từ chối kỳ Tuần/Tùy chọn ở cấp này. Ô bị ẩn ở kỳ lớn cũng bị ẩn nhất quán ở kỳ con (xem [08 §4.1](./08_Thiet_Ke_Kien_Truc_Va_CSDL.md)). Chặn phép trừ chéo giữa các kỳ chồng lấn (kỳ ngắn lồng trong kỳ dài). Không có chiều phân tích theo TLV. Lược bỏ mọi trường text tự do trong JSON trả về. | Unit/Integration tests với ô có 1, 2, 3, 4 và 5 nhân viên; test truy vấn Quý 3 trừ tuần cuối; test lọc Tuần + phòng ban bị từ chối; test không tồn tại tham số `psychologist_id` trong API Dashboard. |
| `NFR-SEC-05` | **Vòng đời Ảnh Sinh trắc học (*Dear Little Me*, `D7`, `D26`, `D27`):** Ảnh upload gốc **không được lưu** (chỉ xử lý trong RAM của request); ảnh kết quả AI được **mã hóa AES-256-GCM và lưu trong Redis với `EXPIRE 900`** (`D29`) — TTL cứng do Redis thực thi, tối đa **15 phút** (`TTL <= 900s`), không để lộ URL công khai (dùng URL ký HMAC hết hạn $\le 15$ phút gắn với `user_id`, xóa ngay khi tải/hủy). Ảnh chỉ được gửi tới **Google Vertex AI (Gemini) với Zero Data Retention theo `D30` (miễn trừ abuse-monitoring logging, tắt cache lưu đĩa, không bật ghi log request-response), sau khi nhân viên đồng thuận riêng**; gọi qua lớp trừu tượng `ImageGenerationProvider` để chuyển sang mô hình local ở giai đoạn sau. Nhân viên từ chối đồng thuận thì **không phát sinh request** tới nhà cung cấp. Hoàn tất DPIA trước khi bật tính năng trên Production. | Kiểm thử tự động xác nhận ảnh trả `HTTP 404` và khóa `dlm:*` không còn trong Redis sau 900 giây; test từ chối consent -> không có outbound request tới Vertex/Gemini; test không có ảnh upload gốc ở bất kỳ nơi lưu trữ nào. |
| `NFR-SEC-06` | **Offboarding, Retention & Xóa sớm (`D13`, `D25`):** Tác vụ Celery Beat hằng ngày quét các hồ sơ `FROZEN_OFFBOARDED` đã đến mốc `purge_scheduled_at` (mặc định 12 tháng sau khi khóa tài khoản) -> tự động xóa sạch tin nhắn chat, bài tự đánh giá, ghi chú chuyên môn, lời khuyên, lịch hẹn và ẩn danh hóa PII, cùng hoa, lời đáp, tim, báo cáo ở *Khu vườn bí mật*, chứng chỉ thư giãn và bộ đếm lượt tạo ảnh, đồng thời bảo toàn `ANONYMIZED_STAT_EVENT`. **Yêu cầu xóa sớm:** người đã nghỉ việc gửi yêu cầu -> `ERASURE_REQUEST` (`RECEIVED`) -> TLV thực hiện xóa/ẩn danh toàn bộ nội dung chat, bài đánh giá, ghi chú chuyên môn, lời khuyên, lịch hẹn, kế hoạch, phiếu đánh giá; **bắt buộc giữ lại tối thiểu metadata & biên bản xác nhận xử lý ca SOS (`SOS_ESCALATION` + `review_outcome` + mốc thời gian liên hệ, KHÔNG giữ nội dung chat)** trong **`erasure_legal_retention_months = 24` tháng** -> ghi `PARTIALLY_RETAINED` nếu có ca SOS (hoặc `COMPLETED` nếu không có ca SOS); luôn bảo toàn `ANONYMIZED_STAT_EVENT`. | Giả lập mốc 12 tháng và test yêu cầu xóa sớm sau 2 ngày: nội dung chat/bài đánh giá/ghi chú bị xóa sạch, metadata `SOS_ESCALATION` (không nội dung) còn giữ hạn 24 tháng, Dashboard không đổi. |
| `NFR-SEC-07` | **Nhật ký kiểm toán (Immutable Audit Log):** Ghi nhận đầy đủ mọi hành vi nhạy cảm (đồng thuận, đọc báo cáo, kích hoạt/leo thang/xác nhận SOS, nâng quyền TLV dự phòng, chuyển giao TLV, xuất báo cáo Dashboard, thay đổi từ cấm, xử lý yêu cầu xóa sớm) ở chế độ chỉ thêm mới (append-only), lưu tối thiểu 24 tháng. Mỗi bản ghi thuộc một nhóm `SECURITY`, `ADMINISTRATION` hoặc `CLINICAL`; Quản trị không xem được nhóm `CLINICAL`. | Không có API cho phép sửa hoặc xóa bản ghi Audit Log; role DB `ww_app` không UPDATE/DELETE/TRUNCATE được; API Quản trị không trả bản ghi `CLINICAL`. |
| `NFR-SEC-08` | **Nhà cung cấp mô hình ngôn ngữ ngoài (`D8`, `D26`):** Chat AI và SOS Classifier gọi **Google Vertex AI (Gemini)** với cam kết **zero-retention (miễn trừ abuse-monitoring logging, tắt cache lưu đĩa, không bật ghi log request-response, không dùng Grounding Search/Maps, `D30`; không dựa vào tham số `store=false`), không dùng nội dung chat để huấn luyện** — Gemini Developer API (API key) bị cấm trên Production; chỉ gửi nội dung cần thiết cho lượt hội thoại, không gửi `user_id`/email/họ tên; truy cập qua lớp trừu tượng `LLMProvider` để thay thế được. | Rà soát payload outbound xác nhận không chứa định danh; Startup Guard từ chối chạy Production nếu `AI_BACKEND != vertex`, thiếu project/location, location là `global`, còn `GEMINI_API_KEY`, `AI_ZERO_RETENTION_VERIFIED != true`, hoặc `STAT_HMAC_SECRET` là giá trị mẫu; cấu hình AI nằm ở biến môi trường, không ở `system_configs` (`D46`). Ngoại lệ tạm thời khi thử bằng dữ liệu giả: `ALLOW_GEMINI_API_KEY=true` (docs/08 mục 5.1); tiêu chí go-live yêu cầu cờ này tắt. |
| `NFR-SEC-09` | **Không truy ngược Khu vườn bí mật (D9):** Không có endpoint, báo cáo, truy vấn quản trị hay công cụ giao diện nào trả về `author_id` hoặc `reporter_id`; mọi truy xuất ngoài hệ thống theo yêu cầu cơ quan chức năng phải qua quy trình pháp lý riêng và ghi nhận ngoài hệ thống. | Security test: mọi API ở mọi vai trò đều không trả `author_id`/`reporter_id`; review schema API. |
| `NFR-SEC-10` | **Phân tách vai trò (`D33`):** Mỗi tài khoản giữ đúng một vai trò. Ràng buộc ở cả server lẫn CSDL (`users.role`). Chỉ đổi được vai trò khi tài khoản còn `PENDING`. | Test tạo/import tài khoản hai vai trò -> `422`; đổi vai trò tài khoản đã kích hoạt -> `409`. |

### 3.2. Hiệu năng & Khả năng Mở rộng (`NFR-PERF`)

| Mã | Yêu cầu chi tiết | Mục tiêu SLA |
|---|---|---|
| `NFR-PERF-01` | Thời gian tải trang & phản hồi API nghiệp vụ thông thường (95th percentile). | $\le 1.5$ giây tải trang; $\le 400$ ms cho API CRUD |
| `NFR-PERF-02` | Độ trễ phản hồi **Trợ lý Hội thoại AI** (Time-to-First-Token khi bật Streaming). | $\le 2.5$ giây tới token đầu tiên |
| `NFR-PERF-03` | Độ trễ **Bộ lọc Từ cấm 5 nhóm & Kích hoạt SOS** (khớp từ khóa sơ lọc -> hiện khối SOS cho nhân viên; sau đó AI xác nhận ngữ cảnh -> gửi In-app & Email khẩn). | $< 200$ ms chặn tiền xử lý và hiện khối SOS (không chờ AI); AI xác nhận ngữ cảnh $\le 10$ giây; $< 10$ giây từ lúc xác nhận tới khi gửi cảnh báo SOS cho Tâm lý viên; nếu AI xác nhận lỗi/quá hạn $\to$ áp dụng tham số `sos_ai_confirm_timeout_action` (mặc định `SEND_TO_PSYCHOLOGIST`, ưu tiên an toàn) |
| `NFR-PERF-04` | Thời gian xử lý AI tạo ảnh lúc nhỏ trong game *Dear Little Me*. | Mục tiêu $\le 30$ giây (timeout cứng 60 giây kèm thông báo lỗi thân thiện & fallback tải ảnh thủ công) |
| `NFR-PERF-05` | Thời gian tải Dashboard Thống kê Quản lý (kỳ 12 tháng với quy mô mục tiêu 100–500 nhân viên). | $\le 2.0$ giây (sử dụng bảng tổng hợp/index tối ưu) |
| `NFR-PERF-06` | Khả năng chịu tải đồng thời (Concurrency). | Hỗ trợ tối thiểu **100 người dùng đồng thời** ở quy mô mục tiêu 100–500 nhân viên (có thể mở rộng ngang với kiến trúc stateless khi tăng quy mô). |

### 3.3. Khả năng Sử dụng, Giao diện & Truy cập (`NFR-UX`)

| Mã | Yêu cầu chi tiết |
|---|---|
| `NFR-UX-01` | **Thiết kế Thân thiện Tâm lý (Calming UI):** Kế thừa hệ màu pastel dịu mắt từ Prototype (`WorkWell-prototype-cap-nhat.html`: sage green, warm cream, peach, lavender, soft yellow), hỗ trợ đầy đủ **Light Mode & Dark Mode** (tự nhận theo hệ điều hành và cho phép chuyển đổi thủ công). |
| `NFR-UX-02` | **Đa thiết bị (Responsive):** Tương thích hoàn chỉnh Desktop ($\ge 1024\text{px}$), Tablet và Mobile ($\ge 360\text{px}$); các thao tác di động như lắc ống xăm (*Gieo quẻ*) và bấm dầm (*Blend Your Mood*) tối ưu vùng chạm tối thiểu `44 × 44 px`. |
| `NFR-UX-03` | **Chuẩn Trợ năng WCAG 2.1 Level AA:** Điều hướng được hoàn toàn bằng bàn phím (`focus-visible`), hỗ trợ thuộc tính ARIA (`role="alert"`, `role="status"`, `aria-current="page"`), tương phản màu đạt chuẩn $\ge 4.5:1$, tôn trọng `prefers-reduced-motion` cho các hoạt ảnh thở chậm/dầm sinh tố/hoa đung đưa. |
| `NFR-UX-04` | **Ngôn ngữ & Múi giờ:** Giao diện 100% tiếng Việt tự nhiên, không phán xét; toàn bộ thời điểm lịch hẹn, ngày rà soát, hạn mức AI và lịch gửi Email đầu ca chuẩn hóa theo múi giờ Việt Nam (`Asia/Ho_Chi_Minh`, `UTC+7`). |

### 3.4. Vận hành, Tin cậy & Bảo trì (`NFR-OPS`)

| Mã | Yêu cầu chi tiết |
|---|---|
| `NFR-OPS-01` | **Độ sẵn sàng (Availability):** Đạt tối thiểu **99.5%** uptime trong giờ hành chính và khung giờ hỗ trợ; cơ chế dự phòng mượt (graceful degradation) khi API AI bên thứ 3 gặp sự cố (các tính năng hồ sơ, lịch hẹn, bài tự đánh giá, SOS và 5 trò chơi không dùng AI vẫn vận hành bình thường). |
| `NFR-OPS-02` | **Sao lưu & Khôi phục (Backup & DR):** Sao lưu CSDL tự động hằng ngày (mã hóa bản sao lưu), RPO $\le 24$ giờ, RTO $\le 4$ giờ. |
| `NFR-OPS-03` | **Giám sát & Bảo mật Log:** Thu thập log lỗi ứng dụng/hạ tầng nhưng **bắt buộc che/lọc sạch (redaction)** nội dung tin nhắn chat AI, câu trả lời tự đánh giá, ghi chú chuyên môn và ảnh người dùng khỏi mọi hệ thống log giám sát (Sentry/Datadog/CloudWatch). |
