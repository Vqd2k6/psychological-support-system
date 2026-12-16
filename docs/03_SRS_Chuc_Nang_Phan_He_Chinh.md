# 03. Đặc tả Yêu cầu Chức năng (SRS) — Các Phân hệ Chính

> **Mã tài liệu:** `WW-SRS-03` | **Phiên bản:** `1.6` *(đồng bộ D1–D46 — Đã khóa tham số SOS, ngưỡng khóa báo cáo, retention 24 tháng cho metadata SOS & stack Vite/React + FastAPI theo D47)* | **Liên kết:** [← 02. Quy trình Nghiệp vụ](./02_Quy_Trinh_Nghiep_Vu_Va_Luong_He_Thong.md) · [Mục lục](./README.md) · [04. SRS Trợ lý AI & An toàn →](./04_SRS_Tro_Ly_AI_Va_An_Toan.md)

Tài liệu này đặc tả chi tiết toàn bộ chức năng của các phân hệ lõi: **Xác thực (`FR-AUTH`)**, **Hỗ trợ khẩn cấp (`FR-SOS`)**, **Cổng Nhân viên (`FR-EMP`)**, **Cổng Tâm lý viên (`FR-PSY`)**, **Cổng Quản lý — Dashboard (`FR-MGR`)**, **Cổng Quản trị (`FR-ADM`)** và **Hệ thống Thông báo (`FR-NOTIF`)**.

---

## 1. Phân hệ Xác thực, Kích hoạt & Đồng thuận (`FR-AUTH`)

### `FR-AUTH-01`: Trang chủ Cổng Đăng nhập theo Vai trò
- **Mô tả:** Cung cấp giao diện đón tiếp phân tách rõ khu vực đăng nhập cho 4 vai trò (**Nhân viên**, **Tâm lý viên**, **Quản trị**, **Quản lý**) và lối vào kích hoạt **"Tôi có mã mời"** dành cho nhân viên lần đầu sử dụng.
- **Quy tắc nghiệp vụ:**
  - Người dùng chọn đúng vai trò và nhập **Email công ty** (chuẩn hóa chữ thường, loại bỏ khoảng trắng đầu/cuối) + **Mật khẩu**.
  - Nếu đăng nhập sai khu vực vai trò hoặc sai thông tin, hệ thống trả thông báo chung trung tính: *"Thư điện tử hoặc mật khẩu chưa đúng cho khu vực này"* (không tiết lộ email có tồn tại hay không để chống dò tài khoản).
  - Nút **"Hỗ trợ ngay" (SOS)** luôn hiển thị cố định trên thanh tiêu đề (Header) và có thể mở trực tiếp ngay cả khi **chưa đăng nhập**.
- **Tiêu chí nghiệm thu (AC):**
  - [ ] Tài khoản `EMPLOYEE` không thể đăng nhập qua tab `PSYCHOLOGIST`, `ADMIN` hoặc `MANAGER` và ngược lại. Mỗi tài khoản đúng một vai trò (`D33`).
  - [ ] Đăng nhập thành công điều hướng đúng về Trang chủ của vai trò tương ứng.

### `FR-AUTH-02`: Kích hoạt Tài khoản bằng Mã mời 1 lần & Đồng thuận Bảo mật (Consent)
- **User Story:** *Là một Nhân viên mới được cấp tài khoản, tôi muốn nhập email công ty, mã mời và đặt mật khẩu kèm đọc rõ điều khoản bảo mật để kích hoạt tài khoản an toàn.*
- **Trường dữ liệu & Validation:**

| Trường | Bắt buộc | Quy tắc kiểm tra (Validation) |
|---|---|---|
| Thư điện tử (Email) | Có | Đúng định dạng email, tồn tại trong hệ thống ở trạng thái `PENDING`. |
| Mã mời | Có | Chuẩn hóa in hoa (`WW-...`), khớp chính xác với email, chưa từng sử dụng (`used = false`), chưa quá hạn **72 giờ** từ lúc phát hành. |
| Đặt mật khẩu | Có | Độ dài từ **12 đến 128 ký tự** (khuyến nghị chứa chữ hoa, chữ thường, số hoặc ký tự đặc biệt). |
| Xác nhận mật khẩu | Có | Trùng khớp tuyệt đối với trường Đặt mật khẩu. |
| Ô tích Đồng thuận | Có | Bắt buộc tích *"Tôi đã đọc và đồng ý với cách xử lý thông tin ở trên"*; nút **Tiếp tục** ở trạng thái vô hiệu hóa (`disabled`) khi chưa tích. |

- **Nội dung bắt buộc trong Khối "Bảo mật và sử dụng thông tin":**
  1. Mã mời gắn duy nhất với email cá nhân và chỉ sử dụng 1 lần.
  2. Mục Trò chuyện (bài tự đánh giá, `D53`): Tâm lý viên phụ trách chỉ nhận câu trả lời khi nhân viên xác nhận gửi — **trừ ngoại lệ an toàn khẩn cấp ở mục 3** (áp dụng cho phần tự viết, kể cả khi chưa gửi; `D40`). Phiên chat với trợ lý AI, nếu có, lưu nội bộ: chỉ nhân viên xem được, có quyền xóa vĩnh viễn, và Tâm lý viên chỉ nhận khi nhân viên chủ động gửi, trừ cùng ngoại lệ đó.
  3. **Ngoại lệ an toàn khẩn cấp (Bắt buộc công bố rõ):** Nếu nội dung trò chuyện AI **hoặc phần nhân viên tự viết ở mục Trò chuyện** chứa từ ngữ về nguy cơ tự hại hoặc mất an toàn nghiêm trọng (Nhóm 1), hệ thống tạm dừng, **hiển thị ngay** đường dây hỗ trợ khẩn cấp (hệ thống nhận diện bằng từ khóa, nên có thể bỏ sót cách diễn đạt gián tiếp — vì vậy hãy gọi 115 hoặc Đường dây nóng Ngày Mai nếu bạn đang gặp nguy hiểm; `RK-07`); sau khi **AI xác nhận ngữ cảnh có rủi ro cao**, hệ thống **tự động chuyển toàn bộ đoạn chat phiên đó kèm cảnh báo tới Tâm lý viên phụ trách** (và Tâm lý viên dự phòng nếu người chính chưa mở). Việc này **không thể thu hồi**. Hệ thống **không theo dõi 24/7**: nếu xảy ra ngoài giờ làm việc, Tâm lý viên sẽ phản hồi vào giờ làm việc kế tiếp.
  4. **Tâm lý viên chính và dự phòng:** Bạn có một Tâm lý viên chính (và một Tâm lý viên dự phòng được hiển thị tên). Tâm lý viên dự phòng **chỉ** thấy phiên khẩn cấp được định tuyến cho mình, trừ khi công ty chính thức chuyển giao.
  5. Quản trị/Quản lý tuyệt đối không xem được nội dung trò chuyện hay danh tính cá nhân; Quản trị chỉ nhận thông báo **không nội dung** khi có ca khẩn chưa xử lý; mọi dữ liệu tâm lý không được dùng làm căn cứ đánh giá hay kỷ luật nhân sự.
  6. **Trợ lý AI dùng dịch vụ mô hình ngôn ngữ bên ngoài** với cam kết không lưu và không dùng nội dung hội thoại để huấn luyện.
  7. **Khu vườn bí mật:** Nhân viên khác và mọi vai trò quản trị không thấy tác giả; hệ thống **không có chức năng tra ngược tác giả**; chỉ cơ quan chức năng có thẩm quyền mới có thể yêu cầu truy xuất ngoài hệ thống theo quy trình pháp lý.
  8. **Trò chơi *Dear Little Me* (đồng thuận riêng, tách khỏi bước kích hoạt):** ảnh chỉ được gửi tới nhà cung cấp AI bên ngoài khi bạn bấm đồng ý riêng trên màn hình trò chơi; từ chối vẫn chơi được bằng cách tải 2 ảnh thủ công (chi tiết tại [05](./05_SRS_Thu_Gian_Va_Tro_Choi.md)).
- **Tiêu chí nghiệm thu (AC):**
  - [ ] Mã mời sau khi dùng thành công lập tức bị vô hiệu hóa; thử dùng lại báo lỗi *"Mã mời đã được dùng hoặc đã hết hạn"*.
  - [ ] Hệ thống lưu dấu thời gian đồng thuận (`consent_at`) và ghi Audit Log (`Nhân viên đồng ý điều khoản bảo mật`, `Nhân viên kích hoạt mã mời`).

### `FR-AUTH-03`: Bảo vệ Đăng nhập, Hết phiên & Quên/Đổi Mật khẩu
- **Khóa tạm chống dò mật khẩu (Brute-force Lockout):** Nhập sai mật khẩu **5 lần liên tiếp** trong vòng 15 phút -> tự động khóa đăng nhập tài khoản đó trong **15 phút** và hiển thị thời gian chờ mở khóa.
- **Tự động hết phiên (Idle Session Timeout):**
  - Vai trò `PSYCHOLOGIST`, `ADMIN` và `MANAGER`: Tự động đăng xuất sau **30 phút** không có thao tác (hiển thị cảnh báo trước 2 phút để gia hạn).
  - Vai trò `EMPLOYEE`: Tự động đăng xuất sau **60 phút** không có thao tác.
- **Quên mật khẩu & Đổi mật khẩu:**
  - Người dùng đã kích hoạt có thể yêu cầu đặt lại mật khẩu qua Email công ty (token đặt lại có hiệu lực **30 phút**, dùng 1 lần, gửi email tức thì).
  - Đổi mật khẩu trong phần Cài đặt yêu cầu nhập mật khẩu cũ + mật khẩu mới ($\ge 12$ ký tự); sau khi đổi mật khẩu, tự động hủy mọi phiên đăng nhập cũ trên các thiết bị khác.
- **Đăng xuất an toàn:** Bấm **Đăng xuất** hủy hoàn toàn token/session phía server và dừng mọi bộ đếm thư giãn/game đang chạy.

---

## 2. Phân hệ Hỗ trợ Trực tiếp Khẩn cấp (`FR-SOS`)

### `FR-SOS-01`: Màn hình Hỗ trợ Trực tiếp (SOS)
- **Truy cập:** Mở được từ nút **"Hỗ trợ ngay"** cố định trên Header (mọi màn hình, kể cả trước khi đăng nhập), hoặc tự động bật lên khi kích hoạt từ khóa Nhóm 1 trong Chat AI / Tự đánh giá / Khu vườn bí mật.
- **Nội dung bắt buộc hiển thị:**
  - Thông điệp rõ ràng, bình tĩnh: *"Nếu bạn hoặc ai đó đang gặp nguy hiểm, hãy gọi cấp cứu y tế hoặc đến khoa cấp cứu gần nhất. Nếu có thể, nhờ một người bạn tin tưởng ở bên. Tin nhắn trong WorkWell không được theo dõi 24/7."*
  - Nút gọi trực tiếp `tel:115`: **Gọi cấp cứu y tế 115**.
  - Nút gọi trực tiếp `tel:+84963061414`: **Đường dây nóng Ngày Mai · 0963.061.414** kèm ghi chú giờ hỗ trợ (*13:00–20:30, Thứ Tư đến Chủ Nhật*) và liên kết mở tab mới `https://duongdaynongngaymai.vn/`.
  - Cho phép Quản trị cập nhật thêm/sửa danh sách đường dây nóng nội bộ hoặc địa phương trong phần Cấu hình hệ thống (`FR-ADM-05`).
  - **Thông điệp thời điểm phản hồi (D3):** Khi khối SOS được mở do kích hoạt từ Chat AI, hiển thị thêm: *"Đội ngũ Tâm lý viên sẽ phản hồi trong giờ làm việc kế tiếp. Nếu bạn cần hỗ trợ ngay, hãy gọi 115 hoặc Đường dây nóng Ngày Mai."* (nội dung thời điểm tính theo `working_hours` cấu hình).

### `FR-SOS-02`: Xác nhận Ngữ cảnh bằng AI trước khi Gửi cho Tâm lý viên (D2)
- **Bối cảnh:** Từ khóa Nhóm 1 chỉ là bước **sơ lọc**; câu nói thông tục (VD: *"deadline này làm tôi muốn chết quách đi"*) có thể khớp từ khóa nhưng không phải nguy cơ thật. Vì việc gửi chat cho Tâm lý viên là **không thể thu hồi**, hệ thống phải xác nhận ngữ cảnh trước khi gửi.
- **Luồng:**
  1. Khớp từ khóa Nhóm 1 (**chỉ từ khóa mới kích hoạt SOS**, `D39`) -> ngay lập tức khóa ô nhập, hiện khối SOS (`FR-SOS-01`); phiên chuyển `SOS_PENDING_CONFIRM`; tạo `SOS_ESCALATION` (`PENDING_AI_CONFIRM`). Với câu mở của Tự đánh giá (`D40`): lưu nháp mã hóa và chạy cùng quy trình, kể cả khi chưa nộp bài.
  2. **Bộ phân loại AI** đánh giá ngữ cảnh (toàn bộ phiên chat) và trả mức: `HIGH_RISK` / `LOW_RISK` / `UNCERTAIN`.
  3. `HIGH_RISK` -> `SOS_ESCALATED`, gửi toàn bộ phiên + In-app + Email khẩn (chỉ link, D14) tới TLV chính; bắt đầu đồng hồ leo thang (`FR-SOS-03`).
  4. `LOW_RISK` (`D43`) -> phiên trả về `PRIVATE` (câu nháp của Tự đánh giá bị xóa), **không gửi** cho TLV; **xóa bản ghi ca**, chỉ tăng bộ đếm ẩn danh `SOS_KEYWORD_DISMISSED` (không nội dung, không mã băm nhân viên/phòng ban, không Audit Log); nhân viên vẫn thấy khối SOS và có thể tiếp tục chat.
  5. `UNCERTAIN` hoặc AI lỗi/quá hạn/bị nhà cung cấp chặn nội dung: áp dụng `sos_ai_confirm_timeout_action` (**đã chốt mặc định `SEND_TO_PSYCHOLOGIST`** — ưu tiên an toàn tính mạng, `D23`). Việc xác nhận chạy nền (đóng tab không làm mất ca); ca chờ quá 30 giây thì tác vụ định kỳ áp dụng hành động này.
  6. Ca đã kết luận (`ACKNOWLEDGED`) mà phiên lại dính Nhóm 1 -> tạo **ca mới** (`D41`).
- **Quy tắc:** Khối SOS cho nhân viên **luôn** hiện ngay khi khớp từ khóa, không phụ thuộc kết quả AI. Mọi quyết định của AI (mức rủi ro, thời điểm) ghi Audit Log, **không ghi lại nội dung chat vào log**.
- **Tiêu chí nghiệm thu:**
  - [ ] Từ khóa + ngữ cảnh lành tính -> không còn bản ghi ca nào chỉ ra nhân viên, không có email gửi TLV.
  - [ ] Ngắt kết nối ngay sau khi hiện khối SOS -> ca vẫn được xử lý và gửi.
  - [ ] Ca `HIGH_RISK` -> TLV chính nhận In-app + Email khẩn trong < 10 giây kể từ lúc xác nhận.
  - [ ] AI lỗi -> áp dụng đúng `sos_ai_confirm_timeout_action`.

### `FR-SOS-03`: Leo thang Ca SOS chưa được Tiếp nhận (D3, D5, D32)
- **Đồng hồ leo thang tính theo giờ làm việc (`D23`):** `working_hours` mặc định **Thứ 2 – Thứ 6 (`08:00–12:00` & `13:30–17:30` giờ VN `UTC+7`)**, cấu hình được; **X = 30 phút** làm việc (cấu hình được).
- **Mỗi cấp có đồng hồ riêng (`D44`):** X phút làm việc tính từ mốc bắt đầu của cấp đó. Người ở cấp đang vắng (`is_absent`) bị bỏ qua; cả hai Tâm lý viên cùng vắng -> báo Quản trị ngay, kể cả ngoài giờ.
- **Bước 1 — TLV chính:** nhận ngay In-app + Email khẩn (Email gửi ngay cả ngoài giờ, ưu tiên trước mọi email khác; **tối đa 01 Email khẩn cho mỗi cấp nhận trên mỗi ca SOS**, các tin nhắn tiếp theo trong cùng phiên chỉ hiện trong hồ sơ — D19).
- **Bước 2 — TLV dự phòng:** nếu TLV chính chưa **tiếp nhận** sau X phút làm việc (hoặc TLV chính `is_absent = true`) -> gửi cho TLV dự phòng (tối đa 01 Email khẩn), `SOS_ESCALATION.state = PRIMARY_ESCALATED`. TLV dự phòng **chỉ** thấy đúng phiên SOS này và thông tin liên hệ khẩn (SĐT/Email) của nhân viên đó (`FR-PSY-01`, D17).
- **Bước 3 — Quản trị (không nội dung):** nếu vẫn chưa ai tiếp nhận sau thêm X phút làm việc -> `ADMIN_NOTIFIED`: thông báo không nội dung cho Quản trị (`FR-ADM-01`).
- **Bước 4 — Tiếp nhận (D32):** TLV chính hoặc dự phòng bấm **"Tiếp nhận"** -> `ACCEPTED`, **dừng đồng hồ leo thang**, người còn lại thấy ca đã có người nhận (hai người bấm cùng lúc: một người được, người kia nhận `ERR-SOS-001`). Gửi kết luận (`PUT .../outcome`) bao hàm tiếp nhận. Chỉ mở trang xem mà không bấm thì đồng hồ **không** dừng. Banner đỏ vẫn giữ.
- **Bước 5 — Xác nhận kiểm tra SOS bởi Tâm lý viên (D19):** Sau khi kiểm tra phiên `SOS_ESCALATED`, TLV bắt buộc chọn **"Xác nhận kiểm tra SOS"** với 1 trong 2 kết quả:
  - `CONFIRMED_RISK`: Xác nhận có nguy cơ thực tế (đã/đang liên hệ trực tiếp qua SĐT/Email của nhân viên; giữ tính vào chỉ số SOS trên Dashboard Quản lý).
  - `FALSE_POSITIVE`: Dương tính giả / Không có nguy cơ tự hại (**loại trừ khỏi số liệu SOS thực tế** trên Dashboard Quản lý).
  - Có kết luận thì ca chuyển `ACKNOWLEDGED` và banner đỏ tắt.
- **Ngoài giờ làm việc:** đồng hồ tạm dừng và chạy tiếp từ đầu ca kế tiếp; email SOS gửi ngay tại thời điểm xác nhận.
- **Chuyển giao (`D45`):** ca chưa kết luận đi theo Tâm lý viên mới, gửi cảnh báo lại, tính lại đồng hồ; người cũ mất quyền xem. Không khóa được tài khoản Tâm lý viên còn ca chưa kết luận.
- **Phạm vi xem:** TLV chính xem ca từ lúc được gửi; TLV dự phòng chỉ từ lúc leo thang tới mình cho tới khi ca có kết luận; Quản trị chỉ thấy trạng thái, thời gian chờ và tên hai Tâm lý viên (không có gì về nhân viên).
- **Rủi ro đã chấp nhận (ghi trong BRD):** ngoài giờ làm việc có thể không ai đọc ca SOS tới đầu ca kế tiếp; khối SOS cho nhân viên bù đắp bằng đường dây nóng 115/Ngày Mai và thông điệp trung thực về thời điểm phản hồi.
- **Tiêu chí nghiệm thu:**
  - [ ] Mô phỏng quá hạn X trong giờ -> đúng thứ tự chính -> dự phòng -> Quản trị.
  - [ ] Ca xác nhận lúc 22:10 -> email gửi ngay; đồng hồ chỉ bắt đầu từ đầu ca sáng hôm sau.
  - [ ] TLV (chính hoặc dự phòng) bấm Tiếp nhận -> `ACCEPTED`, dừng đồng hồ, không phát thêm thông báo, banner đỏ vẫn còn.
  - [ ] TLV chỉ mở xem, không bấm Tiếp nhận -> đồng hồ vẫn chạy và vẫn leo thang.

---

## 3. Phân hệ Cổng Nhân viên (`FR-EMP`)

### `FR-EMP-01`: Trang chủ Nhân viên & Điều hướng
- **Giao diện:** Thiết kế tông màu dịu mắt (pastel sage/cream, hỗ trợ Light & Dark mode), hiển thị lời chào thân thiện (*"Chào bạn, hôm nay thế nào?"*) cùng **3 khu vực chính** (dạng thẻ lớn + thanh điều hướng cố định):
  1. **Trò chuyện** (bài Tự đánh giá cấu trúc, `FR-EMP-05`, `D53`; chat AI đang ẩn, `D52`).
  2. **Thư giãn & Trò chơi** (3 bài tập 1 phút + Chứng chỉ + 6 mini-game).
  3. **Lịch hẹn & Tiến trình** (Trạng thái phiên đã gửi, lịch trao đổi, kế hoạch hỗ trợ & gửi cập nhật tiến trình).
- **Hiển thị thông tin Tâm lý viên phụ trách:** Hiển thị rõ tên và chức danh **Tâm lý viên chính** và **Tâm lý viên dự phòng** được công ty phân công đồng hành (không có nút tự đổi Tâm lý viên); kèm ghi chú quyền của dự phòng (chỉ thấy ca khẩn cấp được định tuyến).

### `FR-EMP-02`: Trò chuyện Tự vấn Tâm lý với AI (Lưu nội bộ & Quản lý Phiên)
> **Đang tạm ẩn ở giao diện (`D52`).** Đặc tả dưới đây áp dụng khi bật lại chat.

- **User Story:** *Là một Nhân viên, tôi muốn trò chuyện tự vấn với AI dựa trên các câu hỏi gợi mở tâm lý mẫu và tự chọn lưu giữ riêng cho mình hoặc xóa đi bất cứ lúc nào.*
- **Chức năng chi tiết:**
  - **Tạo phiên mới & Cô lập ngữ cảnh (D17):** Khởi tạo cuộc trò chuyện mới ở trạng thái mặc định `PRIVATE` (Lưu nội bộ). **Mỗi phiên chat độc lập hoàn toàn về ngữ cảnh** (AI không tự nhớ từ các phiên cũ) và giới hạn an toàn tối đa **50 lượt nhắn/phiên** (khi chạm giới hạn, hệ thống gợi ý lưu nội bộ, gửi Tâm lý viên hoặc mở phiên mới). Hiển thị banner minh bạch vai trò AI (*"Bạn đang trò chuyện với Trợ lý AI WorkWell — không phải nhà tham vấn chuyên môn và không đưa ra chẩn đoán y khoa"*).
  - **Câu hỏi khai thác mẫu (Quick-Start Prompts):** Hiển thị 3–5 thẻ gợi ý mở đầu xoay quanh các nhóm vấn đề công việc/cảm xúc (VD: *"Gần đây mình thấy công việc hơi quá tải"*, *"Mình đang cảm thấy giảm hứng thú làm việc"*, *"Mình muốn rà soát lại áp lực tuần này"*) để nhân viên chạm chọn hoặc tự gõ tự do (tối đa **2.000 ký tự/tin nhắn**).
  - **Hội thoại tương tác:** Hỗ trợ hiển thị phản hồi AI theo thời gian thực (streaming), ghi nhận đúng 6 bước phản hồi và 5 khung lý thuyết (chi tiết tại [04_SRS_Tro_Ly_AI_Va_An_Toan.md](./04_SRS_Tro_Ly_AI_Va_An_Toan.md)).
  - **Danh sách lịch sử phiên:** Phân tách rõ 2 tab: **Lưu nội bộ (`PRIVATE`)** và **Đã gửi Tâm lý viên (`SUBMITTED` / `SOS_ESCALATED`)**; phiên `SOS_PENDING_CONFIRM` hiển thị trạng thái *"Đang xử lý"* và nằm ở tab Đã gửi sau khi xác nhận.
  - **Quyền thao tác trên phiên `PRIVATE`:**
    - Đổi tiêu đề phiên (mặc định tự sinh theo ngày/chủ đề).
    - Tiếp tục trò chuyện bất cứ lúc nào.
    - **Xóa vĩnh viễn (`Hard Delete`):** Yêu cầu hộp thoại xác nhận 2 bước; sau khi xóa, toàn bộ tin nhắn bị xóa vĩnh viễn khỏi CSDL (chỉ giữ lại số đếm ẩn danh đã ghi nhận trong kỳ thống kê).

### `FR-EMP-03`: Gửi Phiên Chat AI cho Tâm lý viên & Thu hồi trước khi đọc
- **User Story:** *Là một Nhân viên, sau khi tự vấn với AI, tôi muốn chủ động gửi cuộc trò chuyện này cho Tâm lý viên phụ trách để được hỗ trợ chuyên sâu.*
- **Luồng thực hiện & Quy tắc nghiệp vụ:**
  - Tại phiên `PRIVATE` có ít nhất **1 tin nhắn của nhân viên**, hiển thị nút **"Gửi cho Tâm lý viên"**.
  - Khi bấm, hiển thị **Hộp thoại Xác nhận Đồng thuận**:
    - Nêu rõ tên **Tâm lý viên phụ trách** sẽ nhận toàn bộ nội dung cuộc trò chuyện này.
    - Cảnh báo rõ: Sau khi gửi, phiên chat sẽ chuyển sang chế độ chỉ đọc; chỉ có thể thu hồi nếu Tâm lý viên **chưa mở đọc**.
  - Khi xác nhận:
    - Trạng thái phiên chuyển từ `PRIVATE` -> `SUBMITTED`, ghi `submitted_at` và Audit Log.
    - Tự động kích hoạt tác vụ tạo **Tóm tắt tín hiệu tham khảo (AI Signal Summary)** đính kèm cho Tâm lý viên.
    - Gắn phiên vào Hồ sơ của đúng Tâm lý viên phụ trách, phát thông báo In-app real-time + đưa vào hàng đợi Email đầu ca.
  - **Thu hồi phiên đã gửi:**
    - Điều kiện duy nhất: `status == 'SUBMITTED'` VÀ `reviewed_at IS NULL` (Tâm lý viên chưa bấm mở xem/đánh dấu đã đọc) VÀ `is_sos_escalated == false`.
    - Khi bấm **"Thu hồi"**: Phiên trở về trạng thái `PRIVATE`, gỡ khỏi danh sách chờ đọc của Tâm lý viên và ghi Audit Log.
    - **Ngoại lệ bất biến:** Phiên `SOS_ESCALATED` (tự động gửi do dính từ khóa Nhóm 1) **tuyệt đối không hiển thị nút Thu hồi**.

### `FR-EMP-04`: Cơ chế Ngắt An toàn SOS trong Chat AI
- Khi tin nhắn của nhân viên dính bất kỳ từ khóa/biến thể nào thuộc **Nhóm 1 (Tự hại / Nguy cơ an toàn)** (bước sơ lọc):
  1. Tạm khóa ô nhập chat (**việc lọc chạy trước giới hạn 50 lượt**, `D42`), hiển thị thông điệp dịu dàng và nhúng **ngay** khối **Hỗ trợ trực tiếp (`FR-SOS-01`)** (115, Đường dây nóng Ngày Mai `0963.061.414`) kèm thông điệp thời điểm phản hồi.
  2. Tự động lưu tin nhắn, chuyển phiên sang `SOS_PENDING_CONFIRM` và chạy **xác nhận ngữ cảnh bằng AI** (`FR-SOS-02`).
  3. Nếu AI xác nhận `HIGH_RISK` (hoặc `UNCERTAIN` theo cấu hình): chuyển `SOS_ESCALATED`, gửi **toàn bộ đoạn chat phiên đó** kèm cờ **SOS khẩn cấp** tới **Tâm lý viên chính**, phát **In-app** + **Email khẩn (chỉ link đăng nhập)**; leo thang theo `FR-SOS-03`. Nếu `LOW_RISK`: phiên về `PRIVATE`, không gửi, xóa bản ghi ca (`D43`).
  4. Hiển thị nút **"Tiếp tục khi bạn thấy an toàn"** để nhân viên có thể mở khóa lại khung chat (trạng thái `SOS_ESCALATED`, nếu đã xác lập, vẫn được giữ nguyên để Tâm lý viên nắm đủ thông tin; không thu hồi được).

### `FR-EMP-05`: Trò chuyện (Bài Tự đánh giá Cấu trúc, 3 Câu mở + 12 Câu trắc nghiệm)
- **Tên gọi (`D53`):** nhân viên thấy mục này với tên **"Trò chuyện"**, giọng thân thiện, không tạo cảm giác bắt buộc. Cổng Tâm lý viên, Quản trị và Quản lý vẫn gọi là *Bài tự đánh giá*.
- **Khởi chạy:** Nhân viên có thể tự làm định kỳ hoặc mở trực tiếp từ thông báo lời mời trao đổi của Tâm lý viên phụ trách.
- **Trình tự (bộ câu hỏi 2, nội dung tại [04_SRS_Tro_Ly_AI_Va_An_Toan.md](./04_SRS_Tro_Ly_AI_Va_An_Toan.md) mục 4.2):**
  - **Mở đầu:** vào thẳng lời chào và câu mở 1, không có màn giới thiệu riêng. Ngay dưới lời chào có lời báo: Tâm lý viên phụ trách sẽ đọc câu trả lời khi nhân viên gửi; nếu điều viết ra cho thấy có thể đang gặp nguy hiểm thì hệ thống hiện ngay cách tìm hỗ trợ và có thể báo cho Tâm lý viên, kể cả khi chưa gửi (`D40`). Chưa có Tâm lý viên phụ trách thì báo trước là chưa gửi được.
  - **Câu mở 1 và 2, rồi 12 câu trắc nghiệm, rồi câu mở 3 (chia sẻ bổ sung).**
    - Câu mở: tối đa 2.000 ký tự/câu, **để trống vẫn đi tiếp được**; đi qua bộ lọc từ khóa Nhóm 1 khi rời ô nhập và khi bấm đi tiếp (kích hoạt SOS ngay nếu dính, `D40`: gọi `PUT /assessments/open-answers/{position}`; không dính thì không lưu gì).
    - Câu trắc nghiệm: 7 phương án chọn đơn, phải chọn 1 phương án mới sang câu sau; luôn có *"Không biết / Chưa đủ thông tin"* và *"Tôi chưa sẵn sàng trả lời"*.
  - **Gửi:** bấm **"Hoàn tất"** ở câu mở 3 -> hộp **"Xác nhận gửi câu trả lời"** nêu rõ ai sẽ đọc -> **"Gửi câu trả lời"** -> màn hoàn thành có liên kết tới *Tiến trình* và nút **"Trò chuyện tiếp lần nữa"** (gửi được nhiều lần).
  - Rời trang khi đã chia sẻ dở thì hỏi lại, vì phần làm dở không được lưu.

### `FR-EMP-06`: Xem Lời khuyên, Lịch hẹn, Kế hoạch Hỗ trợ & Gửi Cập nhật Tiến trình (Check-in)
- **Hiển thị (theo Hồ sơ đợt hiện tại & xem lại lịch sử các đợt trước chỉ đọc):**
  - **Trạng thái tiếp nhận:** Hiển thị lịch sử các phiên chat/bài đánh giá đã gửi kèm trạng thái (*Đang chờ tiếp nhận* / *Tâm lý viên đã đọc*).
  - **Lời khuyên & Nhắn nhủ từ Tâm lý viên (D17):** Hiển thị các lời khuyên, động viên hoặc hướng dẫn một chiều do Tâm lý viên gửi lại sau khi đọc phiên chat/bài đánh giá *(không có ô trả lời chat 1-1; nhân viên có thể mở phiên chat AI mới hoặc cập nhật Check-in nếu đã có kế hoạch)*.
  - **Lịch trao đổi với Tâm lý viên:** Hiển thị rõ Ngày & Giờ Việt Nam (`UTC+7`) và Hướng dẫn tham gia (phòng họp / đường dẫn trực tuyến / ghi chú chuẩn bị).
  - **Kế hoạch hỗ trợ hai chiều:** Hiển thị đầy đủ 4 mục do Tâm lý viên cập nhật: *Mục tiêu hỗ trợ*, *Việc của bạn*, *Hỗ trợ từ chuyên viên*, *Ngày rà soát*.
- **Thông tin liên hệ cá nhân (D17):** Nhân viên có thể cập nhật **Số điện thoại liên hệ** và **Email liên hệ riêng (tùy chọn)** trong trang Cài đặt cá nhân để Tâm lý viên có thể chủ động liên lạc trực tiếp khi xảy ra tình huống nghiêm trọng/khẩn cấp.
- **Gửi cập nhật tiến trình (Check-in):**
  - Xuất hiện ngay khi hồ sơ đã có **Kế hoạch hỗ trợ** và chưa bị đóng băng/lưu trữ.
  - Biểu mẫu gồm 2 trường:
    1. *"Từ lần trao đổi gần nhất, công việc của bạn đã thay đổi thế nào?"* (Bắt buộc, tối đa 2.000 ký tự).
    2. *"Có điều gì đang khiến bạn khó thực hiện kế hoạch?"* (Tùy chọn, tối đa 2.000 ký tự).
  - Sau khi gửi: Hiển thị ngay trong lịch sử check-in theo thời gian, ghi Audit Log và thông báo cho Tâm lý viên phụ trách.

---

## 4. Phân hệ Cổng Tâm lý viên (`FR-PSY`)

### `FR-PSY-01`: Bảng điều khiển Chuyên viên (4 Tab + Cảnh báo SOS Ưu tiên)
- **Phạm vi dữ liệu bất biến:** Toàn bộ số liệu và danh sách trên Bảng điều khiển **chỉ bao gồm các nhân viên mà Tâm lý viên đang đăng nhập là Tâm lý viên chính**.
- **Danh sách ca SOS (kéo từ Milestone 3 lên Milestone 2):** mọi Tâm lý viên có mục **"Ca SOS"** (`GET /psychologist/sos-escalations`) liệt kê ca của mình, kèm chi tiết (tin nhắn, câu mở, tóm tắt, thông tin liên hệ khẩn) và các thao tác **Tiếp nhận** / **Kết luận**. Đọc thông báo (`GET /notifications`, đánh dấu đã đọc) cũng có từ Milestone 2.
- **Chế độ Tâm lý viên dự phòng (D5):** Tâm lý viên dự phòng có thêm một mục **"Ca SOS được định tuyến"** chỉ chứa đúng các phiên SOS đã leo thang tới mình (từ lúc leo thang cho tới khi ca có kết luận); **không** thấy hồ sơ, bài đánh giá, ghi chú hay lịch sử khác của nhân viên đó. Chỉ khi Quản trị chuyển giao (`FR-ADM-01`) thì dự phòng mới có quyền đầy đủ như TLV chính, và mọi lần nâng quyền ghi Audit Log.
- **Banner Cảnh báo SOS Khẩn cấp:** Nếu có bất kỳ ca SOS nào chưa có kết luận (`review_outcome IS NULL`), hiển thị banner nổi bật ở đầu màn hình với nút mở nhanh trực tiếp phiên chat đó và nút **"Tiếp nhận"** (D32).
- **4 Thẻ tổng quan (KPI Cards) & 4 Tab điều hướng:**
  1. **Tổng quan:** 4 thẻ đếm (*Phiên/Bài chờ đọc* — tách rõ số ca SOS nếu có; *Kế hoạch đang thực hiện*; *Kế hoạch đến hạn hoặc quá hạn rà soát*; *Hồ sơ đã lưu trữ*) + Danh sách **Hồ sơ đang phụ trách** (kèm trạng thái mới nhất & bộ lọc/tìm kiếm theo tên/email/trạng thái).
  2. **Báo cáo & Phiên chat:** Danh sách tổng hợp mọi phiên Chat AI đã gửi (thường & SOS) và Bài tự đánh giá đã nộp, sắp xếp ưu tiên **SOS chưa đọc -> Chờ đọc mới nhất -> Đã đọc**.
  3. **Kế hoạch hỗ trợ:** Danh sách hồ sơ có kế hoạch đang chạy, sắp xếp theo **Ngày rà soát gần nhất**, tự động tính nhãn trạng thái theo ngày Việt Nam (`UTC+7`): `Quá hạn rà soát` (`review_date < today`), `Rà soát hôm nay` (`review_date == today`), `Đang thực hiện` (`review_date > today`), kèm tổng số lượt Check-in & thời điểm cập nhật gần nhất.
  4. **Hồ sơ lưu trữ:** Danh sách hồ sơ đã chủ động lưu trữ và hồ sơ đóng băng do nhân viên nghỉ việc (`FROZEN_OFFBOARDED`, gắn nhãn riêng chỉ đọc).

### `FR-PSY-02`: Quản lý Hồ sơ Phụ trách & Gửi Lời mời Tự đánh giá / Cấp lại Mã mời
- **Xem hồ sơ nhân viên được phân công:** Mỗi nhân viên do Quản trị gán tự động xuất hiện trong danh sách phụ trách của Tâm lý viên.
- **Cấp lại mã mời kích hoạt:** Đối với nhân viên còn ở trạng thái `PENDING` (chưa kích hoạt hoặc mã mời quá 72 giờ), Tâm lý viên có thể bấm **"Tạo mã mời mới"** -> hệ thống sinh mã mới hạn 72 giờ, vô hiệu hóa mã cũ và gửi email kích hoạt.
- **Gửi lời mời làm bài Tự đánh giá chủ động:** Với nhân viên đã kích hoạt (`ACTIVE`), Tâm lý viên có thể ghi *"Lý do / Mục đích trao đổi"* và bấm **"Mời làm bài Tự đánh giá"** -> đẩy thông báo cho nhân viên mở mục **"Trò chuyện"** (3 câu mở + 12 câu trắc nghiệm, `FR-EMP-05`).

### `FR-PSY-03`: Đọc Phiên Chat AI & Báo cáo Tự đánh giá
- **Đối với Phiên Chat AI (`SUBMITTED` hoặc `SOS_ESCALATED`):**
  - Hiển thị đầy đủ lịch sử hội thoại theo trình tự thời gian (tin nhắn Nhân viên & phản hồi AI), highlight trực quan các đoạn có kích hoạt từ khóa Nhóm 1 (nếu là ca SOS).
  - Hiển thị khung **Tóm tắt tín hiệu tham khảo từ AI (AI Signal Summary)**: liệt kê ngắn gọn các chủ đề/tín hiệu nổi bật nhân viên đề cập (kèm ghi chú miễn trừ *"Chỉ mang tính tham khảo, không phải kết luận chuyên môn"*).
- **Đối với Báo cáo Tự đánh giá (3 mở + 12 trắc nghiệm; bài nộp theo bộ câu hỏi 1 có 2 câu mở, `D53`):**
  - Hiển thị thời điểm nộp, trạng thái đọc, **tổng số câu nhân viên chọn "Chưa sẵn sàng trả lời"**, toàn văn các câu mở (hoặc nhãn *"Đã bỏ qua"*) và bảng 12 câu trắc nghiệm theo nhóm chủ đề. Câu hỏi và nhãn phương án hiện **đúng bộ câu nhân viên đã trả lời** (`questionSet`).
- **Hành động "Đánh dấu đã đọc" & "Xác nhận kiểm tra SOS" (D19):**
  - Ghi nhận `reviewed_at`, ghi Audit Log, cập nhật trạng thái cho nhân viên thấy (*"Tâm lý viên đã đọc"*), đồng thời **khóa quyền thu hồi** của nhân viên đối với phiên đó.
  - Đối với phiên `SOS_ESCALATED`, bắt buộc bấm **"Xác nhận kiểm tra SOS"** chọn `CONFIRMED_RISK` (xác nhận nguy cơ thật) hoặc `FALSE_POSITIVE` (dương tính giả — tắt cờ đỏ & loại trừ khỏi chỉ số SOS Dashboard).
- **Thông tin liên hệ trực tiếp cho ca nặng/nghiêm trọng (D17):** Tại đầu hồ sơ nhân viên phụ trách (và trên màn hình phiên SOS định tuyến cho TLV dự phòng), hiển thị **Email công ty**, **Số điện thoại** và **Email liên hệ riêng** (nếu có) để Tâm lý viên chủ động gọi điện/nhắn trực tiếp ngoài hệ thống khi đánh giá ca quá nặng (`L4_HIGH`/`L5_CRITICAL`/`SOS`).

### `FR-PSY-03B`: Gửi Lời khuyên & Nhắn nhủ Một chiều cho Nhân viên (D17)
- **Mô tả:** Sau khi đọc phiên chat AI hoặc bài tự đánh giá, Tâm lý viên có thể soạn và gửi **"Lời khuyên & Nhắn nhủ"** (tối đa **3.000 ký tự**, tùy chọn) tới Nhân viên mà không bắt buộc phải đặt lịch hẹn trực tiếp (đặc biệt phù hợp cho các ca mức `L1_STABLE`–`L2_MILD` hoặc phản hồi trấn an nhanh trước buổi gặp).
- **Quy tắc nghiệp vụ:**
  - Là phản hồi **một chiều** từ Tâm lý viên (không mở luồng chat 1-1 trên web); hỗ trợ gửi nhiều mốc lời khuyên theo dòng thời gian trên cùng hồ sơ đang mở.
  - Nội dung hiển thị ngay trên mục *Lịch hẹn và tiến trình* của Nhân viên, phát thông báo In-app + gom vào Email đầu ca trung tính.
  - Khóa tạo mới khi hồ sơ đã chuyển sang `ARCHIVED` hoặc `FROZEN_OFFBOARDED`.

### `FR-PSY-04`: Phiếu Đánh giá & Phân loại Vấn đề Tâm lý Chuẩn hóa (Đồng bộ Dashboard)
- **User Story:** *Là một Tâm lý viên, tôi muốn ghi nhận đánh giá phân loại vấn đề tâm lý của nhân viên theo chuẩn chung qua từng đợt theo dõi để hệ thống tự động tổng hợp chỉ số định lượng ẩn danh bàn giao cho Quản lý.*
- **Cấu trúc biểu mẫu (100% trường chọn định lượng — khớp `BR-06`):**

| Trường | Kiểu dữ liệu | Bắt buộc | Ghi chú |
|---|---|---|---|
| Thời điểm đánh giá | Tự động (Timestamp) | Có | Hỗ trợ tạo nhiều đợt đánh giá trên cùng 1 hồ sơ để đo tiến triển. |
| Nhóm vấn đề chính | Multi-select (9 mã nhóm chuẩn) | Có ($\ge 1$ mục) | `WORKLOAD`, `MOTIVATION`, `ROLE_AUTONOMY`, `RECOGNITION_FAIRNESS`, `RELATIONSHIP_ENV`, `FATIGUE_HEALTH`, `PERSONAL_EXTERNAL`, `SAFETY_RISK`, `STABLE_OTHER`. |
| Mức độ cần hỗ trợ | Single-select (5 cấp) | Có | `L1_STABLE`, `L2_MILD`, `L3_MODERATE`, `L4_HIGH`, `L5_CRITICAL`. |
| Trạng thái tiến triển | Single-select (5 trạng thái) | Có | `NEW`, `IN_PROGRESS`, `IMPROVING`, `STABILIZED`, `NEEDS_FOLLOWUP`. |
| Nguồn căn cứ đánh giá | Multi-select (tùy chọn) | Không | Phiên chat AI / Bài tự đánh giá / Buổi trao đổi trực tiếp / Check-in. |

- **Quy tắc nghiệp vụ:**
  - **Không bao gồm trường văn bản tự do** trong thực thể đồng bộ sang Dashboard (mọi ghi chú chữ đều nằm ở mục `FR-PSY-07` chỉ Tâm lý viên đọc).
  - Sau khi lưu, dữ liệu định lượng ẩn danh lập tức cập nhật vào tầng tổng hợp Dashboard Quản trị (không gắn tên hay ID nhân viên ra API Quản trị).
  - **Điều kiện ràng buộc đóng hồ sơ:** Hồ sơ bắt buộc phải có **ít nhất 1 Phiếu Đánh giá chuẩn hóa** mới được phép thực hiện thao tác **Lưu trữ hồ sơ (`FR-PSY-08`)**.

### `FR-PSY-05`: Đặt lịch Trao đổi Trực tiếp
- **Điều kiện mở:** Hồ sơ đã có ít nhất 1 phiên chat gửi lên hoặc bài tự đánh giá đã nộp và hồ sơ không ở trạng thái lưu trữ/đóng băng.
- **Trường dữ liệu:**
  - `Ngày và giờ trao đổi` (múi giờ Việt Nam `UTC+7`): Bắt buộc lớn hơn thời điểm hiện tại (`when > now()`).
  - `Hướng dẫn tham gia` (địa điểm phòng họp nội bộ, link Google Meet/Teams, lưu ý chuẩn bị): Bắt buộc, tối đa 2.000 ký tự.
- **Khi chưa đủ điều kiện:** hồ sơ chưa có bài gửi -> `422 ERR-CASE-003` (`NO_SUBMISSION`); hồ sơ chỉ đọc -> `409 ERR-CASE-002`.
- **Hành vi:** Lưu lịch hẹn (hoặc cập nhật lịch mới nếu đổi giờ), hiển thị ngay tại mục *Lịch hẹn và tiến trình* của Nhân viên, phát thông báo In-app + Email đầu ca và tự động đặt lịch nhắc trước buổi hẹn (mặc định vào đầu ca cùng ngày diễn ra lịch hẹn).

### `FR-PSY-06`: Lập & Cập nhật Kế hoạch Hỗ trợ Hai chiều
- **Điều kiện mở:** Hồ sơ đã ghi nhận ít nhất 1 lịch trao đổi (sau buổi gặp trực tiếp) và không ở trạng thái lưu trữ/đóng băng.
- **Trường dữ liệu (khớp Prototype Drive):**
  - `Mục tiêu hỗ trợ` (Bắt buộc, $\le 2.000$ ký tự).
  - `Những việc nhân viên sẽ làm` (Bắt buộc, $\le 2.000$ ký tự).
  - `Cách chuyên viên / tổ chức sẽ hỗ trợ` (Bắt buộc, $\le 2.000$ ký tự).
  - `Ngày rà soát` (`YYYY-MM-DD`, Bắt buộc).
- **Hành vi:** Khi lưu, cập nhật ngay trên màn hình Tiến trình của Nhân viên, mở biểu mẫu **Gửi cập nhật tiến trình (Check-in)** cho Nhân viên và kích hoạt theo dõi hạn rà soát trên Dashboard Tâm lý viên.
- **Khi chưa đủ điều kiện:** hồ sơ chưa có lịch trao đổi -> `422 ERR-CASE-003` (`NO_APPOINTMENT`); hồ sơ chỉ đọc -> `409 ERR-CASE-002`. Mỗi hồ sơ có một kế hoạch, cập nhật là sửa tại chỗ.

### `FR-PSY-07`: Ghi chú Chuyên môn Bảo mật & Nhật ký Hồ sơ (Audit Log)
- **Ghi chú chuyên môn:** Khung soạn thảo riêng tư của Tâm lý viên trên từng hồ sơ (lưu trữ mã hóa at-rest). **Tuyệt đối không hiển thị cho Nhân viên và không hiển thị cho Quản trị.**
- **Nhật ký hồ sơ (Audit Log):** Ghi tự động bất biến (append-only) mọi mốc sự kiện theo thời gian Việt Nam (tạo hồ sơ, cấp mã mời, nhân viên đồng thuận, gửi/thu hồi chat, kích hoạt SOS, nộp bài đánh giá, đánh dấu đã đọc, lưu phiếu đánh giá, đặt lịch, lưu kế hoạch, gửi check-in, lưu trữ/khôi phục, chuyển giao Tâm lý viên).

### `FR-PSY-08`: Lưu trữ Đóng cứng Hồ sơ Độc lập & Hồ sơ Đóng băng Offboarding (D18)
- **Mô hình Hồ sơ độc lập theo từng đợt (`USER 1 - 0..N PSYCHOLOGY_CASE`):**
  - Tại một thời điểm, mỗi nhân viên có tối đa **01 hồ sơ đang mở**.
  - Khi hồ sơ trước đã Lưu trữ (`ARCHIVED`), nếu nhân viên gửi phiên chat AI mới, kích hoạt SOS hoặc nộp bài Tự đánh giá mới -> hệ thống **tự động tạo Hồ sơ độc lập mới** với mã hồ sơ mới riêng biệt.
- **Lưu trữ đóng cứng (`ARCHIVED`):**
  - Kiểm tra điều kiện: Nếu chưa có Phiếu Đánh giá chuẩn hóa nào -> chặn lưu trữ và nhắc Tâm lý viên hoàn tất Phiếu Đánh giá trước.
  - Yêu cầu xác nhận -> chuyển hồ sơ sang tab *Hồ sơ lưu trữ*, **đóng cứng vĩnh viễn ở chế độ chỉ đọc** (không có nút khôi phục mở lại hồ sơ cũ).
  - Trong trang chi tiết của một hồ sơ đợt mới, Tâm lý viên có mục **"Tiền sử các hồ sơ đợt trước"** để mở xem lại (chỉ đọc) các hồ sơ đã lưu trữ trước đó của cùng nhân viên.
- **Hồ sơ đóng băng Offboarding (`FROZEN_OFFBOARDED`):** Hiển thị nhãn *"Nhân viên đã nghỉ việc — Hồ sơ đóng băng (tự động ẩn danh/xóa dữ liệu định danh ngày DD/MM/YYYY)"*; Tâm lý viên chỉ được xem tham khảo trong thời hạn giữ dữ liệu (mặc định 12 tháng), không thể tạo lịch hẹn hay gửi lời mời.

### `FR-PSY-09`: Thực hiện Yêu cầu Xóa sớm của Người nghỉ việc (D13, D25)
- Nhận từ Quản trị các `ERASURE_REQUEST` thuộc hồ sơ mình phụ trách. TLV thực hiện **xóa/ẩn danh toàn bộ dữ liệu định danh tâm lý** (tin nhắn chat, bài tự đánh giá, ghi chú chuyên môn, lời khuyên, lịch hẹn, kế hoạch, phiếu đánh giá).
- **Ngoại lệ giữ lại bắt buộc cho ca SOS (`D25`, `erasure_legal_retention_months = 24`):** Nếu hồ sơ có `SOS_ESCALATION`, xóa sạch nội dung chat nhưng **bắt buộc giữ lại tối thiểu metadata & biên bản xác nhận xử lý ca SOS (`SOS_ESCALATION` + kết quả `CONFIRMED_RISK`/`FALSE_POSITIVE` + các mốc thời gian liên hệ)** trong **24 tháng** để bảo vệ trách nhiệm pháp lý -> đóng yêu cầu trạng thái `PARTIALLY_RETAINED` (nếu không có ca SOS -> đóng `COMPLETED`).
- Dữ liệu thống kê ẩn danh (`ANONYMIZED_STAT_EVENT`) được giữ nguyên. Ghi Audit Log đầy đủ (người thực hiện, thời điểm, loại dữ liệu đã xóa/giữ).
- Kết quả `COMPLETED` hay `PARTIALLY_RETAINED` do hệ thống tự quyết theo việc hồ sơ có ca SOS hay không; Tâm lý viên chỉ xác nhận thực hiện, không chọn kết quả. Hạn xử lý mặc định 72 giờ kể từ khi Quản trị tạo yêu cầu.
- Nếu TLV phụ trách đã nghỉ/vắng, Quản trị chuyển giao yêu cầu cho TLV dự phòng (nâng quyền theo `FR-ADM-01`).

---

## 5. Phân hệ Cổng Quản lý — Dashboard Ẩn danh (`FR-MGR`)

> **Phạm vi vai trò (D10, D11):** `MANAGER` **chỉ** xem Dashboard thống kê định lượng ẩn danh trong **phạm vi phòng ban / Khối / toàn công ty được Quản trị gán (`MANAGER_SCOPE`, `D34`)**. `MANAGER` **không** thấy danh sách nhân viên, không tạo tài khoản, không đổi cấu hình, không nhận thông báo SOS. Tài khoản `MANAGER` không dùng được Chat AI, Tự đánh giá hay Game (`D33`). Tổng nhân sự trên Dashboard chỉ đếm tài khoản `EMPLOYEE`.

### `FR-MGR-01`: Dashboard Thống kê Sức khỏe Tâm lý Định lượng Ẩn danh
- **User Story:** *Là một Quản lý, tôi muốn xem thống kê tháng/quý về tỷ lệ nhân viên tự vấn AI, số lượt gửi Tâm lý viên và phân bổ đánh giá vấn đề tâm lý trong phạm vi phụ trách để nắm sức khỏe tinh thần tổ chức mà vẫn đảm bảo tuyệt đối quyền riêng tư cá nhân.*
- **Bộ lọc kỳ & phạm vi (D6, D16):**
  - **Toàn công ty** (chỉ người được gán phạm vi `COMPANY`, `D34`): cho phép kỳ **Tuần / Tháng / Quý / Khoảng ngày tùy chọn** (kèm so sánh % so với kỳ liền trước). Với kỳ **Tuần** và **Khoảng ngày tùy chọn**, chỉ hiện số sử dụng (nhóm chỉ số 1 và 5); nhóm 2, 3, 4 chỉ xem theo Tháng hoặc Quý, vì hai kỳ chồng lấn trừ nhau có thể chỉ ra một người (`D49`).
  - **Theo Phòng ban hoặc Khối:** chỉ cho phép kỳ **Tháng** hoặc **Quý** (chặn Tuần và khoảng ngày ngắn để tránh suy ra cá nhân); chỉ trong phạm vi `MANAGER_SCOPE` của người xem.
  - **Khối (`DEPARTMENT_GROUP`)** là nhóm phòng ban do Quản trị cấu hình để gộp các phòng nhỏ (quy mô mục tiêu 100–500 nhân viên).
- **Quy tắc *k-anonymity theo từng ô* (bất biến):**
  - Ngưỡng k mặc định **5**, cấu hình được nhưng không thấp hơn 5.
  - Áp cho **từng ô số liệu** (phòng ban/Khối × nhóm vấn đề × mức độ × kỳ), không chỉ cho quy mô phòng ban: ô có số nhân viên duy nhất $< k$ hiển thị **"<5"** hoặc gộp vào **"Khác / Toàn công ty"**.
  - **Ẩn bù (complementary suppression):** nếu chỉ một ô bị ẩn mà có thể suy ra bằng phép trừ từ tổng, hệ thống ẩn thêm ít nhất một ô liền kề. Nhiều ô bị ẩn mà tổng của chúng chỉ khớp một cách chia (ví dụ hai ô `<5` có tổng 2) thì cũng ẩn thêm.
  - **Chặn phép trừ chéo giữa các kỳ:** không cho kỳ ngắn nằm lọt trong kỳ dài đã xem trong cùng phiên lọc phòng ban/Khối; không cho tùy chọn khoảng ngày ở cấp này.
  - **Không có chiều phân tích theo từng Tâm lý viên** (không biểu đồ, không bộ lọc, không xuất theo TLV).
  - Số liệu tổng toàn công ty không bị làm tròn theo ô nhỏ.
- **Danh mục Chỉ số & Biểu đồ Định lượng (100% không văn bản tự do, không PII):**

| Nhóm chỉ số | Chỉ số cụ thể | Hình thức hiển thị |
|---|---|---|
| **1. Độ phủ & Mức độ sử dụng Tự vấn AI** | • Số nhân viên duy nhất đã tự vấn AI (`Unique Employees`) & `% độ phủ / tổng nhân sự Active`<br>• Tổng số phiên chat AI (`Total Sessions`) & trung bình phiên/nhân viên | KPI Cards + Biểu đồ cột/đường theo kỳ |
| **2. Chuyển tiếp tới Tâm lý viên** | • Tổng số lượt phiên chat AI được gửi Tâm lý viên (tách số lượng: *Nhân viên chủ động gửi* vs. *Cảnh báo SOS thực tế* — **loại trừ ca `FALSE_POSITIVE`**, D19)<br>• Số bài Tự đánh giá cấu trúc đã nộp<br>• Tỷ lệ chuyển gửi (`(Submitted + Confirmed SOS) / Total AI Sessions`, mẫu số tính mọi phiên có $\ge 1$ tin nhắn nhân viên kể cả phiên nội bộ đã xóa, D20) & Số nhân viên duy nhất đã gửi TLV | KPI Cards + Biểu đồ cột chồng theo kỳ |
| **3. Phân bổ Đánh giá Vấn đề Tâm lý** *(từ Phiếu Đánh giá chuẩn hóa, D20)* | • Phân bổ theo **9 Nhóm vấn đề** (đếm theo hồ sơ có gắn nhãn trong kỳ)<br>• Phân bổ theo **5 Mức độ cần hỗ trợ** (`L1_STABLE` → `L5_CRITICAL`) — tính theo **Phiếu đánh giá MỚI NHẤT trong kỳ của mỗi hồ sơ** | Biểu đồ thanh ngang (Top vấn đề) + Biểu đồ Donut |
| **4. Tiến triển & Hiệu quả Hỗ trợ** | • Phân bổ theo **5 Trạng thái tiến triển** (tính theo **Phiếu đánh giá MỚI NHẤT trong kỳ của mỗi hồ sơ**, D20)<br>• Tỷ lệ hồ sơ cải thiện/ổn định theo kỳ (giữ Snapshot phòng ban/Khối tại thời điểm phát sinh)<br>• Số Kế hoạch hỗ trợ đang triển khai (tổng, không tách theo TLV) | Biểu đồ đường xu hướng (Trendline) + KPI Cards |
| **5. Mức độ sử dụng Thư giãn & Trò chơi** *(tổng quát)* | • Tổng số lượt hoàn thành bài thư giãn 1 phút & tổng lượt tham gia 6 trò chơi (tách biệt hoàn toàn khỏi chỉ số đánh giá tâm lý) | Thẻ phụ tham khảo mức độ tương tác |

> *Lưu ý (D6):* chỉ số "thời gian phản hồi trung bình của đội ngũ Tâm lý viên" **không** hiển thị trên Dashboard Quản lý vì có thể suy ra khối lượng/ca của từng TLV; nếu cần theo dõi SLA, chỉ hiển thị ở mức tổng toàn đội, không theo từng TLV.

### `FR-MGR-02`: Xuất Báo cáo Thống kê Ẩn danh (PDF / CSV)
- Cho phép Quản lý xuất bảng số liệu và biểu đồ của kỳ/phạm vi đang lọc ra **PDF** hoặc **CSV**.
- **Ràng buộc bắt buộc:** Tệp xuất tuân thủ y hệt **Zero-PII**, **Zero Free-text** và **k-anonymity theo từng ô**; áp đúng giới hạn kỳ (Tháng/Quý) và phạm vi `MANAGER_SCOPE` như màn hình; mọi thao tác xuất ghi Audit Log.

---

## 5B. Phân hệ Cổng Quản trị (`FR-ADM`)

> **Phạm vi vai trò (D10, D11):** `ADMIN` quản trị tài khoản, phân công Tâm lý viên, phòng ban/Khối, cấu hình hệ thống, tiếp nhận yêu cầu xóa sớm và nhận thông báo **không nội dung** về ca SOS chưa xử lý. `ADMIN` **không** xem được nội dung chat, bài đánh giá, ghi chú chuyên môn, và **không xem Dashboard** (việc của `MANAGER`). Mỗi tài khoản đúng một vai trò (`D33`).

### `FR-ADM-01`: Giám sát Ca SOS chưa xử lý & Chuyển giao quyền (không nội dung)
- **Thông báo không nội dung (D3):** Khi cả Tâm lý viên chính và dự phòng chưa tiếp nhận ca SOS sau X phút **giờ làm việc**, Quản trị nhận thông báo In-app (+ Email trung tính) dạng *"Có một ca hỗ trợ khẩn đang chờ xử lý quá thời hạn"* — **không** kèm tên nhân viên, nội dung chat hay mã phiên có thể suy ra danh tính. Quản trị chỉ thấy (`GET /admin/sos-escalations`): trạng thái, thời gian chờ và **tên hai Tâm lý viên** của ca quá hạn để biết nhắc ai; không có id ca hay id nhân viên (tên hai Tâm lý viên có thể thu hẹp tập ứng viên theo phân công — đánh đổi đã chấp nhận).
- **Đánh dấu TLV chính vắng mặt / Chuyển giao (D5):** đánh dấu `is_absent = true` chỉ làm ca SOS bỏ qua người vắng khi định tuyến (`D44`). Muốn TLV dự phòng được **nâng quyền đầy đủ** trên hồ sơ, Quản trị thực hiện **Chuyển giao** (đưa TLV dự phòng lên chính, chọn người thay); trước đó họ chỉ thấy phiên SOS được định tuyến. Chuyển giao gửi thông báo trung tính cho nhân viên và người nhận (`FR-NOTIF-02`) và ghi Audit Log (`actor`, `target`, thời điểm), không ghi nội dung.
- **Tiêu chí nghiệm thu:**
  - [ ] Quản trị không có API/giao diện nào trả về nội dung chat hoặc danh tính nhân viên của ca SOS.
  - [ ] Trước khi nâng quyền, TLV dự phòng chỉ truy cập được đúng phiên SOS định tuyến cho mình (test 403 với hồ sơ khác).

### `FR-ADM-02`: Tiếp nhận & Theo dõi Yêu cầu Xóa sớm của Người nghỉ việc (D13)
- Người đã nghỉ việc (tài khoản `DEACTIVATED`, hồ sơ `FROZEN_OFFBOARDED`) gửi yêu cầu xóa dữ liệu qua kênh được cấp (email trung tính tới địa chỉ hỗ trợ dữ liệu/HR); Quản trị tạo `ERASURE_REQUEST` (`RECEIVED`) — **không xem nội dung hồ sơ**.
- Quản trị chuyển yêu cầu cho TLV thực hiện; theo dõi trạng thái `RECEIVED -> IN_PROGRESS -> COMPLETED` / `PARTIALLY_RETAINED` và hạn xử lý (`erasure_due_hours`, mặc định **72 giờ**, cấu hình được; pháp chế xác nhận trước go-live). Tạo được yêu cầu cho mọi người đã nghỉ việc, kể cả người không có hồ sơ, để màn hình Quản trị không cho biết ai có hồ sơ tâm lý.
- **Chính sách mặc định (`D25`):** Xóa/ẩn danh toàn bộ dữ liệu định danh tâm lý; **giữ lại tối thiểu metadata & biên bản xác nhận xử lý ca SOS (`SOS_ESCALATION`, không nội dung chat) trong `erasure_legal_retention_months = 24` tháng** (`PARTIALLY_RETAINED`), các dữ liệu tâm lý khác xóa sạch; luôn giữ nguyên `ANONYMIZED_STAT_EVENT`.

### `FR-ADM-03`: Quản trị Tài khoản Nhân sự & Gán cứng Tâm lý viên Phụ trách
- **Tạo tài khoản lẻ:**
  - Nhập: Họ tên, Email công ty (duy nhất), **Số điện thoại & Email liên hệ riêng (tùy chọn — phục vụ liên lạc khẩn ca nặng, D17)**, **đúng một** Vai trò (`EMPLOYEE` / `PSYCHOLOGIST` / `ADMIN` / `MANAGER`, `D33`), Phòng ban. Tâm lý viên là **nhân sự nội bộ** có email công ty (D1).
  - Nếu vai trò là `EMPLOYEE`: **Bắt buộc có Phòng ban và chọn 1 Tâm lý viên chính và 1 Tâm lý viên dự phòng** (hai người **khác nhau**) từ danh sách Tâm lý viên đang `ACTIVE`.
  - Nếu vai trò là `MANAGER`: bắt buộc gán phạm vi `MANAGER_SCOPE` (toàn công ty, hoặc một hay nhiều Phòng ban/Khối).
  - Đổi vai trò: chỉ khi tài khoản còn `PENDING`.
  - Lưu -> Tự động sinh mã mời kích hoạt 1 lần hạn **72 giờ** và gửi email kích hoạt tức thì.
- **Import hàng loạt từ CSV / Excel (`.csv`, `.xlsx`):**
  - Cung cấp tệp mẫu chuẩn gồm các cột: `full_name`, `email`, `phone_number` (tùy chọn), `personal_email` (tùy chọn), `department_code`, `role`, `primary_psychologist_email`, `backup_psychologist_email`, `manager_scope_codes` (bắt buộc với vai trò `MANAGER`; nhiều mã ngăn bằng `;`, `COMPANY` là toàn công ty). Tối đa 500 dòng mỗi tệp. Cột `role` chỉ nhận một vai trò.
  - **Bước xem trước & kiểm lỗi (Dry-run Validation):** Kiểm tra trùng email, định dạng email, mã phòng ban hợp lệ, email Tâm lý viên chính và dự phòng tồn tại, đang `ACTIVE` và **khác nhau**; mỗi dòng đúng một vai trò; liệt kê rõ dòng lỗi để sửa trước khi xác nhận nhập.
  - Kết quả kiểm tra có hiệu lực 30 phút. Khi xác nhận, hệ thống kiểm tra lại; còn một dòng lỗi thì không tạo tài khoản nào.
  - Xác nhận nhập -> Tạo hàng loạt tài khoản `PENDING`, sinh mã mời 72 giờ và gửi email kích hoạt.
- **Chuyển giao Tâm lý viên phụ trách (Handover):**
  - Quản trị có thể chuyển 1 nhân viên (hoặc chuyển hàng loạt toàn bộ nhân viên của Tâm lý viên A khi nghỉ phép dài hạn/nghỉ việc) sang Tâm lý viên B; có thể đổi TLV chính, TLV dự phòng hoặc cả hai (luôn giữ hai người khác nhau). Khi người nhận đang giữ vai còn lại của cùng nhân viên (VD nâng dự phòng lên chính), Quản trị phải chọn thêm người lấp vai trống.
  - Chuyển hàng loạt gồm cả nhân viên đã nghỉ còn hồ sơ đóng băng, để luôn có người xử lý yêu cầu xóa sớm.
  - Chuyển toàn quyền xem hồ sơ của nhân viên đó sang Tâm lý viên mới, thu hồi quyền xem của Tâm lý viên cũ, ghi Audit Log và gửi thông báo trung tính cho nhân viên & Tâm lý viên mới.
  - Chỉ Quản trị mới có quyền chuyển giao; nhân viên không tự đổi.
- **Khóa tài khoản (Offboarding):**
  - Khi Quản trị khóa tài khoản một nhân viên nghỉ việc (`DEACTIVATED`):
    1. Hủy lập tức mọi phiên đăng nhập hiện hành của nhân viên.
    2. Chuyển Hồ sơ hỗ trợ (nếu có) sang trạng thái `FROZEN_OFFBOARDED` và tính mốc `purge_scheduled_at = now() + retention_months` (mặc định **12 tháng**).
    3. Không thể khóa tài khoản Tâm lý viên nếu người đó vẫn còn nhân viên đang phụ trách **với vai trò chính hoặc dự phòng** (bắt buộc thực hiện **Chuyển giao** toàn bộ sang Tâm lý viên khác trước).
    4. Sau khi khóa, người nghỉ việc có thể gửi **yêu cầu xóa sớm** (`FR-ADM-02`).
    5. Không thể tự khóa chính mình hoặc khóa Quản trị `ACTIVE` cuối cùng.
    6. Màn hình và phản hồi API không cho Quản trị biết người vừa khóa có hồ sơ tâm lý hay không.
- **Mở lại tài khoản (`D35`):**
  - Áp dụng cho tài khoản `DEACTIVATED` của người quay lại làm việc. Quản trị chọn phòng ban và hai Tâm lý viên (hoặc phạm vi, nếu là Quản lý); vai trò giữ như cũ.
  - Tài khoản về `PENDING`, xóa mật khẩu và đồng thuận cũ, gửi mã mời mới. Hồ sơ `FROZEN_OFFBOARDED` giữ nguyên trạng thái và hạn xóa.
- **Tiêu chí nghiệm thu:**
  - [ ] Tạo hoặc import tài khoản có hai vai trò -> bị từ chối.
  - [ ] Tài khoản vừa khóa -> request kế tiếp từ phiên đang mở bị từ chối ngay.
  - [ ] Mở lại tài khoản -> phải đồng thuận lại mới vào được; hồ sơ cũ vẫn đóng băng.

### `FR-ADM-04`: Quản trị Phòng ban & Khối
- **Khối (`DEPARTMENT_GROUP`):** Quản trị tạo/sửa Khối để gộp các phòng ban nhỏ phục vụ Dashboard (D16); một phòng ban thuộc tối đa một Khối. Quản trị gán phạm vi cho Quản lý (`MANAGER_SCOPE`) theo phòng ban, Khối hoặc toàn công ty (`D34`). Mã Khối và mã phòng ban không được trùng nhau.
- Tạo, sửa tên/mã phòng ban, xem tổng số nhân sự Active trong phòng ban; không cho xóa phòng ban đang có nhân sự hoạt động (chỉ cho vô hiệu hóa sau khi điều chuyển nhân sự).

### `FR-ADM-05`: Quản trị Danh mục Cấu hình Hệ thống
Quản trị có giao diện cấu hình động (mọi thay đổi ghi Audit Log, có hiệu lực ngay không cần triển khai lại mã nguồn):
1. **Danh sách Từ cấm 5 nhóm:** Xem, thêm, sửa, bật/tắt từ khóa và kênh áp dụng (`D31`) theo từng nhóm (Nhóm 1 — Tự hại; Nhóm 2 — Xúc phạm/Thù ghét; Nhóm 3 — Thô tục; Nhóm 4 — 18+/Bạo lực; Nhóm 5 — Spam/Lừa đảo). *Cảnh báo xác nhận 2 bước nếu xóa từ khóa thuộc Nhóm 1.*
2. **Ngân hàng Câu hỏi Khai thác Mẫu AI:** Quản lý các thẻ câu hỏi gợi mở nhanh trên khung chat AI.
3. **Ngân hàng Câu Luận quẻ (*Gieo quẻ Thầy Mèo*):** Quản lý nội dung câu phán theo 4 nhóm (*Đại Cát*, *Trung Cát/Cát*, *Tình Duyên & Crush*, *Công Việc, Học Tập & Ví Tiền*).
4. **Thông số Vận hành & An toàn:**
   - Danh sách đường dây nóng SOS (mặc định `115` và `Ngày Mai 0963.061.414`).
   - **2 khung giờ gửi Email Digest đầu ca** (mặc định `08:00` và `13:30` giờ Việt Nam).
   - **Hạn mức tạo ảnh AI *Dear Little Me*** (mặc định **3 lượt/ngày/nhân viên**).
   - **Thời hạn lưu trữ đóng băng Offboarding** (mặc định **12 tháng**).
   - **Ngưỡng ẩn danh *k-anonymity*** (mặc định **5**, áp cho từng ô số liệu, không cho đặt thấp hơn 5).
   - **Thời gian leo thang SOS X (`D23`):** mặc định **30 phút làm việc**, **khung giờ làm việc (`working_hours`)** mặc định **T2–T6 `08:00–12:00` & `13:30–17:30`**, và `sos_ai_confirm_timeout_action` mặc định `SEND_TO_PSYCHOLOGIST`.
   - **Quy tắc khóa quyền Báo cáo & chống spam Khu vườn bí mật (D15, D21, D24):** khóa **7 ngày** khi gửi $\ge 3$ báo cáo cùng tác giả trong 24h hoặc $\ge 5$ báo cáo bất kỳ trong 1h; giới hạn tối đa **3 bông hoa/ngày** và **10 lời đáp/ngày** / nhân viên.
   - **Giới hạn lượt nhắn Chat AI (D17):** mặc định **50 lượt nhắn/phiên** (cấu hình được).
   - **Thời hạn xử lý yêu cầu xóa sớm & giữ metadata SOS (`D25`):** `erasure_legal_retention_months` mặc định **24 tháng** (chỉ giữ metadata & biên bản xác nhận `SOS_ESCALATION`, xóa sạch nội dung chat & dữ liệu tâm lý khác).

---

## 6. Phân hệ Thông báo Bảo mật (`FR-NOTIF`)

### `FR-NOTIF-01`: Thông báo In-app Thời gian thực (Real-time)
- Biểu tượng chuông thông báo trên Header cho mọi vai trò, hiển thị badge số chưa đọc, hỗ trợ đánh dấu *"Đã đọc"* từng mục hoặc *"Đánh dấu đọc tất cả"*.
- Nhấn vào mục thông báo điều hướng trực tiếp đến đối tượng liên quan (phiên chat, báo cáo, lịch hẹn, kế hoạch).

### `FR-NOTIF-02`: Ma trận Kênh & Lịch Gửi Thông báo Bảo mật

| Sự kiện | Người nhận | In-app (Real-time) | Email công ty | Nội dung Email mẫu (Trung tính bảo mật) |
|---|---|---|---|---|
| **Cảnh báo SOS Nhóm 1 (Chat AI / Tự đánh giá) sau khi AI xác nhận** | Tâm lý viên chính (rồi dự phòng khi leo thang) | **Có (Ghim ưu tiên đỏ)** | **GỬI NGAY TỨC THÌ (High Priority)**, chỉ chứa liên kết đăng nhập | *"[Ưu tiên khẩn] WorkWell: Có một hồ sơ cần kiểm tra ngay. Vui lòng đăng nhập để xem."* (không tên, không nội dung) |
| **Ca SOS chưa được tiếp nhận quá X phút làm việc (cả chính & dự phòng)** | Quản trị | **Có** | **Gửi ngay trong giờ làm việc** | *"WorkWell: Có một ca hỗ trợ khẩn đang chờ xử lý quá thời hạn."* (không nội dung/danh tính) |
| **Yêu cầu xóa sớm mới / đến hạn xử lý** | Quản trị & TLV thực hiện | Có | Gom đầu ca | *"WorkWell: Có một yêu cầu xử lý dữ liệu đang chờ."* |
| **Cấp mã mời kích hoạt 72h / Quên mật khẩu** | Nhân viên / Người dùng | Không | **GỬI NGAY TỨC THÌ** | *"WorkWell: Hướng dẫn kích hoạt / đặt lại mật khẩu tài khoản của bạn."* |
| **Nhân viên gửi Phiên Chat AI / Nộp bài Tự đánh giá** | Tâm lý viên phụ trách | Có | **Gom đầu ca (08:00 & 13:30)** | *"WorkWell: Bạn có [N] cập nhật mới đang chờ xem trên bảng điều khiển."* |
| **Nhân viên gửi Check-in tiến trình** | Tâm lý viên phụ trách | Có | **Gom đầu ca (08:00 & 13:30)** | *(Gom chung vào Email tổng hợp đầu ca)* |
| **Kế hoạch hỗ trợ đến hạn / quá hạn rà soát** | Tâm lý viên phụ trách | Có | **Gom đầu ca sáng (08:00)** | *(Gom chung vào Email tổng hợp đầu ca sáng)* |
| **Tâm lý viên mời làm bài Tự đánh giá / Đặt lịch hẹn / Cập nhật Kế hoạch** | Nhân viên | Có | **Gom đầu ca (08:00 & 13:30)** | *"WorkWell: Bạn có thông báo mới về lịch hẹn hoặc tiến trình hỗ trợ."* |
| **Nhắc lịch hẹn trong ngày** | Nhân viên & Tâm lý viên | Có | **Gom đầu ca trước giờ hẹn** | *"WorkWell: Bạn có một lịch trao đổi trong hôm nay. Vui lòng đăng nhập để xem chi tiết."* |
| **Chuyển giao / nâng quyền Tâm lý viên** | Nhân viên & TLV mới | Có | **Gom đầu ca (08:00 & 13:30)** | *"WorkWell: Thông tin người phụ trách đồng hành của bạn đã được cập nhật."* |

- **Quy tắc bất biến chống rò rỉ qua Email:** Nội dung Email **tuyệt đối không** chứa tên bệnh lý, từ khóa nhạy cảm, trích đoạn trò chuyện hay nhận xét tâm lý; người dùng bắt buộc đăng nhập WorkWell để xem chi tiết.
