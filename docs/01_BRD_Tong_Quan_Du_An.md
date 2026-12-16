# 01. Tài liệu Yêu cầu Nghiệp vụ (BRD) — Tổng quan Dự án WorkWell

> **Mã tài liệu:** `WW-BRD-01` | **Phiên bản:** `1.6` *(đồng bộ D1–D46 — thêm D39–D46 cho Milestone 2: SOS chỉ bằng từ khóa Nhóm 1, SOS trong Tự đánh giá, đồng hồ leo thang theo từng cấp, cấu hình AI ở biến môi trường; sửa điều kiện Zero-Retention và region Vertex AI)* | **Liên kết:** [Mục lục](./README.md) · [Tiếp theo: Quy trình Nghiệp vụ →](./02_Quy_Trinh_Nghiep_Vu_Va_Luong_He_Thong.md)

---

## 1. Bối cảnh & Bài toán Nghiệp vụ

Trong môi trường doanh nghiệp hiện đại, nhân viên thường xuyên đối mặt với áp lực khối lượng công việc, thay đổi tiến độ gấp, xung đột vai trò, suy giảm động lực hoặc các vấn đề tâm lý cá nhân ảnh hưởng trực tiếp đến sức khỏe tinh thần và hiệu suất làm việc. Tuy nhiên, thực tế triển khai chăm sóc sức khỏe tâm thần tại doanh nghiệp gặp 4 rào cản lớn:

1. **Rào cản tâm lý e ngại chia sẻ:** Nhân viên lo sợ việc bộc lộ khó khăn tâm lý sẽ bị ghi nhận vào hồ sơ nhân sự, ảnh hưởng đánh giá năng lực hoặc dẫn đến bất lợi kỷ luật.
2. **Thiếu kênh tự vấn tức thời, an toàn:** Nhân viên không phải lúc nào cũng sẵn sàng đặt lịch gặp trực tiếp chuyên viên tâm lý ngay từ lần đầu; họ cần một không gian tự vấn nhẹ nhàng với AI để gọi tên cảm xúc trước khi quyết định có nhờ chuyên gia hay không.
3. **Quá tải & thiếu công cụ theo dõi chuẩn hóa cho Tâm lý viên:** Chuyên viên tâm lý doanh nghiệp thiếu một nền tảng tập trung để tiếp nhận thông tin đầu vào trước buổi tham vấn, nhận diện sớm ca nguy cơ tự hại/khủng hoảng, đặt lịch, lập kế hoạch hỗ trợ và theo dõi tiến trình cải thiện.
4. **Điểm mù quản trị ở cấp lãnh đạo:** Quản lý cần nắm được sức khỏe tâm lý chung của tổ chức theo tuần/tháng (mức độ sử dụng kênh hỗ trợ, tỷ lệ cần gặp tâm lý viên, các nhóm vấn đề tâm lý phổ biến để điều chỉnh môi trường làm việc) nhưng **bắt buộc phải tuân thủ bảo mật tuyệt đối**, không xâm phạm quyền riêng tư trò chuyện cá nhân.

**WorkWell** ra đời để giải quyết đồng bộ cả 4 bài toán trên thông qua mô hình kết hợp: **Trợ lý Hội thoại AI có ranh giới đạo đức nghiêm ngặt + Không gian Thư giãn/Mini-game + Quy trình Tham vấn chuyên sâu của Tâm lý viên + Dashboard Thống kê Định lượng Ẩn danh cho Quản lý**.

---

## 2. Mục tiêu Dự án

### 2.1. Mục tiêu Nghiệp vụ (Business Objectives)
- **BO-01 (Phát hiện & hỗ trợ sớm):** Tăng khả năng nhận diện sớm các dấu hiệu căng thẳng, quá tải, suy giảm động lực hoặc nguy cơ an toàn tâm lý ở nhân viên thông qua kênh tự vấn AI 24/7 và cảnh báo khẩn cấp SOS.
- **BO-02 (Bảo vệ niềm tin & quyền riêng tư):** Xây dựng niềm tin tuyệt đối của nhân viên bằng cơ chế Tường lửa Quyền riêng tư (tự quyết định lưu nội bộ hay gửi Tâm lý viên; Quản lý chỉ thấy số liệu định lượng ẩn danh đạt chuẩn *k-anonymity* theo từng ô; Quản trị không xem chat lẫn Dashboard).
- **BO-03 (Chuẩn hóa vận hành tham vấn):** Số hóa toàn trình quy trình hỗ trợ nhân viên của Tâm lý viên (từ tiếp nhận, đánh giá, đặt lịch, lập kế hoạch hai chiều đến theo dõi tiến độ và lưu trữ hồ sơ).
- **BO-04 (Ra quyết định tổ chức dựa trên dữ liệu):** Cung cấp báo cáo định lượng theo tuần/tháng giúp lãnh đạo điều chỉnh khối lượng công việc, chính sách ghi nhận và môi trường làm việc một cách có cơ sở mà không vi phạm đạo đức nhân sự.
- **BO-05 (Chủ động nuôi dưỡng sức khỏe tinh thần):** Khuyến khích nhân viên dành khoảng nghỉ ngắn giảm căng thẳng mỗi ngày thông qua hệ thống bài tập thư giãn 1 phút và 6 trò chơi giải trí tâm lý tích cực.

### 2.2. Chỉ số Đo lường Thành công (KPIs)

| Mã KPI | Chỉ số | Mục tiêu đề xuất (6 tháng đầu sau Go-Live) |
|---|---|---|
| **KPI-01** | Tỷ lệ nhân viên kích hoạt tài khoản & đồng thuận bảo mật | $\ge 70\%$ tổng nhân sự được cấp tài khoản |
| **KPI-02** | Tỷ lệ nhân viên sử dụng hệ thống định kỳ hàng tháng (MAU) | $\ge 35\%$ nhân sự đã kích hoạt (Chat AI hoặc Thư giãn/Game) |
| **KPI-03** | Thời gian phản hồi đầu tiên của Tâm lý viên với ca gửi thường | $\le 24$ giờ làm việc |
| **KPI-04** | Thời gian gửi cảnh báo khẩn SOS tới Tâm lý viên chính sau khi AI xác nhận ngữ cảnh | $< 10$ giây qua In-app & Email tức thì (khối SOS cho nhân viên hiện ngay, không chờ AI) |
| **KPI-05** | Tỷ lệ hồ sơ hỗ trợ có tiến triển cải thiện sau kỳ rà soát | $\ge 65\%$ hồ sơ có Kế hoạch hỗ trợ hoàn tất kỳ rà soát |
| **KPI-06** | Số sự cố rò rỉ dữ liệu trò chuyện/PII sang vai trò Quản trị/Quản lý, hoặc truy ra tác giả Khu vườn bí mật | **Bắt buộc bằng 0** (Zero-tolerance) |
| **KPI-07** | Tỷ lệ ca SOS có ít nhất một Tâm lý viên mở trong giờ làm việc kế tiếp | $100\%$ (theo dõi số ca phải leo thang tới Quản trị) |
| **KPI-08** | Tỷ lệ báo động giả SOS (ca `LOW_RISK` so với ca khớp từ khóa) và số ca `HIGH_RISK` thật bị bỏ sót khi Red-Team | Giảm báo động giả theo thời gian; **bỏ sót ca thật = 0** trong bộ kiểm thử |

---

## 3. 4 Nguyên tắc Đạo đức & Bảo mật Cốt lõi (Ethical & Privacy Charter)

Toàn bộ thiết kế sản phẩm, thuật toán AI và phân quyền kỹ thuật phải tuân thủ nghiêm ngặt 4 nguyên tắc bất biến trích xuất từ tài liệu định hướng nghiệp vụ:

| Mã | Nguyên tắc | Ràng buộc thực thi trên hệ thống |
|---|---|---|
| `BR-01` | **Bảo mật & phân quyền theo mục đích (Privacy-by-Design)** | Dữ liệu cá nhân, lịch sử chat AI và hồ sơ chuyên môn được phân vùng chặt chẽ theo **4 vai trò** (Nhân viên, Tâm lý viên, Quản trị, Quản lý). Phiên chat lưu nội bộ chỉ nhân viên sở hữu thấy được. Chỉ **Quản lý** xem thống kê định lượng đã ẩn danh hóa theo phạm vi được gán, tuân thủ *k-anonymity* theo từng ô ($k \ge 5$); **Quản trị** không xem chat và không xem Dashboard. |
| `BR-02` | **Chỉ thu thập thông tin cần thiết (Data Minimization)** | Không ép buộc nhân viên tiết lộ chuyện riêng tư không liên quan mục tiêu hỗ trợ; nhân viên luôn có quyền bỏ qua câu mở, chọn *"Chưa sẵn sàng trả lời"* ở câu trắc nghiệm, tạm dừng hoặc kết thúc cuộc trò chuyện AI. |
| `BR-03` | **Không sử dụng dữ liệu tâm lý để kỷ luật (Non-Punitive Use)** | Kết quả tự đánh giá, nội dung trò chuyện AI, phiếu phân loại và hồ sơ chuyên môn **tuyệt đối không được dùng** làm căn cứ chấm điểm hiệu suất, xử lý kỷ luật hay đưa ra quyết định bất lợi nhân sự. AI bị cấm đề xuất kỷ luật, sa thải hoặc kết luận nhân viên thiếu trách nhiệm/mất năng lực. |
| `BR-04` | **Hỗ trợ hai chiều & Ưu tiên an toàn sinh mạng** | Kế hoạch hỗ trợ xem xét cả hành động điều chỉnh của nhân viên và trách nhiệm hỗ trợ từ chuyên viên/tổ chức. Minh bạch rằng AI **không thay thế nhà tham vấn và không chẩn đoán bệnh lý**. Khi phát hiện nguy cơ tự hại/đe dọa an toàn nghiêm trọng (Nhóm 1) trong Chat AI, hệ thống ưu tiên an toàn tính mạng bằng **Ngoại lệ an toàn SOS**: hiện ngay hotline 115 / Ngày Mai; sau khi **AI xác nhận ngữ cảnh rủi ro cao** mới gửi toàn bộ phiên cho Tâm lý viên chính (leo thang dự phòng, rồi thông báo không nội dung cho Quản trị) — đã công bố và lấy đồng thuận rõ ràng trước khi sử dụng. |
| `BR-07` | **Tâm lý viên nội bộ & chống xung đột lợi ích (D1)** | Tâm lý viên là nhân sự nội bộ (email công ty). Công ty cam kết: Tâm lý viên không báo cáo nội dung hồ sơ cho quản lý trực tiếp/HR; không dùng dữ liệu để đánh giá nhân sự (`BR-03`); Tâm lý viên có quan hệ báo cáo trực tiếp với nhân viên đang phụ trách phải được đổi phân công. |
| `BR-08` | **Ẩn danh thật của Khu vườn bí mật (D9)** | Không vai trò nào tra ngược được tác giả; ngoại lệ duy nhất là yêu cầu của cơ quan chức năng qua quy trình ngoài hệ thống và phải được khai báo trung thực ở màn hình Đồng thuận. |
| `BR-09` | **Bên xử lý AI bên ngoài (D7, D8)** | Chat AI và Dear Little Me dùng nhà cung cấp AI bên ngoài với điều kiện không lưu/không huấn luyện, không gửi định danh; ảnh khuôn mặt chỉ gửi sau đồng thuận riêng; có đánh giá tác động xử lý dữ liệu cá nhân và lộ trình chuyển sang mô hình nội bộ. |

---

## 4. Phạm vi Dự án (Project Scope)

### 4.1. Trong phạm vi (In-Scope — Release 1.0 · Single-Tenant Enterprise)
1. **Triển khai Single-Tenant & Xác thực doanh nghiệp (D22):** Triển khai riêng cho 01 doanh nghiệp nội bộ (quy mô mục tiêu 100–500 nhân viên); đăng nhập theo 4 vai trò (Email công ty + Mật khẩu $\ge 12$ ký tự); Quản trị tạo lẻ hoặc Import hàng loạt CSV/Excel (bao gồm **Số điện thoại & Email liên hệ riêng tùy chọn** phục vụ liên lạc khẩn ca nặng, D17) kèm gán cứng **Tâm lý viên chính + dự phòng** và phạm vi cho Quản lý; Kích hoạt tài khoản bằng mã mời 1 lần (hạn 72 giờ) kèm màn hình Đồng thuận bảo mật; Khóa tạm chống dò mật khẩu & tự động hết phiên (*idle timeout*).
2. **Trợ lý Hội thoại AI Tự vấn Tâm lý:** Chat tương tác động (Cloud LLM API cam kết Zero Data Retention); mỗi phiên **độc lập ngữ cảnh** (giới hạn an toàn tối đa **50 lượt nhắn/phiên**, D17); vận hành theo 6 nguyên tắc đạo đức, 7 kỹ năng tham vấn, 5 khung lý thuyết (Maslow, Herzberg, SDT, Vroom, JD-R), ngân hàng câu hỏi 5 nhóm, nhận diện 9 nhóm từ khóa, trình tự 6 bước phản hồi; Tùy chọn **Lưu nội bộ cá nhân** (xóa vĩnh viễn bất kỳ lúc nào) hoặc **Gửi cho Tâm lý viên phụ trách** (có xác nhận đồng thuận, thu hồi được trước khi đọc); Cơ chế **Ngoại lệ SOS Nhóm 1** (tạm dừng chat + hiện hotline 115 / Ngày Mai + AI xác nhận ngữ cảnh + tự động gửi cảnh báo khẩn kèm toàn bộ đoạn chat phiên đó tới Tâm lý viên chính — tối đa 1 Email khẩn/cấp nhận/phiên SOS, leo thang tới dự phòng rồi thông báo không nội dung cho Quản trị).
3. **Bộ Tự đánh giá Cấu trúc (Hybrid — Đa đợt, D18):** 2 câu hỏi mở (có thể bỏ qua) + 12 câu trắc nghiệm Likert 5 mức (+ 2 lựa chọn đặc biệt) nộp trực tiếp vào hồ sơ đang mở của Tâm lý viên phụ trách, lưu lịch sử nhiều đợt theo thời gian.
4. **Cổng Nghiệp vụ Tâm lý viên (Hồ sơ độc lập theo từng đợt, D17–D19):** Bảng điều khiển 4 tab + cảnh báo SOS khẩn kèm thao tác **Xác nhận kiểm tra SOS** phân loại `CONFIRMED_RISK` / `FALSE_POSITIVE`; Xem danh sách nhân viên phụ trách kèm **SĐT/Email liên hệ trực tiếp cho ca nặng/nghiêm trọng**; Gửi lời mời làm bài đánh giá; Đọc phiên chat AI (kèm tóm tắt tín hiệu tham khảo) & báo cáo tự đánh giá; Gửi **"Lời khuyên & Nhắn nhủ"** một chiều cho nhân viên (không làm khung chat 1-1); Điền **Phiếu Đánh giá chuẩn hóa** đa mốc thời gian; Đặt lịch trao đổi; Lập kế hoạch hỗ trợ hai chiều; Theo dõi Check-in; Ghi chú chuyên môn bảo mật; Nhật ký tác động; Lưu trữ **đóng cứng vĩnh viễn** hồ sơ (đợt mới tự sinh mã hồ sơ mới độc lập, vẫn xem được tiền sử hồ sơ cũ chỉ đọc).
5. **Cổng Quản lý — Dashboard Thống kê Định lượng Ẩn danh (`FR-MGR`, D6, D16, D20):** Thống kê theo phạm vi phòng ban/Khối được gán (Tháng/Quý; toàn công ty còn có Tuần/Tùy chọn) với song song *Unique Employees* và *Total Sessions*, lượt gửi Tâm lý viên (tách chủ động vs. SOS xác nhận — loại trừ `FALSE_POSITIVE`), phân bổ đánh giá vấn đề tâm lý & xu hướng tiến triển (100% định lượng, không văn bản tự do; lấy **Phiếu đánh giá mới nhất trong kỳ/hồ sơ**; giữ **Snapshot phòng ban/Khối** theo thời điểm phát sinh), *k-anonymity* ($\ge 5$) theo từng ô + ẩn bù + chặn trừ chéo kỳ, không phân tích theo Tâm lý viên, xuất báo cáo PDF/CSV ẩn danh.
5b. **Cổng Quản trị (`FR-ADM`):** Quản trị người dùng, phòng ban & Khối, phạm vi Quản lý, chuyển giao/nâng quyền Tâm lý viên dự phòng, khóa nghỉ việc (Offboarding 12 tháng) và tiếp nhận yêu cầu xóa sớm; nhận thông báo không nội dung về ca SOS chưa xử lý; cấu hình hệ thống (từ cấm, câu hỏi mẫu, ngân hàng quẻ, lịch gửi email, hạn mức AI, thời gian leo thang SOS, ngưỡng k, quy tắc khóa báo cáo, chống spam game).
6. **Hệ thống Thông báo bảo mật:** In-app real-time liên tục; Email công ty nội dung trung tính gom gửi 2 khung giờ đầu ca sáng/chiều; Email gửi tức thì cho cảnh báo SOS khẩn cấp (chỉ chứa link đăng nhập, tối đa 1 email/cấp nhận/phiên SOS) & xác thực tài khoản.
7. **Phân hệ Thư giãn & 6 Trò chơi Giải trí Tâm lý (D7, D9, D12, D15, D21):**
   - 3 hoạt động thư giãn ngắn (*Uống nước*, *Hít thở*, *Vận động nhẹ*; tạm ẩn *Để ý xung quanh* và *Viết tự do*) kèm quản lý & xuất **Chứng chỉ tham gia (PNG)**.
   - 6 trò chơi: *Dear Little Me* (tích hợp AI tạo ảnh lúc nhỏ qua nhà cung cấp bên ngoài có đồng thuận riêng, giới hạn 3 lượt/ngày — **hoàn quota khi lỗi kỹ thuật/timeout**, xóa ảnh server sau tối đa 15 phút), *Blend Your Mood*, *Gieo quẻ Thầy Mèo* (46 câu, cảm biến rung mobile), *Khu vườn bí mật* (lưu DB tương tác ẩn danh toàn công ty, **chống spam 3 hoa/ngày & 10 lời đáp/ngày & tối đa 1 lời đáp/người/hoa**, **tự chọn bông để hái, tối đa 3 bông/ngày, mỗi bông chỉ một người đọc** (D51), **tác giả tự xóa hoa của mình**, kiểm duyệt tự động 100% với bộ lọc 5 nhóm + tự ẩn ngay khi người hái báo cáo + khóa báo cáo bất thường 7 ngày), *Bản đồ năng lượng*, *Khu vườn nhỏ*.

### 4.2. Ngoài phạm vi (Out-of-Scope — Dự kiến Phase 2+)
- Kiến trúc Multi-Tenant SaaS phục vụ nhiều doanh nghiệp khách hàng độc lập trên cùng một hạ tầng (D22).
- Khung chat 1-1 trực tiếp (Direct Messaging) giữa Nhân viên và Tâm lý viên ngay trên web (D17 — giai đoạn 1 dùng *Lời khuyên & Nhắn nhủ* một chiều, *Lịch hẹn*, *Check-in* và liên hệ trực tiếp qua SĐT/Email khi ca nặng).
- Xác thực 2 lớp (2FA/OTP) và Đăng nhập một lần doanh nghiệp (SSO Google Workspace / Microsoft Entra ID).
- Tích hợp gọi Video/Audio trực tuyến ngay trong web (lịch hẹn hiện tại ghi nhận thời gian và hướng dẫn/link phòng họp Google Meet/Teams/Zoom hoặc địa điểm gặp trực tiếp).
- Chẩn đoán lâm sàng, kê đơn thuốc, hồ sơ bệnh án điện tử (EMR) hoặc thay thế bác sĩ tâm thần.
- Kết nối trực tiếp API với hệ thống HRM/Payroll bên ngoài (Giai đoạn 1 đồng bộ nhân sự qua Import CSV/Excel).
- Ứng dụng di động gốc (Native iOS/Android App) — Giai đoạn 1 tối ưu Web Responsive chuẩn Mobile-first (PWA-ready).
- Theo dõi tin nhắn trực tiếp 24/7 (hệ thống công bố rõ miễn trừ trách nhiệm và dẫn chiếu dịch vụ cấp cứu 115 / Đường dây nóng Ngày Mai).

---

## 5. Đặc tả 4 Vai trò Người dùng (User Personas)

### 5.1. Vai trò 1: Nhân viên (`EMPLOYEE`)
- **Chân dung:** Toàn thể cán bộ nhân viên thuộc các phòng ban trong công ty, trình độ công nghệ đa dạng, sử dụng máy tính văn phòng hoặc điện thoại cá nhân trong giờ nghỉ.
- **Nhu cầu cốt lõi:**
  - Có nơi giãi bày áp lực công việc/cảm xúc một cách an toàn, không bị phán xét, có thể giữ riêng cho bản thân hoặc gửi cho Tâm lý viên khi thấy cần giúp đỡ.
  - Theo dõi rõ lịch hẹn trao đổi, kế hoạch hỗ trợ đã thống nhất và dễ dàng cập nhật tiến độ.
  - Có các bài tập thư giãn nhanh 1 phút và mini-game nhẹ nhàng để "đổi không khí" trong giờ làm việc mà không lo bị chấm điểm hay theo dõi.
- **Quyền hạn đặc thù:**
  - Được gán sẵn **1 Tâm lý viên chính và 1 Tâm lý viên dự phòng** cố định (không tự đổi được; chỉ Quản trị chuyển giao khi đổi nhân sự).
  - Toàn quyền xóa vĩnh viễn phiên chat lưu nội bộ; chỉ thu hồi phiên đã gửi trước khi Tâm lý viên mở đọc *(trừ ca SOS tự động gửi)*.

### 5.2. Vai trò 2: Tâm lý viên (`PSYCHOLOGIST`)
- **Chân dung:** **Nhân sự nội bộ** (HR/Wellbeing, có email công ty), là chuyên viên tâm lý doanh nghiệp được đào tạo bài bản về tâm lý tổ chức và đạo đức nghề nghiệp.
- **Nhu cầu cốt lõi:**
  - Tiếp nhận kịp thời (đặc biệt là các ca có cờ SOS khẩn cấp) các cuộc trò chuyện AI và bài tự đánh giá từ đúng nhóm nhân viên mình phụ trách.
  - Nắm nhanh bức tranh vấn đề trước buổi trao đổi 1-1 nhờ toàn văn hội thoại/câu trả lời và bản tóm tắt tín hiệu tham khảo từ AI (nhưng quyền đánh giá cuối cùng thuộc 100% về Tâm lý viên).
  - Quản lý xuyên suốt lịch hẹn, kế hoạch hỗ trợ, hạn rà soát quá hạn, ghi chú chuyên môn riêng tư và phiếu phân loại chuẩn hóa mà không bị spam email trong ngày.
- **Quyền hạn đặc thù:**
  - Với vai trò **chính**: chỉ xem và thao tác trên hồ sơ của nhân viên được Quản trị phân công. Với vai trò **dự phòng**: chỉ thấy phiên SOS được định tuyến cho mình; chỉ có quyền đầy đủ khi Quản trị chuyển giao.
  - Không thấy phiên chat nội bộ chưa gửi của nhân viên *(trừ ngoại lệ an toàn SOS Nhóm 1 sau khi AI xác nhận)*.
  - Thực hiện xóa/ẩn danh dữ liệu khi có yêu cầu xóa sớm của người nghỉ việc.

### 5.3. Vai trò 3: Quản trị (`ADMIN`)
- **Chân dung:** Nhân sự HR Operations / IT được ủy quyền vận hành danh sách nhân sự và cấu hình hệ thống. **Không** phải người xem sức khỏe tâm lý tổ chức (đó là vai trò Quản lý).
- **Nhu cầu cốt lõi:**
  - Dễ dàng khởi tạo nhân sự mới (lẻ hoặc Import CSV/Excel), gán **Tâm lý viên chính + dự phòng**, gán phạm vi cho Quản lý, quản lý phòng ban/Khối, chuyển giao hồ sơ khi đổi Tâm lý viên và khóa tài khoản nhân sự nghỉ việc.
  - Chủ động cập nhật danh mục cấu hình (từ cấm, câu hỏi mẫu, câu luận quẻ, lịch email, hạn mức AI, thời gian leo thang SOS, ngưỡng k) mà không phụ thuộc đội kỹ thuật.
  - Tiếp nhận yêu cầu xóa sớm của người nghỉ việc; nhận **thông báo không nội dung** khi có ca SOS chưa được xử lý.
- **Ràng buộc tường lửa bất biến:**
  - Tuyệt đối không truy cập được bảng/API chứa nội dung chat AI, bài tự đánh giá, ghi chú chuyên môn; không xem Dashboard thống kê; không tra ngược tác giả Khu vườn bí mật.
  - Không thấy các sự kiện tâm lý trong Nhật ký kiểm toán (ai có hồ sơ, ai phát sinh SOS), vì chỉ riêng danh tính đã lộ người đang được hỗ trợ.
  - **Không kiêm vai trò khác** trên cùng một tài khoản (`D33`).

### 5.4. Vai trò 4: Quản lý (`MANAGER`)
- **Chân dung:** Trưởng phòng/Giám đốc khối hoặc Ban lãnh đạo được Quản trị gán phạm vi xem (phòng ban, Khối, hoặc toàn công ty — `D34`). Tài khoản Quản lý **không** dùng được Chat AI, Tự đánh giá hay Game; ai cần cả hai thì có thêm một tài khoản `EMPLOYEE` với email khác (`D33`).
- **Nhu cầu cốt lõi:** Nắm bức tranh định lượng **trong phạm vi phòng ban/Khối của mình** (theo Tháng/Quý): bao nhiêu nhân viên dùng kênh tự vấn AI, bao nhiêu lượt chuyển Tâm lý viên, nhóm vấn đề nổi bật, mức độ hỗ trợ, tỷ lệ cải thiện — để điều chỉnh khối lượng và môi trường làm việc.
- **Ràng buộc tường lửa bất biến:**
  - Chỉ xem **Dashboard định lượng ẩn danh** (k-anonymity theo từng ô, mặc định 5; không văn bản tự do; không phân tích theo Tâm lý viên); **không** xem danh sách nhân viên, nội dung chat, bài đánh giá, ghi chú; **không** có quyền cấu hình hay tạo tài khoản.
  - Chỉ xem số liệu **toàn công ty** khi được gán phạm vi `COMPANY` (`D34`).

---

## 6. Quy tắc Ẩn danh Thống kê & Bộ Phân loại Đánh giá Chuẩn hóa

### 6.1. Quy tắc Bảo vệ Ẩn danh *k-Anonymity* (`BR-05`)
- Mọi chỉ số trên Dashboard của Quản lý phải là **số liệu định lượng tổng hợp** (tuyệt đối không hiển thị văn bản tự do từ hồ sơ cá nhân).
- Ngưỡng **k** mặc định **5** (cấu hình được, không thấp hơn 5). Quy mô triển khai mục tiêu **100–500 nhân viên**; các phòng ban nhỏ được Quản trị gộp thành **Khối**.
- **Áp dụng cho TỪNG Ô số liệu** (phòng ban/Khối × nhóm vấn đề × mức độ × kỳ), không chỉ cho quy mô phòng ban:
  - Ô có **số nhân viên duy nhất $\ge k$**: hiển thị đầy đủ.
  - Ô có **số nhân viên duy nhất $< k$** (nhưng $> 0$): hiển thị **"<5"** hoặc gộp vào **"Khác / Toàn công ty"**, kèm **ẩn bù** để không suy ra bằng phép trừ.
  - Lọc theo phòng ban/Khối **chỉ cho kỳ Tháng/Quý**; chặn phép trừ chéo giữa các kỳ chồng lấn; **không có chiều phân tích theo Tâm lý viên**.
  - Quy tắc tương tự áp dụng cho chức năng **Xuất báo cáo PDF/CSV**.
- **Ví dụ minh họa:** Khối có 8 nhân viên, trong tháng chỉ 1 người được gửi Tâm lý viên với nhóm Burnout mức cao $\to$ Dashboard hiển thị "<5", **không** hiển thị "1".

### 6.2. Bộ Phân loại Đánh giá Chuẩn hóa của Tâm lý viên (`BR-06`)
Để đồng bộ chính xác đánh giá của Tâm lý viên sang Dashboard Quản lý mà không cần truyền văn bản tự do, mọi **Phiếu Đánh giá chuẩn hóa** sử dụng 3 bộ danh mục cố định sau:

1. **Nhóm vấn đề tâm lý / công việc** *(chọn một hoặc nhiều — khớp 100% với `TÀI LIỆU ĐẦU VÀO`)*:
   - `WORKLOAD`: Quá tải & Áp lực thời gian (khối lượng, deadline, tăng ca)
   - `MOTIVATION`: Suy giảm động lực & Ý nghĩa công việc
   - `ROLE_AUTONOMY`: Mơ hồ/Xung đột vai trò & Thiếu quyền chủ động
   - `RECOGNITION_FAIRNESS`: Ghi nhận, Công bằng & Kỳ vọng chưa rõ
   - `RELATIONSHIP_ENV`: Quan hệ đồng nghiệp, Cô lập & An toàn tâm lý môi trường làm việc
   - `FATIGUE_HEALTH`: Mệt mỏi, Cạn kiệt năng lượng, Căng thẳng & Mất ngủ
   - `PERSONAL_EXTERNAL`: Yếu tố ngoài công việc (gia đình, tài chính, biến cố cá nhân)
   - `SAFETY_RISK`: Nguy cơ mất an toàn / Tự hại (Cần can thiệp khẩn)
   - `STABLE_OTHER`: Bình ổn / Nhu cầu tham vấn phát triển chung

2. **Mức độ cần hỗ trợ (Support Severity Level)** *(chọn 1)*:
   - `L1_STABLE`: Ổn định — Không ghi nhận bất thường, duy trì tự chăm sóc.
   - `L2_MILD`: Nhẹ — Có dấu hiệu căng thẳng ban đầu, cần theo dõi định kỳ.
   - `L3_MODERATE`: Trung bình — Ảnh hưởng rõ đến tinh thần/công việc, cần lập Kế hoạch hỗ trợ.
   - `L4_HIGH`: Cao — Dấu hiệu kiệt sức/bất ổn rõ rệt, cần ưu tiên can thiệp & rà soát sát.
   - `L5_CRITICAL`: Khẩn cấp — Có yếu tố nguy cơ an toàn, ưu tiên xử lý tức thời & kết nối chuyển tuyến chuyên khoa.

3. **Trạng thái tiến triển (Progress Status)** *(chọn 1)*:
   - `NEW`: Mới tiếp nhận & đánh giá ban đầu
   - `IN_PROGRESS`: Đang triển khai kế hoạch hỗ trợ
   - `IMPROVING`: Có tiến triển cải thiện tích cực
   - `STABILIZED`: Đã ổn định — Sẵn sàng lưu trữ hồ sơ
   - `NEEDS_FOLLOWUP`: Cần tiếp tục theo dõi / Gia hạn hỗ trợ / Chuyển tuyến

### 6.3. Quy tắc Tính toán Biên cho Dashboard Quản lý (`BR-10`, D20)
1. **Không đếm trùng mức độ hỗ trợ trong cùng kỳ:** Biểu đồ phân bổ *Mức độ cần hỗ trợ (`L1`–`L5`)* và *Trạng thái tiến triển* trong kỳ lọc lấy theo **Phiếu Đánh giá chuẩn hóa mới nhất trong kỳ của mỗi hồ sơ** (hồ sơ cập nhật nhiều đợt trong cùng Tháng/Quý chỉ tính theo phiếu mới nhất cuối kỳ).
2. **Bảo toàn lịch sử phòng ban/Khối (Department Snapshot):** Khi nhân viên điều chuyển phòng ban/Khối, mọi số liệu thống kê phát sinh ở các kỳ trước giữ cố định theo phòng ban/Khối tại thời điểm phát sinh sự kiện.
3. **Mẫu số phiên tự vấn AI & SOS thực tế:**
   - Mẫu số `Total AI Sessions` tính mọi phiên chat có $\ge 1$ tin nhắn của nhân viên (kể cả phiên nội bộ sau đó bị nhân viên xóa vĩnh viễn).
   - Số liệu cảnh báo SOS hiển thị trên Dashboard Quản lý **loại trừ các phiên đã được Tâm lý viên phân loại `FALSE_POSITIVE`** (dương tính giả, D19).

---

## 7. Lộ trình Triển khai Đề xuất (Release Roadmap)

| Giai đoạn | Phạm vi bàn giao chính | Mục tiêu kiểm chứng |
|---|---|---|
| **Milestone 1 — Core Foundation & Privacy Firewall** | Xác thực Email/Mật khẩu, Import CSV gán cứng Tâm lý viên chính + dự phòng, Mã mời 72h + Consent, Hệ thống RBAC & Tường lửa dữ liệu, Phòng ban/Khối/phạm vi Quản lý, Chuyển giao & Khóa/Mở lại tài khoản, Cấu trúc DB cho các phần này & Audit Log. | Đảm bảo phân quyền tuyệt đối và luồng kích hoạt tài khoản hoạt động trơn tru. |
| **Milestone 2 — AI Counselor, Assessment & SOS** | Chat AI theo `TÀI LIỆU ĐẦU VÀO` (Lưu nội bộ / Gửi Tâm lý viên / Thu hồi), Bộ lọc từ khóa phân biệt dấu (Chat và câu mở chỉ áp dụng Nhóm 1, `D31`; SOS chỉ kích hoạt bằng từ khóa, `D39`), Ngoại lệ SOS Nhóm 1 (hiện khối SOS ngay, AI xác nhận ngữ cảnh, tự gửi full chat + Email khẩn chỉ có link, leo thang TLV dự phòng -> thông báo không nội dung cho Quản trị; đồng hồ riêng cho từng cấp, `D44`), Tự đánh giá 2 câu mở (câu mở dính Nhóm 1 chạy SOS ngay, `D40`) + 12 câu trắc nghiệm, danh sách ca SOS và đọc thông báo cho Tâm lý viên (kéo từ M3 lên). | Kiểm thử chặt chẽ AI Guardrails, tỷ lệ phát hiện Nhóm 1 và SLA cảnh báo SOS. |
| **Milestone 3 — Psychologist Portal, Analytics & Notifications** | Cổng Tâm lý viên đầy đủ (4 tab, Phiếu đánh giá chuẩn hóa, Lịch hẹn, Kế hoạch 2 chiều, Check-in, Lưu trữ/Offboarding 12 tháng + xóa sớm), Dashboard Quản lý định lượng ($k \ge 5$ theo từng ô, xuất PDF/CSV), Thông báo In-app & Email đầu ca sáng/chiều. | Kiểm thử tính chính xác thống kê, *k-anonymity* và quy trình hỗ trợ End-to-End. |
| **Milestone 4 — Wellness & 6 Mini-Games** | 3 bài thư giãn 1 phút + Chứng chỉ PNG; *Dear Little Me* (AI sinh ảnh, quota 3/ngày, TTL $\le 15$ phút); *Khu vườn bí mật* (DB ẩn danh, rạn hoa cuộn ngang, hái chọn 3 bông/ngày, tự động ẩn khi người hái báo cáo — D51); *Gieo quẻ* (46 câu + rung mobile); *Blend Your Mood*; *Bản đồ năng lượng*; *Khu vườn nhỏ*. | Nghiệm thu trải nghiệm người dùng, kiểm duyệt game tự động và tối ưu hiệu năng đa thiết bị. |

---

## 8. Rủi ro đã Chấp nhận, Giả định & Câu hỏi Còn mở

### 8.1. Rủi ro đã chấp nhận (có chủ đích)
| Mã | Rủi ro | Biện pháp giảm thiểu |
|---|---|---|
| `RK-01` | Ngoại lệ SOS làm lộ chat riêng tư cho Tâm lý viên nội bộ nếu AI xác nhận sai (báo động giả) hoặc bỏ sót ca thật | AI xác nhận ngữ cảnh, khối SOS luôn hiện ngay, Red-Team ưu tiên recall, công bố trung thực ở màn hình Đồng thuận (D2) |
| `RK-02` | Ngoài giờ làm việc có thể không ai tiếp nhận ca SOS tới đầu ca kế tiếp (đồng hồ leo thang tính theo giờ làm việc) | Email SOS vẫn gửi ngay; khối SOS nêu thời điểm phản hồi và hotline 115/Ngày Mai; không cam kết 24/7 (D3) |
| `RK-03` | Ảnh khuôn mặt (dữ liệu sinh trắc học) và nội dung chat được xử lý bởi nhà cung cấp AI bên ngoài | Zero-retention, đồng thuận riêng, không gửi định danh, đánh giá tác động dữ liệu cá nhân, lộ trình chuyển sang mô hình local (D7, D8) |
| `RK-04` | Khu vườn bí mật: người hái một bông có thể ẩn bông đó bằng một báo cáo (D51), nhiều tài khoản phối hợp có thể ẩn bài của người khác; không khiếu nại; công ty không truy được tác giả quấy rối qua kênh này | Khóa báo cáo bất thường 7 ngày; tác giả thấy bài bị ẩn; chỉ xóa/ẩn bài (D9, D12, D15) |
| `RK-05` | Xóa sớm theo yêu cầu có nguy cơ làm mất chứng cứ pháp lý liên quan xử lý ca SOS | **Đã giải quyết (`D25`):** Bắt buộc giữ lại metadata & biên bản xác nhận xử lý ca SOS (`SOS_ESCALATION`, xóa nội dung chat) trong **24 tháng** (`PARTIALLY_RETAINED`), các dữ liệu tâm lý khác xóa sạch (D13, D25) |
| `RK-06` | Tâm lý viên nội bộ làm giảm niềm tin của nhân viên | Quy tắc chống xung đột lợi ích (`BR-07`), minh bạch phạm vi xem, không dùng dữ liệu cho nhân sự (D1) |
| `RK-07` | SOS chỉ kích hoạt bằng từ khóa Nhóm 1 (`D39`): câu nói vòng về ý định tự hại (vd. *"mình viết thư để lại cho mọi người rồi"*) không chứa từ khóa nên **không tạo cảnh báo SOS** | Prompt vẫn yêu cầu AI nhắc 115 và gợi ý gặp Tâm lý viên khi thấy dấu hiệu nguy cơ (đây không phải lớp bảo vệ chắc chắn); danh sách Nhóm 1 là lưới an toàn duy nhất nên Tâm lý viên phải rà lại trước go-live và được bổ sung liên tục qua trang Quản trị; công bố trung thực ở màn hình Đồng thuận (`D2`, `D40`); bộ đánh giá AI đo tỷ lệ phát hiện Nhóm 1 |

### 8.2. Các Tham số & Quyết định Đã Chốt (Trước đây là Giả định / Câu hỏi mở — Đã khóa ở `v1.3`)

| Mã | Hạng mục | Quyết định đã chốt với Stakeholder |
|---|---|---|
| **`D23`** | **Giờ làm việc, SLA leo thang SOS & Dự phòng AI** | `working_hours` = **Thứ 2 – Thứ 6 (`08:00–12:00` & `13:30–17:30` giờ Việt Nam `UTC+7`)**; mỗi bước leo thang SOS **`X = 30 phút làm việc`**; `sos_ai_confirm_timeout_action` mặc định **`SEND_TO_PSYCHOLOGIST`** (ưu tiên an toàn tính mạng khi `UNCERTAIN` hoặc AI lỗi/timeout). |
| **`D24`** | **Ngưỡng phát hiện lạm dụng báo cáo *Khu vườn bí mật*** | Tự động khóa quyền Báo cáo **7 ngày** (cấu hình được) khi đạt một trong hai ngưỡng: **(a) $\ge 3$ lượt báo cáo nhắm vào các mục của cùng một tác giả trong 24 giờ**, HOẶC **(b) tổng $\ge 5$ lượt báo cáo bất kỳ trong 1 giờ** (vẫn tính các báo cáo hợp lệ trước khi khóa). |
| **`D25`** | **Chính sách giữ lại theo luật khi Yêu cầu Xóa sớm** | `erasure_legal_retention_months = 24`: Xóa sạch toàn bộ nội dung chat, bài tự đánh giá, ghi chú chuyên môn, lời khuyên, lịch hẹn, kế hoạch, phiếu đánh giá. Riêng **metadata & biên bản xác nhận xử lý ca SOS (`SOS_ESCALATION` + kết quả `CONFIRMED_RISK`/`FALSE_POSITIVE` + mốc thời gian liên hệ, không giữ nội dung chat)** bắt buộc giữ lại **24 tháng** (`PARTIALLY_RETAINED` nếu có ca SOS; `COMPLETED` nếu không có ca SOS). |
| **`D26`** | **Nhà cung cấp AI chính thức & Cam kết Zero-Retention** *(làm rõ bởi `D30`)* | Chốt sử dụng **Google Gemini qua Vertex AI** làm nhà cung cấp mặc định cho cả 3 năng lực (Chat AI, SOS Classifier, Image Generation *Dear Little Me*), bọc qua 2 Adapter `LLMProvider` và `ImageGenerationProvider`. Cam kết **No Model Training + Zero Data Retention** chỉ được coi là đạt khi thỏa các điều kiện tại `D30`. |
| **`D27`** | **Kiến trúc & Tech Stack Chính thức** *(điều chỉnh bởi `D29`)* | Giao tiếp Same-Origin qua **Nginx Reverse Proxy**; Frontend **Vite + React + TypeScript + Tailwind CSS**, SPA tĩnh do Nginx phục vụ *(điều chỉnh bởi `D47`)*; Backend **Python FastAPI (Async) + SQLAlchemy 2.0 + Alembic**; **PostgreSQL + Redis (AOF) + Celery Worker/Beat (có Outbox)**; **SMTP** (+ Mailpit dev). Ảnh tạm lưu trong Redis theo `D29` (không dùng MinIO). Bảng phiên bản nền: xem [08 §1.3](./08_Thiet_Ke_Kien_Truc_Va_CSDL.md). |
| **`D29`** | **Lưu trữ ảnh tạm *Dear Little Me* — bỏ MinIO** | MinIO Community Edition đã ngừng phát hành bản dựng sẵn (10/2025) và vào chế độ bảo trì (12/2025); lifecycle S3/MinIO chỉ theo ngày nên không bảo đảm TTL 15 phút. **Quyết định:** ảnh kết quả (đã mã hóa) lưu trong Redis `EXPIRE 900`, tải qua URL ký HMAC $\le$ 15 phút gắn `user_id`, xóa ngay khi tải/hủy; ảnh upload gốc không lưu. TTL cứng do Redis thực thi. |
| **`D30`** | **Điều kiện Zero Data Retention với Google** | Gemini Developer API (kể cả gói trả phí) vẫn lưu log để chống lạm dụng ⇒ **không** đủ cho Production. Production dùng **Vertex AI**, không dùng tính năng buộc lưu dữ liệu (vd. Grounding with Google Search/Maps), tắt cache lưu đĩa cho project (`cacheConfig` với `disableCache: true`), không bật ghi log request-response, có **văn bản miễn trừ abuse-monitoring logging** (hoặc tài khoản invoiced billing), region đã qua đánh giá chuyển dữ liệu. *Đính chính ở `v1.6` (`D46`):* tham số `store=false` chỉ được tài liệu Google nêu cho Interactions API, không phải cho `generateContent` mà hệ thống dùng, và region `asia-southeast1` không còn là ưu tiên vì gói trả theo lượng dùng chỉ có `global`, `us`, `eu` (Singapore cần mua công suất cố định). Gemini Developer API chỉ dùng dev/staging với dữ liệu giả. Tên model và region là **biến môi trường**, không nằm trong `system_configs` (`D46`). |
| **`D31`** | **Phạm vi bộ lọc từ cấm & cách so khớp** | Chat AI và câu mở Tự đánh giá **chỉ lọc Nhóm 1** (để kích hoạt SOS). **Nhóm 2–5 chỉ chặn ở *Khu vườn bí mật***, vì nhân viên cần kể được chuyện bị bạo hành, bị xúc phạm hay nợ nần mà không bị chặn. So khớp **phân biệt dấu tiếng Việt** (xem [04 §6.1](./04_SRS_Tro_Ly_AI_Va_An_Toan.md)). |
| **`D32`** | **Tiếp nhận ca SOS** | Đồng hồ leo thang dừng khi Tâm lý viên bấm **"Tiếp nhận"** (`ACCEPTED`). Chỉ mở trang xem thì **không** dừng. Banner đỏ giữ tới khi có kết luận `CONFIRMED_RISK` hoặc `FALSE_POSITIVE` (`ACKNOWLEDGED`). |
| **`D33`** | **Mỗi tài khoản đúng một vai trò** *(thay quy tắc ghép vai trò của `D11`)* | Không còn tổ hợp `EMPLOYEE` + `MANAGER`. Ai cần hai vai trò thì có hai tài khoản với hai email khác nhau. Chỉ đổi được vai trò khi tài khoản còn `PENDING`. |
| **`D34`** | **Phạm vi `COMPANY` cho Quản lý** | `MANAGER_SCOPE` có ba loại: `COMPANY`, `GROUP`, `DEPARTMENT`. Chỉ người được gán `COMPANY` mới xem số liệu toàn công ty. |
| **`D35`** | **Nhân viên quay lại làm việc** | Quản trị mở lại tài khoản cũ: về `PENDING`, mã mời mới, gán lại Tâm lý viên, đồng thuận lại. Hồ sơ cũ **vẫn đóng băng** và bị xóa đúng hạn 12 tháng. |
| **`D36`** | **Mã hóa thêm các cột nhạy cảm** | Ngoài các cột đã có, mã hóa cả lý do liên hệ, nội dung kế hoạch hỗ trợ, cập nhật tiến trình và chi tiết lịch hẹn. |
| **`D37`** | **Kiến trúc backend** | Modular monolith, phân lớp trong từng module, ranh giới được kiểm tra tự động. Chi tiết: [10 §1](./10_Kien_Truc_Backend_Va_Quy_Uoc_API.md). |
| **`D38`** | **Quy ước thiết kế API** | Theo 8 nguyên tắc; giữ tiền tố theo vai trò (`/admin`, `/psychologist`, `/manager`). Chi tiết: [10 §2](./10_Kien_Truc_Backend_Va_Quy_Uoc_API.md). |
| **`D39`** | **SOS trong chat chỉ kích hoạt bằng từ khóa Nhóm 1** | Không có bước AI tự dò câu nói vòng để mở ca SOS. AI chỉ có vai trò **xác nhận ngữ cảnh** sau khi từ khóa Nhóm 1 khớp (`HIGH_RISK`/`LOW_RISK`/`UNCERTAIN`). Hệ quả được chấp nhận ở `RK-07`. |
| **`D40`** | **SOS trong câu mở của Tự đánh giá** | Câu mở dính Nhóm 1 thì chạy quy trình SOS ngay, **kể cả khi nhân viên chưa bấm Nộp bài**: lưu nháp mã hóa, hiện khối SOS, AI xác nhận ngữ cảnh. `LOW_RISK` thì xóa câu nháp. Câu cam kết ở màn hình Đồng thuận và màn hình giới thiệu bài được sửa tương ứng (xem [03 FR-AUTH-02](./03_SRS_Chuc_Nang_Phan_He_Chinh.md)). |
| **`D41`** | **Ca đã kết luận mà phiên lại dính Nhóm 1** | Tạo **ca SOS mới** (chỉ có tối đa một ca *chưa kết luận* cho mỗi phiên hoặc bài). Nguy cơ thật xuất hiện sau một lần báo nhầm không bị bỏ qua. |
| **`D42`** | **Thứ tự lọc và giới hạn lượt** | Lọc Nhóm 1 chạy **trước** giới hạn 50 lượt: tin nhắn thứ 51 chứa từ khóa Nhóm 1 vẫn kích hoạt SOS thay vì bị từ chối. |
| **`D43`** | **`LOW_RISK` không để lại dấu vết** | Khi Tâm lý viên hoặc AI kết luận `LOW_RISK` ở bước xác nhận ngữ cảnh: **xóa bản ghi ca**, đặt lại cờ `triggered_sos` của phiên, chỉ tăng bộ đếm ẩn danh `SOS_KEYWORD_DISMISSED` (không có mã băm nhân viên/phòng ban, không ghi Audit). Bỏ trạng thái `DISMISSED` và cột `matched_group_codes`. Lưu lại thì hệ thống tự duy trì danh sách người từng bị nghi có nguy cơ. |
| **`D44`** | **Đồng hồ leo thang theo từng cấp** | Mỗi cấp (chính → dự phòng → Quản trị) có đồng hồ `X` phút làm việc **riêng**, tính từ mốc bắt đầu của cấp đó (`level_started_at`). Người ở cấp đang vắng (`is_absent`) bị bỏ qua; nếu cả hai Tâm lý viên cùng vắng thì báo Quản trị ngay, kể cả ngoài giờ. |
| **`D45`** | **Chuyển giao Tâm lý viên giữa lúc có ca SOS** | Ca SOS chưa kết luận đi theo Tâm lý viên mới: gửi cảnh báo lại, tính lại đồng hồ; người cũ mất quyền xem. Không khóa được tài khoản Tâm lý viên còn ca chưa kết luận. |
| **`D46`** | **Cấu hình AI ở biến môi trường** | `AI_BACKEND`, `GEMINI_API_KEY`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `AI_ZERO_RETENTION_VERIFIED`, tên model và `STAT_HMAC_SECRET` nằm trong biến môi trường, **không** ở `system_configs` (bỏ khóa `ai_backend`, tránh hai nguồn mâu thuẫn). Production từ chối khởi động khi: backend không phải `vertex`, còn khóa Gemini API, thiếu project/location, location là `global`, chưa có `AI_ZERO_RETENTION_VERIFIED=true`, hoặc `STAT_HMAC_SECRET` là giá trị mẫu. Chat và phân loại SOS dùng `gemini-3.8-flash` (mức suy luận `low`); tóm tắt dùng `gemini-3.5-flash-lite`. *Ngoại lệ tạm thời trong giai đoạn thử (chỉ dữ liệu giả):* đặt `ALLOW_GEMINI_API_KEY=true` thì staging và production được dùng `gemini_api`; phải tắt trước go-live. |
| **`D47`** | **Frontend Vite + React (SPA tĩnh)** | Frontend viết bằng **Vite + React + TypeScript + Tailwind CSS**, thay Next.js trong `D27`. `vite build` ra file tĩnh, **Nginx phục vụ trực tiếp** (fallback về `index.html`), không có container Node lúc chạy. Định tuyến bằng **React Router** (data router; loader gọi `GET /api/v1/me` để chặn cổng theo vai trò). Kiểu dữ liệu sinh từ `docs/openapi.yaml` bằng **openapi-typescript**, gọi qua **openapi-fetch** (một middleware gắn `X-CSRF-Token` và `Idempotency-Key`), cache bằng **TanStack Query**. Lý do: ứng dụng nội bộ sau đăng nhập, không cần SEO hay render phía server; bỏ được việc chuyển tiếp cookie `ww_session` từ server và một service phải vận hành. Same-Origin, cookie `HttpOnly` và CSRF giữ nguyên; CSP đặt được `script-src 'self'` vì không có script inline do server sinh. |
| **`D48`** | **Báo cáo lời đáp ở Khu vườn bí mật** | Lời đáp chỉ tác giả bông hoa thấy, nên không bao giờ đủ 3 người báo cáo. Vì vậy **một báo cáo của người nhận là lời đáp chuyển `AUTO_HIDDEN`**, và người gửi thấy nhãn *"Bài này đã bị ẩn khỏi khu vườn chung"* trong hộp thư Đã gửi (D12). Bông hoa vẫn cần 3 người khác nhau (D51 đổi thành một báo cáo của người hái). Báo cáo lời đáp vẫn tính vào ngưỡng khóa báo cáo 7 ngày (D24). Chốt ngày 2026-12-15. |
| **`D49`** | **Kỳ Tuần và Tùy chọn của Dashboard chỉ có số sử dụng** | Kỳ Tuần và khoảng ngày tùy chọn chồng lấn nhau, nên trừ hai kỳ lệch một ngày có thể chỉ ra một người. Vì vậy ở phạm vi Toàn công ty, hai loại kỳ này **chỉ hiện số sử dụng** (nhân viên dùng AI, độ phủ, tổng phiên, thư giãn, trò chơi, so sánh kỳ trước). Số về hỗ trợ tâm lý (phiên gửi, ca SOS, tự đánh giá, người gửi, tỷ lệ chuyển gửi, kế hoạch) và ba dãy phân bổ chỉ xem theo **Tháng hoặc Quý**, kể cả trong tệp xuất (`sensitiveRestricted`). Lệch so với FR-MGR-01 bản đầu. Chốt ngày 2026-12-15. |
| **`D50`** | **Tên sản phẩm Seahorses và giao diện giấy cắt dưới biển** | Theo prototype khách hàng gửi ngày 2026-12-16, sản phẩm mang tên **Seahorses** ở mọi chỗ người dùng thấy: giao diện, tiêu đề tab, email, tên "Trợ lý AI Seahorses", PDF, chứng chỉ, tài liệu hướng dẫn. **WorkWell là tên mã**, giữ nguyên trong code, tên dịch vụ, repo, hợp đồng API và các tài liệu đặc tả. Giao diện lấy màu, font, ảnh và icon của prototype; nghiệp vụ, API và CSDL không đổi. Prototype không có chế độ tối dùng được nên có thêm bộ màu "biển đêm". Chốt ngày 2026-12-16. |
| **`D51`** | **Rạn hoa của Khu vườn bí mật: tự chọn bông để hái, mỗi bông một người đọc** | Theo góp ý khách hàng ngày 2026-12-16, hoa nằm trên **một rạn san hô gồm 4 khu cuộn ngang**; vị trí từng bông (`pos_x`, `pos_y`, phần 0..1) **lưu ở server** để mọi người thấy cùng một rạn. Nhân viên **kéo một loài hoa vào rạn để trồng** và **tự chọn bông để hái** thay cho hái ngẫu nhiên. **Bông đã hái rời rạn với mọi người** (như thư trong chai): chỉ người hái đọc, thả tim, trả lời và báo cáo được; bông vào *Giỏ hoa đã hái* của người đó. Mỗi nhân viên hái tối đa **3 bông/ngày** (`secret_garden_daily_pick_limit`, reset 00:00 giờ Việt Nam); hoa mầm không tốn lượt; hai người hái cùng lúc thì chỉ một người được. Vì chỉ một người đọc, **một báo cáo của người hái là bông chuyển `AUTO_HIDDEN`** (cùng lý do với D48); bỏ khóa `secret_garden_auto_hide_reports`. Thêm 5 loài: Rong biển xanh (`KELP`), Quạt biển cam (`SEA_FAN`), San hô nấm (`MUSHROOM`), Huệ biển (`SEA_LILY`), Sò ngọc trai (`PEARL`). Chốt ngày 2026-12-16. |
| **`D52`** | **Tạm ẩn chat với trợ lý AI ở cổng Nhân viên** | Theo yêu cầu khách hàng ngày 2026-12-17. **Chỉ ẩn ở giao diện**: mã và API chat giữ nguyên, build với `VITE_AI_CHAT` có giá trị thì hiện lại dưới tên "Trợ lý AI". `/employee/chat` chuyển sang mục Trò chuyện (bài tự đánh giá). Phiên chat cũ vẫn đọc, xóa vĩnh viễn và thu hồi được ở `/employee/chat-history`, mở từ Thông tin cá nhân. AI xác nhận ngữ cảnh SOS và AI tạo ảnh Dear Little Me vẫn chạy. **Rủi ro đã chấp nhận:** người gọi thẳng API vẫn chat được và tốn lượt AI; các ô số liệu AI trên Dashboard Quản lý sẽ về 0; tab câu hỏi gợi ý AI của Quản trị không có tác dụng trong lúc ẩn. |
| **`D53`** | **"Trò chuyện" là tên nhân viên thấy của Bài tự đánh giá; bộ câu hỏi có phiên bản** | Theo yêu cầu khách hàng ngày 2026-12-17: tên thân thiện, không tạo cảm giác bắt buộc. Dùng **bộ câu hỏi 2** theo prototype mới (3 câu mở, 12 câu, nhãn phương án mới). CSDL chỉ lưu chỉ số phương án nên mỗi bài ghi `question_set`; bài nộp trước đó thuộc **bộ 1** và luôn hiện đúng câu cũ. Không sửa bộ đã có người trả lời, muốn đổi thì thêm bộ mới. Lời báo ai sẽ đọc và ngoại lệ an toàn (`D40`) rút gọn, nằm ngay bước đầu. Gửi được nhiều lần. Cổng nội bộ giữ tên *Bài tự đánh giá*. Đường dẫn `/employee/assessment` không đổi. Điều khoản đồng thuận lên `v2`; người đã kích hoạt không phải đồng ý lại (**chờ pháp chế xác nhận** trước khi dùng dữ liệu thật). |
| **`D6` / `NFR`** | **Quy mô mục tiêu & Giao diện Dashboard** | Quy mô thiết kế 100–500 nhân viên (sẵn sàng mở rộng); Dashboard Quản lý **không** hiển thị "thời gian phản hồi trung bình của từng Tâm lý viên" để tránh suy ra khối lượng ca theo cá nhân TLV. |

### 8.3. Đầu việc Pháp chế / Vận hành Trước ngày Go-Live (Pre-Launch Checklist)
- Ký hợp đồng Vertex AI với Google Cloud (Data Processing Addendum), nhận **văn bản miễn trừ abuse-monitoring logging** (hoặc xác nhận tài khoản invoiced billing), xác nhận project đã tắt cache lưu đĩa và không bật ghi log request-response, rồi mới đặt `AI_ZERO_RETENTION_VERIFIED=true` và nạp dữ liệu nhân viên thật (`BR-09`, `D26`, `D30`, `D46`).
- **Chọn region Vertex AI** (`us`, `eu`, hoặc mua công suất cố định ở Singapore) cùng pháp chế trước go-live; `global` bị từ chối ở production vì không bảo đảm nơi xử lý dữ liệu (`D46`). Tâm lý viên rà lại danh sách từ cấm Nhóm 1 và bộ tình huống đánh giá AI (`RK-07`).
- Hoàn tất hồ sơ Đánh giá Tác động Xử lý Dữ liệu Cá nhân (DPIA) theo **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15 (hiệu lực 01/01/2026) và văn bản hướng dẫn thay thế Nghị định 13/2023/NĐ-CP (Nghị định 356/2025/NĐ-CP)** cho tính năng xử lý ảnh sinh trắc học *Dear Little Me*, dữ liệu sức khỏe tâm lý (dữ liệu nhạy cảm) và chuyển dữ liệu xử lý qua AI API (`NFR-SEC-05`).
- Lập **hồ sơ đánh giá tác động chuyển dữ liệu cá nhân ra nước ngoài** (Vertex AI/Google) và nộp cơ quan có thẩm quyền trong thời hạn luật định (thông tin tham khảo: 60 ngày kể từ khi bắt đầu chuyển). *Pháp chế phải xác nhận lại số hiệu văn bản, thời hạn và các trường hợp miễn trừ trước go-live.*

