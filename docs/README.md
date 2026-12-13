# Bộ Tài liệu Đặc tả Nghiệp vụ & Yêu cầu Hệ thống — WorkWell

Chào mừng đến với kho tài liệu đặc tả chính thức của dự án **WorkWell — Hệ thống Web Đánh giá và Hỗ trợ Chăm sóc Sức khỏe Tâm lý cho Nhân viên Doanh nghiệp**. Bộ tài liệu được xây dựng theo chuẩn Business Analysis (BABOK / IEEE 830 / Agile SRS), sẵn sàng bàn giao cho các nhóm Quản lý dự án (PM), Thiết kế UI/UX, Kỹ sư AI, Lập trình viên (Frontend/Backend) và Kiểm thử (QA).

---

## 1. Kiểm soát Tài liệu (Document Control)

| Thuộc tính | Thông tin |
|---|---|
| **Tên dự án** | WorkWell — Workplace Psychological Support System |
| **Phiên bản** | `v1.6` (D47: frontend Vite + React + TypeScript, SPA tĩnh do Nginx phục vụ; D39–D46: SOS chỉ bằng từ khóa Nhóm 1, SOS trong Tự đánh giá, đồng hồ leo thang theo từng cấp, chuyển giao ca SOS, cấu hình AI ở biến môi trường; kế thừa v1.5 — D31–D38: một vai trò mỗi tài khoản, phạm vi toàn công ty, Tiếp nhận ca SOS, bộ lọc từ cấm phân biệt dấu, kiến trúc backend & quy ước API; kế thừa v1.4 — rà soát tech stack — bỏ MinIO, Vertex AI Zero-Retention, Outbox SOS, cập nhật căn cứ pháp lý) |
| **Ngày lập** | 12/12/2026 |
| **Vai trò biên soạn** | Senior Business Analyst / Solutions Architect |
| **Mô hình triển khai** | Single-Tenant (100–500 nhân sự) · Nginx + Vite/React SPA (TS) + FastAPI (Python) + PostgreSQL + Redis (AOF)/Celery (Outbox) · Google Vertex AI (Gemini, Zero-Retention) |
| **Trạng thái** | Đã khóa toàn bộ yêu cầu, giả định BRD & thiết kế chi tiết hệ thống (sẵn sàng bước sang lập trình) |
| **Tài liệu nguồn đầu vào** | `PPT - Idea Web.pdf`, `WorkWell-prototype-cap-nhat.html`, `TÀI LIỆU ĐẦU VÀO.PDF`, `DANH SÁCH TỪ CẤM.pdf`, `Ý TƯỞNG TRÒ CHƠI.pdf`, `NGÂN HÀNG CÂU LUẬN QUẺ.pdf` (xem [drive.md](./hcmou/drive.md)) |

---

## 2. Danh mục Tài liệu trong Bộ Đặc tả

| Mã | Tên tệp | Nội dung chính | Đối tượng đọc chính |
|---|---|---|---|
| **00** | [mo_ta_so_bo_du_an.md](./mo_ta_so_bo_du_an.md) | Tóm tắt điều hành (Executive Summary), mục tiêu & mô hình 4 vai trò | Lãnh đạo, Stakeholder, Toàn đội |
| **01** | [01_BRD_Tong_Quan_Du_An.md](./01_BRD_Tong_Quan_Du_An.md) | Bối cảnh, mục tiêu nghiệp vụ, phạm vi In/Out-of-Scope, nguyên tắc đạo đức (`BR-01`–`BR-09`), 4 Personas, quy tắc ẩn danh, KPIs, rủi ro đã chấp nhận & câu hỏi còn mở | Stakeholder, PM, BA, Tâm lý viên |
| **02** | [02_Quy_Trinh_Nghiep_Vu_Va_Luong_He_Thong.md](./02_Quy_Trinh_Nghiep_Vu_Va_Luong_He_Thong.md) | 8 quy trình nghiệp vụ End-to-End (kể cả leo thang SOS và xóa sớm), máy trạng thái hồ sơ & sơ đồ tuần tự bằng Mermaid | PM, BA, UI/UX, Dev, QA |
| **03** | [03_SRS_Chuc_Nang_Phan_He_Chinh.md](./03_SRS_Chuc_Nang_Phan_He_Chinh.md) | Đặc tả chức năng chi tiết (`FR-AUTH`, `FR-EMP`, `FR-PSY`, `FR-MGR`, `FR-ADM`, `FR-NOTIF`, `FR-SOS`), Business Rules, Validation & Acceptance Criteria | UI/UX, Frontend, Backend, QA |
| **04** | [04_SRS_Tro_Ly_AI_Va_An_Toan.md](./04_SRS_Tro_Ly_AI_Va_An_Toan.md) | Nguyên tắc đạo đức AI, 4 giới hạn bắt buộc, 5 khung lý thuyết, ngân hàng câu hỏi, 12 câu trắc nghiệm, 9 nhóm từ khóa, bộ lọc từ cấm 5 nhóm & bộ phân loại AI xác nhận ngữ cảnh SOS | Kỹ sư AI, Backend, Tâm lý viên, QA |
| **05** | [05_SRS_Thu_Gian_Va_Tro_Choi.md](./05_SRS_Thu_Gian_Va_Tro_Choi.md) | Đặc tả 3 bài tập thư giãn 1 phút (+ chứng chỉ PNG) và 6 mini-game (*Dear Little Me*, *Blend Your Mood*, *Gieo quẻ*, *Khu vườn bí mật*, *Bản đồ năng lượng*, *Khu vườn nhỏ*) | UI/UX, Frontend, Backend, AI, QA |
| **06** | [06_Mo_Hinh_Du_Lieu_Phan_Quyen_Va_NFR.md](./06_Mo_Hinh_Du_Lieu_Phan_Quyen_Va_NFR.md) | Sơ đồ thực thể ERD (`USER 1-N CASE`), từ điển dữ liệu, ma trận phân quyền RBAC 4 vai trò & tường lửa dữ liệu, Yêu cầu phi chức năng (NFR) | Tech Lead, Backend, Security, DevOps, QA |
| **07** | [07_Screen_Spec_Va_API_Contract.md](./07_Screen_Spec_Va_API_Contract.md) | Sitemap & Danh mục toàn bộ màn hình (`SCR-*`), trạng thái UI, Hợp đồng REST/SSE API cho 4 vai trò & Bảng mã lỗi nghiệp vụ (`ERR-*`) | UI/UX, Frontend, Backend, QA |
| **08** | [08_Thiet_Ke_Kien_Truc_Va_CSDL.md](./08_Thiet_Ke_Kien_Truc_Va_CSDL.md) | Kiến trúc hệ thống (Nginx + Vite/React SPA + FastAPI + Celery + Redis), Docker Compose topology, Schema PostgreSQL/SQLAlchemy 2.0 DDL, AES-256-GCM, SQL *k-anonymity*, Vertex AI Pipeline & Vận hành | Tech Lead, Backend, Frontend, DevOps, Security |
| **09** | [09_OpenAPI_Va_Seed_Data.md](./09_OpenAPI_Va_Seed_Data.md) & [openapi.yaml](./openapi.yaml) | Hợp đồng OpenAPI 3.1 đầy đủ và Đặc tả Seed Data chuẩn hóa từ Drive (5 nhóm từ cấm, 46 câu luận quẻ, 12 câu trắc nghiệm, câu hỏi AI, hotline SOS, mẫu CSV) | Backend, Frontend, AI, QA |
| **10** | [10_Kien_Truc_Backend_Va_Quy_Uoc_API.md](./10_Kien_Truc_Backend_Va_Quy_Uoc_API.md) | Kiến trúc backend (modular monolith, phân lớp, luật phụ thuộc), quy ước API theo 8 nguyên tắc, hợp đồng API Milestone 1 | Backend, Frontend, Tech Lead, QA |

---

## 3. Quy ước Đánh mã Yêu cầu (Requirement ID Convention)

Mọi yêu cầu trong bộ tài liệu đều được gán mã định danh duy nhất để phục vụ truy vết (Traceability) từ phân tích đến kiểm thử:

| Tiền tố | Nhóm yêu cầu | Ví dụ |
|---|---|---|
| `BR-` | Business Rule — Quy tắc nghiệp vụ cốt lõi | `BR-01`, `BR-05` |
| `RK-` | Rủi ro đã chấp nhận (ghi trong BRD mục 8) | `RK-01` |
| `FR-AUTH-` | Chức năng Xác thực, Tài khoản & Đồng thuận | `FR-AUTH-01` |
| `FR-EMP-` | Chức năng Cổng Nhân viên | `FR-EMP-03` |
| `FR-PSY-` | Chức năng Cổng Tâm lý viên | `FR-PSY-05` |
| `FR-MGR-` | Chức năng Cổng Quản lý — Dashboard ẩn danh & xuất báo cáo | `FR-MGR-01` |
| `FR-ADM-` | Chức năng Cổng Quản trị (tài khoản, phân công, cấu hình, giám sát SOS không nội dung, xóa sớm) | `FR-ADM-03` |
| `FR-NOTIF-` | Chức năng Thông báo In-app & Email | `FR-NOTIF-02` |
| `FR-SOS-` | Chức năng Cảnh báo & Hỗ trợ Khẩn cấp (gồm xác nhận AI và leo thang) | `FR-SOS-02` |
| `FR-AI-` | Chức năng & Ràng buộc Trợ lý AI | `FR-AI-04` |
| `FR-RLX-` | Chức năng Bài tập Thư giãn & Chứng chỉ | `FR-RLX-01` |
| `FR-GAME-` | Chức năng 6 Trò chơi Giải trí Tâm lý | `FR-GAME-01` |
| `NFR-` | Yêu cầu Phi chức năng (Bảo mật, Hiệu năng, A11y...) | `NFR-SEC-01` |
| `SCR-` | Mã đặc tả Màn hình giao diện (Screen Specification) | `SCR-EMP-02` |
| `ERR-` | Mã lỗi nghiệp vụ chuẩn hóa trên API | `ERR-SOS-001` |

---

## 4. Bảng Thuật ngữ & Từ viết tắt (Glossary)

| Thuật ngữ | Giải thích trong ngữ cảnh WorkWell |
|---|---|
| **Nhân viên (Employee / EMP)** | Người lao động thuộc doanh nghiệp sử dụng WorkWell để tự vấn tâm lý với AI, làm bài tự đánh giá, theo dõi kế hoạch hỗ trợ và thư giãn. |
| **Tâm lý viên / Chuyên viên tâm lý (Psychologist / PSY)** | **Nhân sự nội bộ** (HR/Wellbeing) được Quản trị gán phụ trách nhóm nhân viên cố định với vai trò **TLV chính**; trực tiếp tiếp nhận báo cáo/chat, đánh giá chuyên môn và đồng hành hỗ trợ. |
| **Tâm lý viên dự phòng (Backup Psychologist)** | Tâm lý viên được gán dự phòng cho mỗi nhân viên; chỉ thấy phiên SOS được định tuyến khi TLV chính chưa tiếp nhận; chỉ có quyền đầy đủ khi Quản trị chuyển giao. |
| **Quản trị (Admin / ADM)** | Vai trò quản trị hệ thống/nhân sự: tài khoản, phân công TLV chính + dự phòng, phòng ban/Khối, cấu hình; **không** xem chat và **không** xem Dashboard. |
| **Quản lý (Manager / MGR)** | Vai trò chỉ xem Dashboard thống kê định lượng ẩn danh trong phạm vi phòng ban, Khối hoặc toàn công ty được gán; không xem danh sách nhân viên; không kiêm tài khoản Nhân viên. |
| **Khối (Department Group)** | Nhóm phòng ban do Quản trị cấu hình để gộp các phòng nhỏ khi tính k-anonymity trên Dashboard. |
| **Phiên chat nội bộ (Private AI Session)** | Cuộc trò chuyện tự vấn giữa Nhân viên và AI ở trạng thái riêng tư; chỉ Nhân viên đó xem/tiếp tục/xóa được *(trừ ngoại lệ an toàn SOS Nhóm 1)*. |
| **Phiên chat đã gửi (Submitted AI Session)** | Cuộc trò chuyện tự vấn AI đã được Nhân viên xác nhận đồng thuận gửi lên cho Tâm lý viên phụ trách *(hoặc được hệ thống tự động gửi theo ngoại lệ an toàn SOS Nhóm 1 sau khi AI xác nhận)*. |
| **Bài tự đánh giá cấu trúc (Structured Assessment)** | Bộ câu hỏi chuẩn hóa gồm 2 câu hỏi mở và 12 câu trắc nghiệm Likert 5 mức (+ 2 lựa chọn đặc biệt) thu thập trải nghiệm công việc 2 tuần gần nhất. |
| **Hồ sơ hỗ trợ (Psychology Case / Episode)** | Hồ sơ theo dõi chuyên môn **độc lập theo từng đợt hỗ trợ** (`USER 1-N CASE`, D18) do Tâm lý viên chính quản lý: tại một thời điểm mỗi nhân viên có tối đa 01 hồ sơ mở; khi đã Lưu trữ (`ARCHIVED`) sẽ đóng cứng chỉ đọc, đợt phát sinh mới tự sinh mã hồ sơ mới độc lập. |
| **Lời khuyên & Nhắn nhủ (Psychologist Advice)** | Phản hồi một chiều (tùy chọn, D17) từ Tâm lý viên gửi lại cho nhân viên sau khi đọc phiên chat AI hoặc bài tự đánh giá — hiển thị trên màn hình *Lịch hẹn và tiến trình* (không phải khung chat 1-1). |
| **Tiếp nhận ca SOS (SOS Acceptance)** | Thao tác của Tâm lý viên để nhận xử lý ca (`ACCEPTED`, D32): dừng đồng hồ leo thang, banner đỏ vẫn giữ. Chỉ mở trang xem thì không tính là tiếp nhận. |
| **Xác nhận kiểm tra SOS (SOS Acknowledgement)** | Thao tác bắt buộc của Tâm lý viên khi xử lý phiên `SOS_ESCALATED` (D19), phân loại thành `CONFIRMED_RISK` (xác nhận nguy cơ thật — đã/đang liên hệ qua SĐT/Email) hoặc `FALSE_POSITIVE` (dương tính giả — tắt cờ đỏ và loại trừ khỏi số liệu SOS thực tế trên Dashboard Quản lý). |
| **Phiếu Đánh giá chuẩn hóa (Standardized Evaluation)** | Biểu mẫu định lượng bắt buộc do Tâm lý viên điền (Nhóm vấn đề, Mức độ hỗ trợ, Trạng thái tiến triển — không chứa văn bản tự do gửi lên Dashboard) dùng để đồng bộ số liệu ẩn danh sang Dashboard của Quản lý. |
| **Ngoại lệ an toàn SOS (SOS Safety Override)** | Cơ chế tạm dừng chat và hiển thị hotline 115 / Đường dây nóng Ngày Mai **ngay** khi khớp từ khóa Nhóm 1 (Tự hại / Nguy cơ an toàn); sau khi **AI xác nhận ngữ cảnh rủi ro cao** mới gửi cảnh báo khẩn kèm toàn bộ đoạn chat phiên đó tới Tâm lý viên chính, leo thang sang dự phòng rồi thông báo **không nội dung** cho Quản trị (đồng hồ tính theo giờ làm việc). |
| **k-Anonymity ($k \ge 5$)** | Quy tắc bảo vệ ẩn danh thống kê áp cho **từng ô** số liệu trên Dashboard Quản lý: ô có dưới k nhân viên hiện "<5" hoặc gộp vào "Khác / Toàn công ty", kèm ẩn bù; lọc phòng ban/Khối chỉ theo Tháng/Quý. |
| **Lưu trữ đóng băng (Frozen Archive / Offboarding Retention)** | Trạng thái hồ sơ khi nhân viên nghỉ việc: khóa đăng nhập, đóng băng toàn bộ dữ liệu hồ sơ và tự động ẩn danh/xóa dữ liệu định danh sau thời hạn cấu hình (mặc định 12 tháng), hoặc sớm hơn theo **yêu cầu xóa sớm** của người nghỉ việc. |
| **Tường lửa Quyền riêng tư (Privacy Firewall)** | Tập hợp các rào cản kiến trúc & phân quyền đảm bảo Quản trị/Quản lý không bao giờ thấy nội dung chat/PII và Tâm lý viên không bao giờ thấy chat riêng tư chưa gửi hoặc hồ sơ của Tâm lý viên khác; không vai trò nào tra ngược được tác giả Khu vườn bí mật. |
