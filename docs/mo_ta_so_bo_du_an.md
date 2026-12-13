# WorkWell — Mô tả Sơ bộ Dự án (Executive Summary)

> **Tên hệ thống:** WorkWell — Nền tảng Web Đánh giá và Hỗ trợ Chăm sóc Sức khỏe Tâm lý cho Nhân viên tại Nơi Làm việc  
> **Phiên bản tài liệu:** 1.6 (Design-Locked Baseline — Single-Tenant · D1–D46)  
> **Trạng thái:** Đã chốt toàn bộ nghiệp vụ, câu hỏi mở BRD & thiết kế kiến trúc kỹ thuật (Vite/React + FastAPI + PostgreSQL)

---

## 1. Tóm tắt Mục tiêu Dự án

**WorkWell** là hệ thống web nội bộ doanh nghiệp ứng dụng trí tuệ nhân tạo (AI) kết hợp chuyên môn của đội ngũ Tâm lý viên doanh nghiệp nhằm:
- Tạo không gian an toàn, kín đáo để **Nhân viên** tự vấn tâm lý cùng Trợ lý AI dựa trên các câu hỏi khai thác tâm lý chuẩn hóa, làm bài tự đánh giá và thư giãn thông qua các bài tập ngắn cùng 6 trò chơi giải trí tâm lý.
- Trao **quyền chủ động bảo mật** cho Nhân viên: mỗi phiên trò chuyện tự vấn với AI có thể được **lưu trữ nội bộ cá nhân** hoặc **chủ động gửi cho Tâm lý viên phụ trách** để nhận hỗ trợ chuyên môn *(kèm ngoại lệ an toàn khẩn cấp: khi phát hiện nguy cơ tự hại Nhóm 1 và AI xác nhận ngữ cảnh rủi ro cao, hệ thống tự gửi phiên cho Tâm lý viên chính)*.
- Hỗ trợ **Tâm lý viên** tiếp nhận cuộc trò chuyện/bài đánh giá của nhóm nhân viên mình phụ trách, nhận diện sớm dấu hiệu bất thường tâm lý, đặt lịch trao đổi, xây dựng kế hoạch hỗ trợ hai chiều, theo dõi tiến trình và ghi nhận phiếu đánh giá phân loại chuẩn hóa.
- Cung cấp cho **Quản lý** bức tranh **thống kê định lượng tổng hợp, ẩn danh 100%** theo phạm vi phòng ban/Khối được gán (Tháng/Quý) (số nhân viên & lượt tự vấn, số lượt gửi Tâm lý viên, phân bổ đánh giá vấn đề tâm lý & tiến triển) để theo dõi sức khỏe tâm lý tổ chức mà **tuyệt đối không xem được nội dung trò chuyện hay danh tính cá nhân**.

---

## 2. Mô hình 4 Vai trò & Tường lửa Quyền riêng tư

| Vai trò | Phạm vi chức năng chính | Giới hạn quyền truy cập dữ liệu |
|---|---|---|
| **1. Nhân viên (Employee)** | Đăng nhập/kích hoạt mã mời; Chat tự vấn AI (lưu nội bộ hoặc gửi Tâm lý viên); Tự đánh giá (2 câu mở + 12 câu trắc nghiệm); Xem lịch hẹn, kế hoạch hỗ trợ & gửi cập nhật tiến trình; Sử dụng 3 bài thư giãn 1 phút (chứng chỉ PNG) & 6 trò chơi giải trí; Truy cập Hỗ trợ khẩn cấp (SOS). | Chỉ xem dữ liệu của chính mình; được xóa vĩnh viễn chat nội bộ; chỉ thu hồi phiên đã gửi trước khi Tâm lý viên đọc *(trừ ca SOS)*; không tự đổi Tâm lý viên chính/dự phòng. |
| **2. Tâm lý viên (Psychologist — nhân sự nội bộ; chính + dự phòng)** | Quản lý hồ sơ độc lập theo từng đợt của nhân viên mình là TLV chính; TLV dự phòng nhận ca SOS leo thang; Tiếp nhận phiên chat AI, xác nhận kiểm tra cảnh báo SOS (`CONFIRMED_RISK`/`FALSE_POSITIVE`) & bài tự đánh giá; Gửi **Lời khuyên & Nhắn nhủ** một chiều; Xem SĐT/Email liên hệ trực tiếp với ca nặng; Ghi nhận **Phiếu Đánh giá & Phân loại chuẩn hóa**; Đặt lịch trao đổi; Lập kế hoạch hỗ trợ hai chiều; Ghi chú chuyên môn; Lưu trữ đóng cứng hồ sơ. | TLV chính chỉ xem hồ sơ nhân viên mình phụ trách; TLV dự phòng chỉ thấy phiên SOS được định tuyến cho mình (đầy đủ chỉ khi Quản trị chuyển giao); không xem được phiên chat lưu nội bộ *(trừ ngoại lệ an toàn SOS Nhóm 1 sau khi AI xác nhận)*; không có khung chat 1-1 trên web. |
| **3. Quản trị (Admin)** | Quản trị tài khoản/phòng ban/Khối (tạo lẻ, Import CSV/Excel, gán TLV chính + dự phòng, phạm vi Quản lý, chuyển giao); cấu hình từ cấm, câu hỏi mẫu, ngân hàng quẻ, lịch email, hạn mức AI, thời gian leo thang SOS, ngưỡng k; tiếp nhận yêu cầu xóa sớm; nhận thông báo **không nội dung** về ca SOS chưa xử lý. | **Tuyệt đối không xem được** nội dung chat, bài tự đánh giá, ghi chú chuyên môn, danh tính ca hỗ trợ; không xem Dashboard; không tra ngược tác giả Khu vườn bí mật; mỗi tài khoản đúng một vai trò. |
| **4. Quản lý (Manager)** | Xem **Dashboard thống kê định lượng ẩn danh** trong phạm vi phòng ban/Khối hoặc toàn công ty được gán (*k-anonymity* theo từng ô, mặc định 5; lọc phòng ban/Khối chỉ Tháng/Quý) & xuất báo cáo PDF/CSV. | Không xem danh sách nhân viên, nội dung chat, bài đánh giá, ghi chú; không có chiều phân tích theo Tâm lý viên; không cấu hình hay tạo tài khoản. |

---

## 3. Bộ Tài liệu Đặc tả Chi tiết

Toàn bộ đặc tả nghiệp vụ và yêu cầu hệ thống chuẩn Business Analyst được tổ chức theo module tại thư mục `docs/`:

1. [README.md](./README.md) — Mục lục điều hướng, kiểm soát phiên bản & bảng thuật ngữ (Glossary).
2. [01_BRD_Tong_Quan_Du_An.md](./01_BRD_Tong_Quan_Du_An.md) — Tài liệu Yêu cầu Nghiệp vụ (BRD), nguyên tắc đạo đức, Personas, KPIs & Lộ trình.
3. [02_Quy_Trinh_Nghiep_Vu_Va_Luong_He_Thong.md](./02_Quy_Trinh_Nghiep_Vu_Va_Luong_He_Thong.md) — Đặc tả 8 quy trình nghiệp vụ End-to-End kèm sơ đồ Mermaid (gồm leo thang SOS và xóa sớm).
4. [03_SRS_Chuc_Nang_Phan_He_Chinh.md](./03_SRS_Chuc_Nang_Phan_He_Chinh.md) — Đặc tả chức năng chi tiết (SRS) cho Xác thực, Cổng Nhân viên, Cổng Tâm lý viên, Cổng Quản lý (Dashboard), Cổng Quản trị, Thông báo & SOS.
5. [04_SRS_Tro_Ly_AI_Va_An_Toan.md](./04_SRS_Tro_Ly_AI_Va_An_Toan.md) — Đặc tả Trợ lý hội thoại AI, 5 khung học thuyết tâm lý, ngân hàng câu hỏi & bộ lọc từ cấm 5 nhóm.
6. [05_SRS_Thu_Gian_Va_Tro_Choi.md](./05_SRS_Thu_Gian_Va_Tro_Choi.md) — Đặc tả 3 bài thư giãn 1 phút (chứng chỉ PNG) và 6 trò chơi giải trí tâm lý (*Dear Little Me*, *Blend Your Mood*, *Gieo quẻ*, *Khu vườn bí mật*, *Bản đồ năng lượng*, *Khu vườn nhỏ*).
7. [06_Mo_Hinh_Du_Lieu_Phan_Quyen_Va_NFR.md](./06_Mo_Hinh_Du_Lieu_Phan_Quyen_Va_NFR.md) — Mô hình dữ liệu khái niệm (ERD), Ma trận phân quyền RBAC & Yêu cầu phi chức năng (NFR).
8. [07_Screen_Spec_Va_API_Contract.md](./07_Screen_Spec_Va_API_Contract.md) — Danh mục màn hình (Sitemap & UI States `SCR-*`), Hợp đồng REST/SSE API & Mã lỗi nghiệp vụ.
9. [08_Thiet_Ke_Kien_Truc_Va_CSDL.md](./08_Thiet_Ke_Kien_Truc_Va_CSDL.md) — Kiến trúc hệ thống (Nginx + Vite/React SPA + FastAPI + Celery + Redis), Docker Compose topology, Schema PostgreSQL/SQLAlchemy DDL, AES-256-GCM, SQL *k-anonymity*, Vertex AI Pipeline & Vận hành.
10. [09_OpenAPI_Va_Seed_Data.md](./09_OpenAPI_Va_Seed_Data.md) & [openapi.yaml](./openapi.yaml) — Đặc tả OpenAPI 3.1 và bộ dữ liệu khởi tạo (Seed Data: 5 nhóm từ cấm, 46 câu luận quẻ, 12 câu trắc nghiệm, mẫu CSV).
11. [10_Kien_Truc_Backend_Va_Quy_Uoc_API.md](./10_Kien_Truc_Backend_Va_Quy_Uoc_API.md) — Kiến trúc backend và quy ước API theo 8 nguyên tắc.
12. [drive.md](./hcmou/drive.md) — Đường dẫn kho tài liệu nguồn gốc trên Google Drive.
