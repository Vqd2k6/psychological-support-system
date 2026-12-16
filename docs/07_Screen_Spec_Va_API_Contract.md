# 07. Đặc tả Màn hình & Hợp đồng API (Screen Spec & API Contract)

> **Mã tài liệu:** `WW-SPEC-07` | **Phiên bản:** `1.6` *(Design-Locked Baseline — Single-Tenant · Nginx Same-Origin + Vite/React SPA + FastAPI · D1–D47)* | **Liên kết:** [← 06. Mô hình Dữ liệu, Phân quyền & NFR](./06_Mo_Hinh_Du_Lieu_Phan_Quyen_Va_NFR.md) · [Mục lục](./README.md) · [08. Thiết kế Kiến trúc & CSDL →](./08_Thiet_Ke_Kien_Truc_Va_CSDL.md) · [09. OpenAPI & Seed Data →](./09_OpenAPI_Va_Seed_Data.md)

Tài liệu này là đầu vào trực tiếp cho đội ngũ **UI/UX, Frontend, Backend, AI Engineer và QA** nhằm thống nhất danh mục màn hình (`SCR-*`), các trạng thái giao diện bắt buộc, hợp đồng REST/SSE API (`/api/v1/...`) và mã lỗi nghiệp vụ (`ERR-*`).

---

## 1. Sơ đồ Điều hướng (Sitemap theo 4 Vai trò)

```mermaid
flowchart TD
    Root["SCR-PUB-01 Cổng Đăng nhập 4 Vai trò"] --> Act["SCR-PUB-02 Kích hoạt Mã mời 72h & Đồng thuận"]
    Root --> Forgot["SCR-PUB-03 Quên & Đặt lại Mật khẩu"]
    Root -.->|"Luôn mở được từ Header"| SOS["SCR-PUB-04 Hỗ trợ Khẩn cấp SOS (115 / Ngày Mai)"]

    Root -->|"EMPLOYEE"| EmpHome["SCR-EMP-01 Trang chủ Nhân viên"]
    EmpHome --> EmpChat["SCR-EMP-02 Chat Tự vấn AI (đang ẩn, D52)"]
    EmpHome --> EmpQuiz["SCR-EMP-03 Trò chuyện (3 câu mở + 12 trắc nghiệm)"]
    EmpHome --> EmpProg["SCR-EMP-04 Lời khuyên, Lịch hẹn, Kế hoạch & Check-in"]
    EmpHome --> EmpRelax["SCR-EMP-05 Thư giãn 1 phút & Chứng chỉ PNG"]
    EmpHome --> EmpGames["SCR-EMP-06..11 Sáu Trò chơi Giải trí Tâm lý (tab Trò chơi)"]
    EmpHome -.->|"Nút tài khoản ở Header"| EmpSet["SCR-EMP-12 Thông tin cá nhân (Hồ sơ / TLV phụ trách / SĐT liên hệ / Đổi MK / Giảm chuyển động)"]

    Root -->|"PSYCHOLOGIST"| PsyDash["SCR-PSY-01 Bảng điều khiển 4 Tab + Ca SOS định tuyến"]
    PsyDash --> PsyCase["SCR-PSY-02 Chi tiết Hồ sơ Độc lập + Tiền sử đợt cũ"]
    PsyCase --> PsyRead["SCR-PSY-03 Đọc Chat AI (Xác nhận SOS) & Báo cáo đánh giá"]
    PsyCase --> PsyEval["SCR-PSY-04 Phiếu Đánh giá chuẩn hóa, Lời khuyên, Lịch & Kế hoạch"]
    PsyDash --> PsyErase["SCR-PSY-05 Xử lý Yêu cầu Xóa sớm (D13)"]

    Root -->|"MANAGER"| MgrDash["SCR-MGR-01 Dashboard Định lượng Ẩn danh (k từng ô)"]
    MgrDash --> MgrExp["SCR-MGR-02 Xuất Báo cáo PDF / CSV Ẩn danh"]

    Root -->|"ADMIN"| AdmSOS["SCR-ADM-01 Giám sát Ca SOS quá hạn (Không nội dung)"]
    Root -->|"ADMIN"| AdmUsers["SCR-ADM-02 Quản trị Nhân sự, Import CSV & Gán TLV"]
    Root -->|"ADMIN"| AdmDepts["SCR-ADM-03 Phòng ban, Khối & MANAGER_SCOPE"]
    Root -->|"ADMIN"| AdmErase["SCR-ADM-04 Tiếp nhận Yêu cầu Xóa sớm"]
    Root -->|"ADMIN"| AdmCfg["SCR-ADM-05 Cấu hình Hệ thống & Audit Log"]
```

---

## 2. Danh mục Đặc tả Màn hình (`SCR-*`)

### 2.1. Nhóm Công khai & Xác thực (`SCR-PUB`)

| Mã màn hình | Route gợi ý | Mô tả & Thành phần chính | Ràng buộc & Trạng thái UI bắt buộc |
|---|---|---|---|
| `SCR-PUB-01` | `/login` | Chọn 1 trong 4 vai trò (`Nhân viên`, `Tâm lý viên`, `Quản lý`, `Quản trị`), nhập Email công ty + Mật khẩu; nút **"Tôi có mã mời"**; nút **"Quên mật khẩu"**; Header cố định nút **"Hỗ trợ ngay"**. | Sai thông tin hoặc sai vai trò trả thông báo trung tính; khóa 15 phút hiện đếm ngược khi sai 5 lần liên tiếp; mỗi tài khoản chỉ vào được đúng khu vực của vai trò mình (`D33`). |
| `SCR-PUB-02` | `/activate` | Nhập Email + Mã mời (`WW-...`) + Mật khẩu mới ($\ge 12$ ký tự) + Xác nhận mật khẩu; hộp **Điều khoản Bảo mật & Cách xử lý thông tin** (8 mục đầy đủ theo `FR-AUTH-02`); ô tích đồng ý bắt buộc. | Nút **Tiếp tục** bị `disabled` cho tới khi tích đồng thuận; báo lỗi rõ nếu mã sai/hết hạn 72h/đã dùng. |
| `SCR-PUB-03` | `/forgot-password` & `/reset-password` | Gửi email yêu cầu đặt lại mật khẩu (token 30 phút dùng 1 lần) & màn hình đặt mật khẩu mới ($\ge 12$ ký tự). | Luôn trả thông báo trung tính *"Nếu email tồn tại, hướng dẫn đã được gửi"* (chống dò tài khoản). |
| `SCR-PUB-04` | `/support` | Màn hình **Hỗ trợ trực tiếp khẩn cấp**: nút gọi `tel:115`, `tel:+84963061414` (Ngày Mai 13:00–20:30 T4–CN), link `duongdaynongngaymai.vn`, miễn trừ không theo dõi 24/7 và thông điệp thời điểm phản hồi theo `working_hours`. | Truy cập được ngay cả khi chưa đăng nhập; tương phản cao; tập trung bàn phím (`tabindex="-1"`) khi tự động mở do SOS. |

### 2.2. Nhóm Cổng Nhân viên (`SCR-EMP`)

| Mã màn hình | Route gợi ý | Mô tả & Thành phần chính | Ràng buộc & Trạng thái UI bắt buộc |
|---|---|---|---|
| `SCR-EMP-01` | `/employee` | Lời chào thân thiện trên ảnh cảnh biển (từ 1024 px khung cao theo màn hình để cả trang, gồm 3 thẻ khu vực, vừa một màn hình laptop; thẻ chào nằm trên tờ giấy trống của ảnh, cá ngựa hiện trọn); 3 thẻ khu vực có icon giấy (*Trò chuyện*, *Thư giãn*, *Lịch hẹn & Tiến trình*). Tên Tâm lý viên phụ trách nằm ở `SCR-EMP-12`. | Thanh điều hướng 5 mục (Trang chủ, Trò chuyện, Tiến trình, Thư giãn, Trò chơi; thêm *Trợ lý AI* khi bật lại chat AI, `D52`) dưới cùng (Mobile) / thanh bên trái thu gọn được (từ 768 px); Header một hàng có chuông thông báo real-time, nút chuyển Dark/Light mode, nút tài khoản mở *Thông tin cá nhân* và *Đăng xuất*. |
| `SCR-EMP-02` | `/employee/chat`; phiên cũ ở `/employee/chat-history/:sessionId?` | **Đang ẩn (`D52`):** `/employee/chat` chuyển sang `SCR-EMP-03`; `/employee/chat/:id` chuyển sang trang phiên cũ, nơi chỉ đọc, đổi tên, gửi, thu hồi và xóa, không có ô nhập; mở từ *Thông tin cá nhân* khi nhân viên còn phiên cũ. **Khi bật lại:** từ 768 px khung vừa một màn hình, ô nhập luôn ở đáy. Cột lịch sử cuộn riêng: nút *Cuộc trò chuyện mới*, 2 tab (*Lưu nội bộ* / *Đã gửi TLV*), chia nhóm *Hôm nay* / *7 ngày qua* / *Cũ hơn* (giờ Việt Nam), mỗi phiên `PRIVATE` có menu **"⋯"** (*Đổi tên*, *Xóa vĩnh viễn*), chân cột có link *Làm bài tự đánh giá*. Khung chat: banner minh bạch AI hiện đầy đủ khi phiên chưa có tin, sau đó thu vào nút **(i)** cạnh tiêu đề (câu báo AI gói miễn phí của bản demo luôn hiện); 3–5 thẻ câu hỏi gợi ý mẫu; vùng hội thoại streaming; bộ đếm lượt nhắn (`x/50`); trên thanh tiêu đề: nút **"Gửi cho Tâm lý viên"** (mở modal xác nhận đồng thuận), nút **"Thu hồi"** (chỉ khi `SUBMITTED` & chưa đọc & không phải SOS) và menu **"⋯"** của phiên `PRIVATE`. | Khi dính Nhóm 1: khóa ô nhập, nhúng ngay khối SOS (`SCR-PUB-04`) trong vùng hội thoại cuộn được (không bị khung cố định cắt mất), hiện trạng thái *"Đang xử lý an toàn"*, nút *"Tiếp tục khi bạn thấy an toàn"*. Không chặn từ ngữ Nhóm 2–5 (D31). Khi đạt 50 lượt: khóa gửi thêm, gợi ý lưu/gửi/mở phiên mới (lọc Nhóm 1 vẫn chạy trước giới hạn, D42). Sự kiện `reply_failed`: hiện thông báo AI tạm bận kèm đường dây nóng và nút *"Thử lại"*. Đóng tab giữa chừng không làm mất câu trả lời hay ca SOS. |
| `SCR-EMP-03` | `/employee/assessment` | Tên hiển thị **"Trò chuyện"** (`D53`). Lời chào, lời báo ai sẽ đọc (`D40`) và câu mở 1 -> câu mở 2 -> đoạn chuyển -> 12 câu trắc nghiệm từng câu một, có thanh *"Câu n/12"* (5 mức + 2 tùy chọn đặc biệt) -> câu chia sẻ bổ sung, nút *"Hoàn tất"* -> hộp *"Xác nhận gửi câu trả lời"* -> màn hoàn thành có liên kết *Tiến trình* và nút *"Trò chuyện tiếp lần nữa"*. | Câu mở để trống vẫn đi tiếp; câu trắc nghiệm phải chọn. Rời ô nhập hoặc bấm đi tiếp gọi `PUT /assessments/open-answers/{position}`: dính Nhóm 1 thì tạm dừng và hiện khối SOS ngay, kể cả khi chưa gửi. Rời trang khi làm dở thì hỏi lại. |
| `SCR-EMP-04` | `/employee/progress` | Hiển thị **Hồ sơ đợt hiện tại**: trạng thái các phiên chat/bài đánh giá đã gửi, mục **Lời khuyên & Nhắn nhủ từ Tâm lý viên** (1 chiều, không có ô reply chat), **Lịch trao đổi** (giờ VN), **Kế hoạch hỗ trợ 2 chiều** & biểu mẫu **Gửi cập nhật tiến trình (Check-in)**; mục thu gọn xem lịch sử các đợt trước (chỉ đọc). | Empty State thân thiện khi chưa từng gửi phiên nào; khóa form Check-in khi hồ sơ đã `ARCHIVED`. |
| `SCR-EMP-05` | `/employee/relax` & `/certificates` | Thanh tiến độ `Hôm nay bạn đã hoàn thành X / 3 hoạt động` + 3 thẻ hoạt động (*Uống nước* 3 ngụm tương tác, *Hít thở* 48s trong khung `scene-breath` với vòng tròn 4 nhịp × 4s, *Vận động nhẹ* 60s qua 3 hiệp minh họa cá ngựa); 2 bài cũ (*Để ý xung quanh*, *Viết tự do*) tạm ẩn. Hoàn thành xong tự cấp chứng chỉ, chuyển sang `/employee/certificates` bắn pháo hoa icon giấy và mở ngay cửa sổ xem chứng chỉ vừa nhận. Trang chứng chỉ: *Xem chứng chỉ* ngay trên web (cùng ảnh với bản tải), tải PNG, xóa chứng chỉ. | Tắt hoạt ảnh thở, uống nước, vận động và pháo hoa khi giảm chuyển động (hệ điều hành hoặc Cài đặt); pháo hoa không nhận chuột, trình đọc màn hình bỏ qua, lời chúc mừng nằm ở tiêu đề cửa sổ; có nút *Để lúc khác* để dừng bất kỳ lúc nào và nút *Thử lại* nếu lưu chứng chỉ gặp lỗi mạng. |
| `SCR-EMP-06` | `/employee/games/dear-little-me` | Album giấy màu cát viền sóng biển, 2 khung ảnh Polaroid + lời nhắn viết tay ($\le 600$ ký tự); phần *Hoàn thiện* hiện khi có ít nhất 1 ảnh, gồm **"Trang trí"** (cửa sổ hiện đúng bưu thiếp, kéo sticker giấy cắt từ khay vào thiệp hoặc bấm để thêm, tối đa 12, phím mũi tên để dời, × / *Delete* để gỡ, chọn màu băng keo, **"Trang trí mẫu"** / **"Bỏ hết trang trí"**) và **"Xem trước bưu thiếp"**; **Modal đồng thuận riêng trước lần đầu dùng AI** (D7); hiển thị số lượt AI còn lại (`x/3`), thanh tiến trình sinh ảnh, fallback *"Tải ảnh ngày bé thủ công"*, nút **"Tải bưu thiếp PNG"** & **"Làm lại"**. | Nếu từ chối đồng thuận AI: không gọi bất kỳ API AI nào, chuyển thẳng chế độ tự tải 2 ảnh; hiện nhãn *"Ảnh tự động xóa trên máy chủ sau tối đa 15 phút"*. Máy chủ chưa bật tạo ảnh (`aiEnabled=false`) thì không có nút AI, chỉ còn tự tải 2 ảnh. **Giai đoạn thử** dùng khóa API AI Studio (gói miễn phí) như chat: bản build có `VITE_FREE_AI_NOTICE` thêm cảnh báo trong modal đồng thuận rằng Google có thể lưu và xem ảnh, chỉ dùng ảnh khuôn mặt tổng hợp. |
| `SCR-EMP-07` | `/employee/games/blend-your-mood` | 6 thẻ trái cây + ô nhập cảm xúc ($\le 50$ ký tự) + cối giấy tương tác trên nền cát biển + bộ đếm mục tiêu dầm (`min 10`, `+4` mỗi trái cây thêm, kể cả hoa quả trôi nổi ném thêm lúc đang dầm) và thanh `<progress>` + nút START / Dầm tiếp -> chuyển động rót sinh tố ra ly và thẻ **Lời chúc tươi mát**. | Nút START `disabled` khi chưa chọn trái cây; hỗ trợ click/touch/phím Space; tắt hoạt ảnh rót/bắn giọt khi bật Giảm chuyển động nhưng vẫn hiển thị trọn vẹn ly thành phẩm và lời chúc. |
| `SCR-EMP-08` | `/employee/games/fortune` | 4 màn hình nối tiếp (Mở đầu -> Nhập tên, ngày sinh tự tính Cung hoàng đạo & Con giáp, tâm trạng, nỗi lo -> Lắc ống xăm 3 lần nút bấm / cảm biến `DeviceMotion` -> Thẻ quẻ giấy kiểu Seahorses kèm thanh gỗ xăm, Thầy Mèo, dấu mộc tròn & Tải PNG `1080×1920` / Gieo lại / Đổi thông tin); Thầy Mèo ngồi dưới mái chùa màu biển. | Xin quyền cảm biến trên iOS Safari; fallback mượt sang nút *"Lắc!"* nếu không có cảm biến. |
| `SCR-EMP-09` | `/employee/games/secret-garden` | Rạn san hô SVG gồm 4 khu cuộn ngang (*Rạn san hô*, *Rừng rong biển*, *Bãi cát vàng*, *Hang đá ngầm*; nút *Khu trước/Khu tiếp theo*, chấm chỉ khu) với cá, cua, tôm, sứa, cá ngựa và bong bóng chuyển động; bộ đếm hoa nở; mỗi bông nằm đúng vị trí đã trồng. *Trồng bông hoa*: khay 10 loài hoa biển, kéo thả vào rạn (hoặc bấm để đặt vào chỗ trống), hộp thoại lời nhắn $\le 280$ ký tự, lượt còn lại `x/3`; loài mang sang từ *Khu vườn nhỏ* đứng đầu khay. *Hái bông hoa*: bông hái được phát sáng, chạm một bông -> hỏi lại -> thẻ lời nhắn (Thả tim, Gửi lời đáp tối đa 1 lần/hoa & 10 lần/ngày, Báo cáo), bông rời rạn với mọi người, tối đa 3 bông/ngày (D51). Nút phụ *Giỏ hoa đã hái*, *Hộp thư lời đáp*, *Lịch sử hoa đã trồng* (nút *"Xóa bông hoa"*, nhãn *"Đang nở trên rạn"* / *"Đã có đồng nghiệp hái"* / *"Bài này đã bị ẩn khỏi khu vườn chung"*). | Bộ lọc 5 nhóm + Regex liên hệ; dính Nhóm 1 hiện popup dịu dàng + SOS (ẩn danh); bị khóa báo cáo 7 ngày hiện *"Tính năng báo cáo tạm thời không khả dụng"*. |
| `SCR-EMP-10` | `/employee/games/energy-map` | Khung ngang 16:9 (dọc trên Mobile): bản đồ vòng nước (bãi cát ở giữa ra biển sâu) + avatar chibi + tối đa 12 bong bóng bấm sửa/xóa; bảng điều khiển thêm bong bóng ($\le 24$ ký tự, 6 màu), modal *Gợi ý ngẫu nhiên*, nút *Lưu bản đồ PNG* & *Làm lại*. | Khóa nút `+ Thổi bong bóng` khi đủ 12 bong bóng. |
| `SCR-EMP-11` | `/employee/games/mini-garden` | Hũ thủy tinh trên kệ dưới nước, bên cạnh là bảng chăm sóc. Chọn 1 trong 10 gói hạt giống (cùng loài với Khu vườn bí mật) -> 4 giai đoạn (Mầm -> Nhú mầm -> Lớn lên -> Nở), mỗi lần lớn qua 3 bước: *Giữ để thổi bong bóng* (3 bong bóng, thả sớm thì vỡ; Enter thổi một bong bóng đầy), *Rắc dinh dưỡng*, *Bật đèn ấm*. Mục *Bạn trong hũ*: ốc sên, cua đỏ, cá ngựa và cá vàng dọn tới theo giai đoạn. Hoa nở: *Trồng sang Khu vườn bí mật* (mở khay trồng với loài này đứng đầu) / *Gieo một mầm mới*. | Chỉ chạy ở trình duyệt, không gọi API ngoài lượt chơi; tiến độ lưu theo tài khoản trong trình duyệt và bị xóa khi đăng xuất. |
| `SCR-EMP-12` | `/employee/settings` (mở từ nút tài khoản, nhãn *Thông tin cá nhân*) | Hồ sơ chỉ đọc (Họ tên, Email công việc, Phòng ban); **Tâm lý viên chính** & **Tâm lý viên dự phòng** (kèm chú thích quyền TLV dự phòng, không có nút đổi); công tắc **Giảm chuyển động**; cập nhật **Số điện thoại liên hệ** & **Email liên hệ riêng (tùy chọn)** (ghi chú chỉ hiển thị cho Tâm lý viên khi cần liên lạc khẩn/ca nặng); Đổi mật khẩu; Xem lại Điều khoản bảo mật đã đồng thuận. | Validate định dạng SĐT Việt Nam/quốc tế; đổi MK hủy phiên thiết bị khác. |

### 2.3. Nhóm Cổng Tâm lý viên (`SCR-PSY`)

| Mã màn hình | Route gợi ý | Mô tả & Thành phần chính | Ràng buộc & Trạng thái UI bắt buộc |
|---|---|---|---|
| `SCR-PSY-01` | `/psychologist` & `/psychologist/sos-escalations/:id` | Banner đỏ ghim trên cùng nếu có ca `SOS_ESCALATED` chưa có kết luận, kèm nút **"Tiếp nhận"** (D32); 4 thẻ KPI tổng quan; 4 Tab (**Tổng quan / Hồ sơ đang mở**, **Báo cáo & Phiên chat**, **Kế hoạch hỗ trợ** [tự gắn nhãn *Quá hạn / Rà soát hôm nay / Đang thực hiện*], **Hồ sơ lưu trữ & Đóng băng**) + mục **"Ca SOS"** (danh sách `GET /psychologist/sos-escalations`, mở chi tiết, **Tiếp nhận**, **Kết luận**; TLV dự phòng chỉ thấy ca từ lúc leo thang tới mình) và chuông thông báo (đọc/đánh dấu đã đọc, kéo từ M3 lên M2). | Chỉ hiển thị nhân viên mình là TLV chính; mục dự phòng chỉ hiển thị đúng phiên SOS được định tuyến (không lộ hồ sơ khác). |
| `SCR-PSY-02` | `/psychologist/cases/:caseId` | Header hiển thị tên NV, phòng ban, mã hồ sơ đợt hiện tại, **Thông tin liên hệ trực tiếp (Email công ty, SĐT, Email riêng)** nổi bật khi ca nặng/SOS; nút *"Cấp lại mã mời"* (nếu `PENDING`), *"Mời làm bài Tự đánh giá"*; các khối: Phiên chat & Bài đánh giá thuộc đợt này, **Lời khuyên & Nhắn nhủ**, Lịch trao đổi, Kế hoạch 2 chiều, Check-in, Ghi chú chuyên môn bảo mật, Nhật ký hồ sơ (Audit Log), nút **"Lưu trữ hồ sơ (Đóng cứng)"**; Tab/Drawer **"Tiền sử các hồ sơ đợt trước (Chỉ đọc)"**. | Hồ sơ `ARCHIVED` hoặc `FROZEN_OFFBOARDED` chuyển toàn bộ form sang chế độ **Chỉ đọc (Read-only)**; nút *"Lưu trữ hồ sơ"* bị khóa hoặc cảnh báo nếu chưa có ít nhất 1 Phiếu Đánh giá chuẩn hóa. |
| `SCR-PSY-03` | `/psychologist/cases/:caseId/submissions/:id` | Xem toàn văn Phiên chat AI (highlight tin nhắn kích hoạt Nhóm 1) + khung **AI Signal Summary** (kèm miễn trừ) HOẶC Báo cáo 2 câu mở + 12 câu trắc nghiệm (hiển thị số câu *"Chưa sẵn sàng trả lời"*); nút **"Đánh dấu đã đọc"**; với phiên `SOS_ESCALATED`, nút **"Tiếp nhận"** (dừng đồng hồ leo thang, D32) và khối bắt buộc **"Xác nhận kiểm tra SOS"** (`CONFIRMED_RISK` vs. `FALSE_POSITIVE`). | Khi TLV dự phòng mở ca SOS định tuyến: chỉ xem được đúng phiên chat này + thông tin SĐT/Email liên hệ + nút Tiếp nhận & Xác nhận SOS (không thấy tab tiền sử/ghi chú khác). |
| `SCR-PSY-04` | *(Tích hợp trên `SCR-PSY-02` / Modal)* | Biểu mẫu **Phiếu Đánh giá chuẩn hóa** (9 Nhóm vấn đề multi-select, 5 Mức độ `L1`–`L5`, 5 Trạng thái tiến triển — không có ô văn bản tự do đồng bộ lên Dashboard) kèm lịch sử các đợt đánh giá trong hồ sơ; Biểu mẫu gửi **Lời khuyên & Nhắn nhủ**; Biểu mẫu **Đặt lịch trao đổi** (giờ VN tương lai) & **Kế hoạch hỗ trợ 2 chiều**. | Validate ngày lịch hẹn $> \text{now()}$; validate chọn ít nhất 1 Nhóm vấn đề trước khi lưu Phiếu đánh giá. |
| `SCR-PSY-05` | `/psychologist/erasure-requests` | Danh sách `ERASURE_REQUEST` được Quản trị chuyển sang; nút **"Thực hiện xóa/ẩn danh dữ liệu định danh"** (kèm xác nhận 2 bước). Kết quả tự động: hồ sơ có ca SOS -> `PARTIALLY_RETAINED` (giữ metadata 24 tháng, D25), không có -> `COMPLETED`; Tâm lý viên không chọn kết quả. | Chỉ hiển thị yêu cầu thuộc hồ sơ mình phụ trách (hoặc đã được Quản trị chuyển giao). |

Đường dẫn trong thông báo (`targetRoute`) và email trỏ đúng các route trên: bài gửi mới -> `/psychologist/cases/:caseId/submissions/:id` (cả phiên chat lẫn bài tự đánh giá); ca SOS -> `/psychologist/sos-escalations/:id`; việc khẩn của Quản trị -> `/admin/sos-monitor`.

### 2.4. Nhóm Cổng Quản lý (`SCR-MGR`)

| Mã màn hình | Route gợi ý | Mô tả & Thành phần chính | Ràng buộc & Trạng thái UI bắt buộc |
|---|---|---|---|
| `SCR-MGR-01` | `/manager/dashboard` | Bộ lọc **Phạm vi** (theo `MANAGER_SCOPE` được gán: Toàn công ty / Khối / Phòng ban) & bộ lọc **Kỳ** (Toàn công ty: *Tuần/Tháng/Quý/Tùy chọn*, riêng *Tuần/Tùy chọn* chỉ hiện số sử dụng, `D49`; Phòng ban/Khối: **chỉ *Tháng/Quý***); KPI Cards (*Unique Employees*, *% Độ phủ*, *Total AI Sessions*, *Lượt gửi TLV chủ động*, *Ca SOS xác nhận*, *Bài Tự đánh giá*); Biểu đồ Top 9 Nhóm vấn đề, Donut 5 Mức độ hỗ trợ (Phiếu mới nhất/hồ sơ), Trendline Tiến triển, Thẻ phụ Thư giãn/Game. | Ô có $< k$ nhân viên hiển thị **`<5`** kèm tooltip giải thích *k-anonymity* và **ẩn bù** ô liền kề; tuyệt đối **không** có bộ lọc/biểu đồ theo Tâm lý viên, **không** có danh sách nhân viên, **không** có văn bản tự do. |
| `SCR-MGR-02` | *(Modal từ `SCR-MGR-01`)* | Chọn định dạng **PDF** hoặc **CSV**, xem trước phạm vi kỳ/phòng ban và tải tệp báo cáo ẩn danh. | Áp dụng chính xác cùng quy tắc *k-anonymity* từng ô & ghi Audit Log mỗi lần xuất. |

Giao diện hiện tại khác bảng trên ở hai điểm. Thứ nhất, mức độ và tiến triển vẽ bằng thanh ngang thay cho donut, để ô `<5` hiện bằng chữ mà không cần vẽ phần nào. Thứ hai, cách đọc `<5` và `Ẩn bảo mật` là chú thích hiện sẵn dưới dashboard, không phải tooltip (tooltip chỉ hiện khi rê chuột, trên điện thoại không xem được). Khối **Xu hướng 6 tháng** vẽ hai đường riêng (nhân viên dùng trợ lý AI; tỷ lệ hồ sơ *Đang cải thiện* hoặc *Đã ổn định* trên cả dãy tiến triển) cho 6 tháng gần nhất của phạm vi đang chọn, kèm bảng số. Mỗi tháng là một lần gọi `overview` kỳ `MONTH`, nên ghi 6 dòng `DASHBOARD_VIEWED`; tháng có số bị che làm đứt đường. Ngoài ra, phạm vi Toàn công ty với kỳ Tuần hoặc Tùy chọn thay khối số liệu hỗ trợ tâm lý bằng câu *"Số liệu về hỗ trợ tâm lý chỉ xem theo Tháng hoặc Quý để bảo vệ riêng tư"* và nút *"Xem theo tháng"* (`D49`).

### 2.5. Nhóm Cổng Quản trị (`SCR-ADM`)

| Mã màn hình | Route gợi ý | Mô tả & Thành phần chính | Ràng buộc & Trạng thái UI bắt buộc |
|---|---|---|---|
| `SCR-ADM-01` | `/admin/sos-monitor` | Danh sách **Ca SOS quá hạn chưa được tiếp nhận** (chỉ hiển thị: số lượng ca chờ, thời gian đã chờ theo giờ làm việc, trạng thái leo thang chính/dự phòng, nút nhắc/liên hệ TLV & đánh dấu TLV vắng mặt) kèm **tên hai Tâm lý viên** của ca quá hạn. | **Zero-PII & Zero-Content:** Tuyệt đối không hiển thị tên nhân viên, email nhân viên, phòng ban, id ca hay nội dung chat. |
| `SCR-ADM-02` | `/admin/users` | Bảng quản trị nhân sự; nút **Tạo tài khoản lẻ**; nút **Import CSV/Excel** (tải file mẫu -> upload -> bảng xem trước kiểm lỗi từng dòng -> xác nhận); nút **Chuyển giao TLV chính/dự phòng** (lẻ hoặc hàng loạt); nút **Đánh dấu TLV vắng mặt (`is_absent`)**; nút **Khóa tài khoản (Offboarding)**; nút **Mở lại tài khoản** (D35); nút **Gỡ khóa đăng nhập**; nút **Cấp lại mã mời**. | Chặn chọn trùng TLV chính & dự phòng; chọn đúng một vai trò (D33); chặn khóa TLV khi còn nhân sự phụ trách (chính hoặc dự phòng); không hiển thị người vừa khóa có hồ sơ tâm lý hay không. |
| `SCR-ADM-03` | `/admin/departments` | Quản lý **Phòng ban** & **Khối (`DEPARTMENT_GROUP`)**; gán/chỉnh sửa **`MANAGER_SCOPE`** (phòng ban, Khối hoặc toàn công ty, D34) cho các tài khoản `MANAGER`. | Chặn xóa phòng ban đang có nhân sự Active; một phòng ban thuộc tối đa 1 Khối. |
| `SCR-ADM-04` | `/admin/erasure-requests` | Tạo mới `ERASURE_REQUEST` khi nhận email yêu cầu từ người nghỉ việc, gán sang TLV thực hiện và theo dõi tiến độ (`RECEIVED` → `IN_PROGRESS` → `COMPLETED`/`PARTIALLY_RETAINED`). | Không có nút hay liên kết mở xem nội dung hồ sơ nhân viên. |
| `SCR-ADM-05` | `/admin/config` & `/admin/audit-logs` | 5 tab cấu hình động: (1) Danh sách từ cấm 5 nhóm (cảnh báo 2 bước, gửi `confirmed: true`, nếu tắt/sửa Nhóm 1 — `ERR-ADM-011`), (2) Câu hỏi gợi ý AI, (3) 46 Câu luận quẻ, (4) Đường dây nóng SOS, (5) Thông số vận hành (`working_hours` T2–T6 08:00–12:00 & 13:30–17:30, lịch gửi Email 08:00/13:30, hạn mức AI *Dear Little Me* 3/ngày, chống spam *Khu vườn bí mật* 3 hoa/10 lời đáp, khóa báo cáo 7 ngày theo ngưỡng >=3 cùng tác giả/24h hoặc >=5/1h, thời gian leo thang SOS X=30p, `sos_ai_confirm_timeout_action=SEND_TO_PSYCHOLOGIST`, ngưỡng `k >= 5`, Offboarding 12 tháng, giữ metadata SOS `erasure_legal_retention_months=24`, hạn xử lý yêu cầu xóa sớm `erasure_due_hours=72`, giới hạn 50 lượt chat AI); trang tra cứu Audit Log (chỉ đọc; không có sự kiện tâm lý). | Validate `k >= 5`; mọi thay đổi cấu hình tự động ghi Audit Log. |

Route và chỗ khác bảng trên ở giao diện hiện tại:

- `/admin` là trang tổng quan: số ca SOS quá hạn, yêu cầu xóa sớm chưa xong, tài khoản chờ kích hoạt, mỗi số dẫn tới trang tương ứng.
- `SCR-ADM-02` có thêm ba route riêng thay cho hộp thoại, để form dài dùng được trên điện thoại và mở lại được bằng link: `/admin/users/new` (tạo lẻ), `/admin/users/import` (import), `/admin/users/:id` (sửa, phạm vi Quản lý, vắng mặt, khóa, mở lại, gỡ khóa, mã mời). Chuyển giao là hộp thoại trên `/admin/users`, chọn được nhiều người khi danh sách đang lọc theo một Tâm lý viên.
- `SCR-ADM-01` không có nút đánh dấu vắng mặt trên từng dòng, vì `GET /admin/sos-escalations` không trả id Tâm lý viên (Zero-PII). Tên hai Tâm lý viên là link sang `/admin/users`, nơi đánh dấu vắng mặt.
- `SCR-ADM-03`: phạm vi xem của `MANAGER` gán ở `/admin/users/:id` (lúc tạo thì ở `/admin/users/new`), không ở trang phòng ban.
- `/employee/games` là trang Trò chơi: thẻ của 6 trò, mỗi thẻ dẫn tới route riêng ở `SCR-EMP-06..11`. Trang Thư giãn chỉ còn một thẻ dẫn sang đây.
- `SCR-EMP-12` (nhãn *Thông tin cá nhân*) không có trên thanh điều hướng; Nhân viên mở nó từ nút tài khoản ở Header.
- **Khung 4 cổng:** Header một hàng (logo, chuông, Dark/Light, Hỗ trợ ngay, tài khoản). Từ 768 px, điều hướng là thanh bên trái thu gọn được thành dải icon (nút ở đầu thanh bên, trên mục Trang chủ, nhớ lựa chọn trên trình duyệt; khi thu gọn, rê chuột hoặc Tab vào icon thì hiện tooltip tên tính năng). Dưới 768 px, Nhân viên dùng thanh dưới cùng; Tâm lý viên, Quản lý, Quản trị mở ngăn kéo từ nút Menu.
- `SCR-EMP-05`: mỗi bài thư giãn có route riêng `/employee/relax/:activity` (`water`, `breath`, `move`), nên rời trang là đồng hồ/số ngụm hiện tại dừng theo; route của 2 bài tạm ẩn (`senses`, `writing`) trả `NotFound`.
- `SCR-ADM-05`: Thông số không sửa được (`editable: false`) hoặc giao diện chưa biết kiểu thì chỉ hiện giá trị.

### 2.6. Giao diện Seahorses (D50)

Giao diện theo prototype tranh giấy cắt dưới biển của khách hàng. Nghiệp vụ, route và API ở trên không đổi.

- **Phạm vi:** Trang công khai và cổng Nhân viên có ảnh cảnh, icon giấy và trò chơi vẽ lại theo chủ đề biển. Cổng Tâm lý viên, Quản lý và Quản trị chỉ đổi màu, font tiêu đề và bo góc; bảng và form giữ mật độ cũ, không có ảnh.
- **Chữ:** Baloo 2 cho tiêu đề, nút, điều hướng và logo; chữ thân bài giữ font hệ thống để dễ đọc bài chat, bài tự đánh giá và bảng dài.
- **Chữ không nằm thẳng trên ảnh:** Mọi chữ đặt trên thẻ giấy đặc. Bảng SOS giữ màu riêng và không bị ảnh đè.
- **Chế độ tối "biển đêm":** Bộ màu riêng; ảnh cảnh được phủ lớp tối, hình SVG của trò chơi giảm sáng.
- **Độ tương phản:** `frontend/scripts/contrast.mjs` chạy trong `npm run lint`, kiểm mọi cặp chữ trên nền (≥ 4,5:1) và viền, icon, biểu đồ (≥ 3:1) ở cả hai chế độ.
- **Giảm chuyển động:** Ngoài `prefers-reduced-motion`, Nhân viên có công tắc *Giảm chuyển động* ở `SCR-EMP-12` (lưu trên trình duyệt). Bật lên thì hoa không đung đưa, bong bóng không nổi, ống xăm không rung.
- **Chứng chỉ Thư giãn:** PNG 1200 × 900 với 3 khung minh họa cá ngựa riêng cho *Uống nước*, *Hít thở*, *Vận động nhẹ* (nội dung & con dấu từ prototype kèm ngày hoàn thành; chứng chỉ cũ *Để ý xung quanh* / *Viết tự do* dùng khung mặc định). Ảnh vẽ trên trình duyệt; cửa sổ xem và nút tải dùng cùng một ảnh.

---

## 3. Hợp đồng API Chuẩn hóa (`/api/v1`)

### 3.1. Quy ước Kỹ thuật Chung
- **Giao thức & Xác thực (`D27`):** Giao tiếp **Same-Origin** qua **Nginx Reverse Proxy** (`/` → file tĩnh của SPA Vite + React (`D47`), `/api/v1/*` → FastAPI Python, không mở CORS public); phiên xác thực bằng `HttpOnly; Secure; SameSite=Lax` Cookie + `X-CSRF-Token` header cho mọi request thay đổi dữ liệu (`POST`/`PUT`/`PATCH`/`DELETE`). Tài liệu chuẩn OpenAPI 3.1 xem tại [openapi.yaml](./openapi.yaml) và [09_OpenAPI_Va_Seed_Data.md](./09_OpenAPI_Va_Seed_Data.md).
- **Múi giờ:** Mọi timestamp lưu `UTC` và trả chuẩn ISO-8601 (`2026-12-12T08:00:00+07:00` hoặc `Z`); mọi tính toán ngày/ca/quota theo `Asia/Ho_Chi_Minh (UTC+7)`.
- **Quy ước thiết kế (`D38`):** 8 nguyên tắc, idempotency, envelope, status code, phân trang và versioning nằm ở [10 §2](./10_Kien_Truc_Backend_Va_Quy_Uoc_API.md). Tóm tắt:
  - Thành công: `{ "data": { ... }, "meta": { "page": 1, "limit": 20, "total": 100 } }` (`meta` chỉ có ở danh sách).
  - Lỗi: `{ "error": { "code": "ERR-...", "message": "Thông báo tiếng Việt thân thiện", "details": [] } }`
  - `POST` tạo mới sau đăng nhập cần header `Idempotency-Key`.

### 3.2. Danh mục Endpoints Theo Phân hệ

#### A. Xác thực, Công khai & Thông báo (`AUTH`, `PUBLIC`, `NOTIF`)
| Method | Endpoint | Roles cho phép | Mô tả & Ràng buộc chính |
|---|---|---|---|
| `GET` | `/api/v1/public/sos-hotlines` | Public (All) | Lấy danh sách hotline SOS (115, Ngày Mai) & thông điệp khung giờ làm việc. |
| `POST` | `/api/v1/auth/login` | `Public` | Body: `{ email, password, portalRole }`. Kiểm tra brute-force (5 lần/15p); `portalRole` phải đúng vai trò của tài khoản. |
| `POST` | `/api/v1/auth/activate` | Public | Body: `{ email, inviteCode, password, consentAccepted: true, consentVersion }`. Hủy mã mời 1 lần, ghi `consent_at`. |
| `POST` | `/api/v1/auth/forgot-password` | Public | Gửi email reset (token 30p); luôn trả `200 OK` trung tính. |
| `POST` | `/api/v1/auth/reset-password` | Public | Đặt mật khẩu mới ($\ge 12$ ký tự), hủy mọi phiên cũ. |
| `POST` | `/api/v1/auth/logout` | Authenticated | Hủy session phía server. |
| `GET` | `/api/v1/me` | Authenticated | Lấy thông tin người dùng hiện tại, vai trò, thông tin TLV chính/dự phòng (nếu `EMPLOYEE`). |
| `PATCH` | `/api/v1/me/contact` | `EMPLOYEE` | Cập nhật `{ phoneNumber, personalEmail }` phục vụ liên lạc khẩn ca nặng (D17). |
| `PUT` | `/api/v1/me/password` | `Authenticated` | Đổi mật khẩu `{ currentPassword, newPassword }` & hủy phiên các thiết bị khác. |
| `GET` | `/api/v1/notifications` | Authenticated | Danh sách thông báo In-app + số lượng chưa đọc. |
| `GET` | `/api/v1/notifications/stream` | `Authenticated` | SSE (`EventSource`) đẩy thông báo In-app real-time: `unread_count` `{unreadCount}` ngay khi kết nối và mỗi khi số chưa đọc đổi; `notification` `{notification, unreadCount}` khi có thông báo mới. Comment `: ping` mỗi 25 giây. Không hỗ trợ `Last-Event-ID`: kết nối lại thì tải lại `GET /notifications`. |
| `PATCH` | `/api/v1/notifications/:id` | `Authenticated` | Đánh dấu đã đọc một thông báo `{ isRead: true }`. |
| `PATCH` | `/api/v1/notifications/batch` | `Authenticated` | Đánh dấu đã đọc nhiều thông báo `{ isRead: true, ids? }`; bỏ trống `ids` là tất cả. |

#### B. Cổng Nhân viên — Chat AI, Tự đánh giá & Tiến trình (`EMP`)
| Method | Endpoint | Roles | Mô tả & Ràng buộc Bảo mật |
|---|---|---|---|
| `GET` | `/api/v1/chat/quick-prompts` | `EMPLOYEE` | Lấy danh sách câu hỏi gợi mở mẫu cho khung chat AI. |
| `GET` | `/api/v1/chat/sessions` | `EMPLOYEE` | Danh sách phiên chat của **chính mình** (`?visibility=PRIVATE\|SUBMITTED`). |
| `POST` | `/api/v1/chat/sessions` | `EMPLOYEE` | Tạo phiên chat `PRIVATE` mới (ngữ cảnh độc lập). |
| `GET` | `/api/v1/chat/sessions/:id` | `EMPLOYEE` | Chi tiết lịch sử tin nhắn của chính mình (Anti-IDOR: 403 nếu không phải chủ phiên). |
| `PATCH` | `/api/v1/chat/sessions/:id` | `EMPLOYEE` | Đổi tiêu đề phiên `PRIVATE`. |
| `DELETE` | `/api/v1/chat/sessions/:id` | `EMPLOYEE` | **Hard Delete** phiên `PRIVATE` (từ chối `409` nếu đã `SUBMITTED`/`SOS_ESCALATED`; giữ nguyên `ANONYMIZED_STAT_EVENT`). |
| `POST` | `/api/v1/chat/sessions/:id/messages` | `EMPLOYEE` | Gửi tin nhắn (bắt buộc `Idempotency-Key`, dùng làm `client_key`) -> Lọc Nhóm 1 (`D31`, **trước** giới hạn lượt, `D42`) -> Stream phản hồi AI qua **SSE** (`text/event-stream`). Giới hạn $\le 50$ lượt/phiên (`ERR-CHAT-002`) và 20 tin/phút, 300 tin/ngày mỗi nhân viên, dùng chung với câu mở tự đánh giá (`429 ERR-COMMON-429` kèm `Retry-After`); tin dính Nhóm 1 không bị chặn bởi cả hai giới hạn; phiên đang bận (AI đang trả lời hoặc đang xác nhận an toàn) trả `409 ERR-CHAT-006`; dính Nhóm 1 trả sự kiện `sos_triggered` ngay $< 200$ms rồi chạy AI xác nhận ngữ cảnh (`FR-SOS-02`) **ở tác vụ nền, tách khỏi kết nối**. Gửi lại cùng `Idempotency-Key`: đã có câu trả lời thì phát lại, chưa có thì sinh lại (cách thử lại khi AI lỗi). Phiên `SOS_ESCALATED` vẫn nhắn tiếp được; phiên `SUBMITTED` trả `409 ERR-CHAT-005`. |
| `POST` | `/api/v1/chat/sessions/:id/submit` | `EMPLOYEE` | Body: `{ consentConfirmed: true }`. Chuyển `PRIVATE -> SUBMITTED`, tự gắn vào hồ sơ đang mở (hoặc tạo hồ sơ đợt mới nếu đã lưu trữ), thông báo TLV chính; tóm tắt `ai_signal_summary` do tác vụ nền sinh sau (AI lỗi thì phiên vẫn gửi được). Gọi lại trên phiên đã `SUBMITTED`/`SOS_ESCALATED` trả `200` (idempotent); phiên đang bận trả `409 ERR-CHAT-006`. |
| `POST` | `/api/v1/chat/sessions/:id/retract` | `EMPLOYEE` | Thu hồi phiên `SUBMITTED -> PRIVATE`: gỡ khỏi hồ sơ, xóa tóm tắt, xóa thông báo chưa đọc và sự kiện thống kê `CHAT_SUBMITTED` gần nhất của nhân viên (hồ sơ rỗng vẫn giữ ở `PENDING_REVIEW`). Chặn `409 ERR-CHAT-004` nếu `reviewed_at != null` hoặc phiên là `SOS_PENDING_CONFIRM`/`SOS_ESCALATED`. |
| `PUT` | `/api/v1/assessments/open-answers/:position` | `EMPLOYEE` | `position` = `1`\|`2`\|`3` (3 là câu chia sẻ bổ sung). Gọi khi nhân viên rời ô nhập câu mở. Body `{ answer }`. Không dính Nhóm 1: **không lưu gì**, trả `{ sosTriggered: false }`. Dính: lưu **nháp mã hóa**, trả `{ sosTriggered: true, sos: { state, message, hotlines, responseNotice } }`, chạy xác nhận ngữ cảnh ở nền (`D40`). |
| `POST` | `/api/v1/assessments` | `EMPLOYEE` | Nộp bài Tự đánh giá `{ questionSet: 2, openAnswers[3], quizChoices[12] }` (`Idempotency-Key`). Thiếu hoặc sai `questionSet` -> `422` (`D53`). Có nháp SOS trong 24 giờ thì hoàn tất chính nháp đó, không tạo ca trùng; câu đã kích hoạt SOS được giữ riêng dù nhân viên sửa lại. Câu mở dính Nhóm 1 lúc nộp cũng chạy SOS 2 bước. |
| `GET` | `/api/v1/employee/progress` | `EMPLOYEE` | `{ current, previous[] }`: `current` là hồ sơ đang mở (hoặc đợt cũ chọn bằng `?caseId=`, chỉ đọc) gồm trạng thái các bài đã gửi (*Đang chờ tiếp nhận* / *Tâm lý viên đã đọc*), **Lời khuyên & Nhắn nhủ**, Lịch hẹn, Kế hoạch, Check-in và `canCheckin`; `previous` là danh sách rút gọn các đợt khác. **Tuyệt đối không trả ghi chú chuyên môn, phiếu đánh giá hay thông tin ca SOS** (schema `CaseProgress` cấm trường lạ). |
| `POST` | `/api/v1/employee/plans/:planId/checkins` | `EMPLOYEE` | Gửi cập nhật tiến trình `{ progressNote, barriersNote? }` -> `201 Checkin`. Kế hoạch không phải của mình -> `403`; hồ sơ chỉ đọc -> `409 ERR-CASE-002`. Thông báo cho Tâm lý viên (email gom đầu ca). |

#### C. Cổng Tâm lý viên (`PSY`)
| Method | Endpoint | Roles | Mô tả & Ràng buộc Bảo mật |
|---|---|---|---|
| `GET` | `/api/v1/psychologist/dashboard` | `PSYCHOLOGIST` | `{ kpis{pendingSubmissions, pendingSos, activePlans, plansDue, archivedCases}, sosBanner[], routedSos[] }`: 4 thẻ KPI (chỉ NV mình là TLV chính), banner SOS chưa kết luận và **"Ca SOS được định tuyến"** (vai TLV dự phòng). Danh sách hồ sơ theo tab lấy qua `/psychologist/cases`. |
| `GET` | `/api/v1/psychologist/cases` | `PSYCHOLOGIST` | Lọc `?tab=ACTIVE\|PLANS\|ARCHIVED\|FROZEN` & tìm `q` (tên/email). Mỗi dòng: mã hồ sơ, trạng thái, nhân viên, số bài chờ đọc, có ca SOS mở, kế hoạch (`reviewDate`, nhãn `OVERDUE`/`DUE_TODAY`/`ON_TRACK` theo giờ VN, số check-in). |
| `GET` | `/api/v1/psychologist/submissions` | `PSYCHOLOGIST` | Tab **Báo cáo & Phiên chat** của `SCR-PSY-01`: mọi phiên chat đã gửi (thường và SOS) và bài tự đánh giá trong hồ sơ mình là TLV chính (đang mở, đã lưu trữ, đóng băng). Lọc `?status=PENDING\|READ`, phân trang. Sắp **SOS chưa đọc -> Chờ đọc mới nhất -> Đã đọc**. Mỗi dòng: loại bài, tiêu đề, thời điểm gửi và đọc, ca SOS, mã hồ sơ, nhân viên; không có nội dung bài. TLV dự phòng nhận danh sách rỗng. |
| `GET` | `/api/v1/psychologist/cases/:caseId` | `PSYCHOLOGIST` | Chi tiết hồ sơ độc lập kèm **SĐT/Email liên hệ khẩn**, danh sách tóm tắt các phiên chat/bài đánh giá đợt này, lời khuyên, phiếu đánh giá, lịch hẹn, kế hoạch, check-in, ghi chú chuyên môn, Nhật ký hồ sơ (audit CLINICAL, không nội dung) và danh sách **Tiền sử hồ sơ đợt cũ** (mở bằng chính endpoint này, `readOnly`). *(403 nếu không phải TLV chính, giống hệt khi hồ sơ không tồn tại — TLV dự phòng dùng endpoint SOS riêng bên dưới).* |
| `GET` | `/api/v1/psychologist/sos-escalations` | `PSYCHOLOGIST` | Danh sách ca SOS của mình (kéo từ M3 lên M2): TLV chính từ lúc ca được gửi; TLV dự phòng chỉ từ lúc leo thang tới mình cho tới khi ca có kết luận. Lọc `?status=OPEN\|ACKNOWLEDGED`. |
| `GET` | `/api/v1/psychologist/sos-escalations/:id` | `PSYCHOLOGIST` | Xem **duy nhất ca SOS được định tuyến** (tin nhắn hoặc câu mở, tóm tắt, mốc thời gian) + SĐT/Email liên hệ khẩn của NV đó. Chỉ xem thì **không** dừng đồng hồ. Người không được định tuyến (kể cả ca không tồn tại) nhận cùng một `403`. |
| `POST` | `/api/v1/psychologist/sos-escalations/:id/accept` | `PSYCHOLOGIST` | **Tiếp nhận** ca: dừng đồng hồ leo thang, banner đỏ vẫn giữ (`D32`). Gọi lại bởi cùng người an toàn; người khác đã tiếp nhận -> `409 ERR-SOS-001`. |
| `PUT` | `/api/v1/psychologist/sos-escalations/:id/outcome` | `PSYCHOLOGIST` | Body: `{ outcome: "CONFIRMED_RISK" \| "FALSE_POSITIVE" }`. **Bao hàm tiếp nhận**: nếu người khác đã tiếp nhận -> `409 ERR-SOS-001`; đã kết luận khác -> `409 ERR-SOS-002`; gọi lại cùng kết luận an toàn. Tắt banner đỏ; nếu `FALSE_POSITIVE` -> loại trừ khỏi số liệu SOS Dashboard Quản lý (D19). |
| `GET` | `/api/v1/psychologist/cases/:caseId/submissions/:subId` | `PSYCHOLOGIST` | Toàn văn một phiên chat (tin nhắn, đánh dấu tin Nhóm 1, tóm tắt tín hiệu AI) hoặc bài tự đánh giá (`questionSet`, câu mở, 12 lựa chọn, số câu *"Chưa sẵn sàng"*), kèm ca SOS nếu có. Chỉ xem: không đánh dấu đã đọc, không dừng đồng hồ SOS. Bài đã thu hồi hoặc không thuộc hồ sơ -> `403`. |
| `POST` | `/api/v1/psychologist/cases/:caseId/submissions/:subId/read` | `PSYCHOLOGIST` | Đánh dấu đã đọc phiên chat / bài tự đánh giá -> khóa quyền thu hồi của nhân viên; lần đọc đầu chuyển hồ sơ `PENDING_REVIEW` -> `REVIEWED`. Gọi lại trả thời điểm cũ. |
| `POST` | `/api/v1/psychologist/cases/:caseId/advice` | `PSYCHOLOGIST` | Gửi **Lời khuyên & Nhắn nhủ một chiều** `{ content }` cho nhân viên (D17) -> `201 Advice`. |
| `POST` | `/api/v1/psychologist/cases/:caseId/evaluations` | `PSYCHOLOGIST` | Lưu **Phiếu Đánh giá chuẩn hóa** `{ issueCategoryCodes[], severityLevel, progressStatus, sources[] }` (`sources` thuộc `CHAT`/`ASSESSMENT`/`MEETING`/`CHECKIN`; Zero Free-text) -> `201 Evaluation`, đồng bộ `ANONYMIZED_STAT_EVENT`. |
| `PUT` | `/api/v1/psychologist/cases/:caseId/appointment` | `PSYCHOLOGIST` | Đặt/cập nhật lịch hẹn `{ scheduledAt, details }` (`scheduledAt > now()`, sai thì `422` `IN_THE_PAST`). Chưa có bài gửi -> `422 ERR-CASE-003` (`NO_SUBMISSION`). Hồ sơ chuyển `SCHEDULED`. |
| `PUT` | `/api/v1/psychologist/cases/:caseId/plan` | `PSYCHOLOGIST` | Lập/cập nhật Kế hoạch 2 chiều `{ goal, employeeActions, specialistSupport, reviewDate }` (mỗi hồ sơ một kế hoạch). Chưa có lịch hẹn -> `422 ERR-CASE-003` (`NO_APPOINTMENT`). Hồ sơ chuyển `PLAN_ACTIVE`. |
| `PUT` | `/api/v1/psychologist/cases/:caseId/notes` | `PSYCHOLOGIST` | Lưu Ghi chú chuyên môn bảo mật (mã hóa AES-256; chuỗi rỗng là xóa trắng; audit không ghi nội dung). |
| `POST` | `/api/v1/psychologist/cases/:caseId/archive` | `PSYCHOLOGIST` | Lưu trữ **đóng cứng vĩnh viễn** hồ sơ (chặn `422 ERR-CASE-001` nếu chưa có $\ge 1$ Phiếu Đánh giá chuẩn hóa; D18). Gọi lại trên hồ sơ đã lưu trữ trả `200`; hồ sơ đóng băng -> `409 ERR-CASE-002`. |
| `POST` | `/api/v1/psychologist/employees/:id/assessment-invitations` | `PSYCHOLOGIST` | Gửi lời mời làm bài Tự đánh giá chủ động (kèm `reasonForContact`, lưu mã hóa trên hồ sơ đang mở hoặc hồ sơ mới) -> `201 {caseId, invitedAt}`. Nhân viên không `ACTIVE` -> `409 ERR-CASE-004`. |
| `POST` | `/api/v1/psychologist/employees/:id/invitations` | `PSYCHOLOGIST` | Cấp lại mã mời 72h nếu NV `PENDING`; chỉ TLV chính của nhân viên đó. |
| `GET` | `/api/v1/psychologist/erasure-requests` | `PSYCHOLOGIST` | Yêu cầu xóa sớm được giao cho mình (tên người yêu cầu, hạn `dueAt`, quá hạn, `hasSosRecords`). |
| `POST` | `/api/v1/psychologist/erasure-requests/:reqId/execute` | `PSYCHOLOGIST` | Thực thi xóa/ẩn danh toàn bộ dữ liệu định danh cho người nghỉ việc. Kết quả **tự động**: có ca SOS -> `PARTIALLY_RETAINED` (giữ metadata 24 tháng, D25), không có -> `COMPLETED`; TLV không chọn. Đã hoàn tất -> `409 ERR-ERA-001`; người đó đã được mở lại tài khoản -> `409 ERR-ERA-002`; còn ca SOS chưa kết luận -> `409 ERR-ERA-003`. |

#### D. Cổng Quản lý — Dashboard Ẩn danh (`MGR`)
| Method | Endpoint | Roles | Mô tả & Ràng buộc Tường lửa |
|---|---|---|---|
| `GET` | `/api/v1/manager/scopes` | `MANAGER` | `{ company, groups[], departments[] }`: các lựa chọn phạm vi theo `MANAGER_SCOPE` của người xem (phòng ban gồm cả phòng thuộc Khối được gán). |
| `GET` | `/api/v1/manager/dashboard/overview` | `MANAGER` | Query: `periodType` (`WEEK\|MONTH\|QUARTER\|CUSTOM`), `from`, `to`, `scopeType` (`COMPANY\|GROUP\|DEPARTMENT`), `scopeId`. **Kiểm tra cứng:** chặn `WEEK`/`CUSTOM` khi lọc `GROUP`/`DEPARTMENT`; không nhận tham số `psychologistId`; áp dụng **k-anonymity từng ô ($\ge k$) + ẩn bù**; lấy **Phiếu đánh giá mới nhất/hồ sơ**; loại `FALSE_POSITIVE` khỏi SOS; **Zero Free-text & Zero PII**. Phản hồi gồm `summary`, `issueCategoryDistribution`, `severityDistributionLatestPerCase`, `progressDistributionLatestPerCase`, `wellness`, `comparison` (chỉ phạm vi `COMPANY`). Đường xu hướng: gọi lại cho từng kỳ lịch. `activePlans` là số kế hoạch **được lập lần đầu trong kỳ** (thống kê ẩn danh chỉ có sự kiện phát sinh, không biết kế hoạch còn đang chạy). Số đếm bị che theo số nhân viên duy nhất đứng sau nó, nên tổng số phiên từ 5 trở lên vẫn hiện `<5` khi chỉ dưới 5 người tạo ra. Phạm vi `COMPANY` với kỳ `WEEK`/`CUSTOM`: `sensitiveRestricted = true`, các số `submittedChatSessions`, `confirmedSosSessions`, `structuredAssessments`, `uniqueSubmitters`, `submissionRatePercent`, `activePlans` là `null` và ba dãy phân bổ rỗng (`D49`). |
| `POST` | `/api/v1/manager/dashboard-exports` | `MANAGER` | Body: `{ format: "PDF" \| "CSV", ...filters }`. Trả tệp ngay (`text/csv` hoặc `application/pdf`) đã ẩn danh hóa & ẩn bù giống hệt màn hình; lỗi lọc như overview; ghi Audit Log. |

#### E. Cổng Quản trị (`ADM`)
| Method | Endpoint | Roles | Mô tả & Ràng buộc Tường lửa |
|---|---|---|---|
| `GET` | `/api/v1/admin/sos-escalations` | `ADMIN` | Danh sách ca SOS quá hạn leo thang (**chỉ trạng thái, thời gian chờ và tên hai TLV để biết nhắc ai — không id ca/nhân viên, tuyệt đối không có tên NV, email, phòng ban, nội dung chat**). |
| `GET/POST` | `/api/v1/admin/users` | `ADMIN` | Danh sách (lọc `role`, `status`, `departmentId`, `psychologistId`, tìm `q`) / tạo lẻ. **Đúng một vai trò** (`D33`); chặn `422 ERR-AUTH-005` nếu TLV chính == TLV dự phòng hoặc TLV không `ACTIVE`. |
| `GET/PATCH` | `/api/v1/admin/users/:id` | `ADMIN` | Xem / cập nhật `fullName`, `phoneNumber`, `personalEmail`, `departmentId`, `isAbsent`. `role` và hai TLV chỉ đổi được khi còn `PENDING`. |
| `POST` | `/api/v1/admin/users/:id/deactivate` | `ADMIN` | Khóa Offboarding (chặn nếu TLV còn nhân sự phụ trách; chuyển hồ sơ NV sang `FROZEN_OFFBOARDED` 12 tháng). Không cho biết người đó có hồ sơ hay không. |
| `POST` | `/api/v1/admin/users/:id/reactivate` | `ADMIN` | Mở lại tài khoản người quay lại làm việc (`D35`): về `PENDING`, gửi mã mời mới. |
| `POST` | `/api/v1/admin/users/:id/unlock` | `ADMIN` | Gỡ khóa đăng nhập tạm 15 phút. |
| `POST` | `/api/v1/admin/users/:id/invitations` | `ADMIN` | Cấp mã mời mới 72h, hủy mã cũ. Không trả mã trong phản hồi. |
| `PUT` | `/api/v1/admin/users/:id/manager-scopes` | `ADMIN` | Thay toàn bộ phạm vi `MANAGER_SCOPE` (`COMPANY`/`GROUP`/`DEPARTMENT`, `D34`). |
| `POST` | `/api/v1/admin/user-imports` | `ADMIN` | Tải CSV/Excel lên & kiểm lỗi từng dòng, chưa tạo tài khoản. |
| `GET` | `/api/v1/admin/user-imports/:id` | `ADMIN` | Xem lại kết quả kiểm tra (hiệu lực 30 phút). |
| `POST` | `/api/v1/admin/user-imports/:id/commit` | `ADMIN` | Tạo toàn bộ tài khoản + gửi mã mời 72h; còn một dòng lỗi thì không tạo ai. |
| `POST` | `/api/v1/admin/handovers` | `ADMIN` | Chuyển giao TLV chính/dự phòng (lẻ hoặc hàng loạt), nâng quyền TLV dự phòng, ghi Audit Log. |
| `GET/POST` | `/api/v1/admin/departments` | `ADMIN` | Danh sách / tạo Phòng ban. |
| `PATCH` | `/api/v1/admin/departments/:id` | `ADMIN` | Sửa, gán Khối hoặc vô hiệu hóa Phòng ban. |
| `GET/POST` | `/api/v1/admin/department-groups` | `ADMIN` | Danh sách / tạo Khối (`DEPARTMENT_GROUP`). |
| `PATCH` | `/api/v1/admin/department-groups/:id` | `ADMIN` | Sửa hoặc vô hiệu hóa Khối. |
| `GET/POST` | `/api/v1/admin/erasure-requests` | `ADMIN` | Tạo mới `{ userId, assignedPsychologistId }` & theo dõi trạng thái `ERASURE_REQUEST` (`dueAt` = lúc tạo + `erasure_due_hours`, mặc định 72 giờ). Tạo được với mọi người đã nghỉ việc, kể cả người không có hồ sơ, nên phản hồi không lộ ai có hồ sơ tâm lý. Người chưa `DEACTIVATED` hoặc đã có yêu cầu chưa xong -> `409 ERR-ERA-002`. |
| `PATCH` | `/api/v1/admin/erasure-requests/:id` | `ADMIN` | Đổi TLV thực hiện yêu cầu (không đổi hạn). Đã hoàn tất -> `409 ERR-ERA-001`. |
| `GET` | `/api/v1/admin/system-configs` | `ADMIN` | Danh sách tham số vận hành. |
| `PUT` | `/api/v1/admin/system-configs/:key` | `ADMIN` | Thay giá trị một tham số. Validate theo từng key, VD `k >= 5`. |
| `GET/POST` | `/api/v1/admin/sos-hotlines` | `ADMIN` | Danh sách / thêm đường dây nóng SOS. |
| `PATCH` | `/api/v1/admin/sos-hotlines/:id` | `ADMIN` | Sửa hoặc tắt đường dây nóng SOS. |
| `GET/POST` | `/api/v1/admin/banned-keywords` | `ADMIN` | Danh sách (`?groupNumber`, `?isActive`, `?q`) / thêm từ cấm (`Idempotency-Key`). Đọc thẳng CSDL mỗi tin nhắn nên có hiệu lực ngay. |
| `PATCH` | `/api/v1/admin/banned-keywords/:id` | `ADMIN` | Sửa hoặc tắt từ cấm. **Tắt hoặc sửa từ Nhóm 1 cần `confirmed: true`**, thiếu thì `409 ERR-ADM-011` (cảnh báo 2 bước, `RK-07`). |
| `GET/POST` | `/api/v1/admin/quick-prompts` | `ADMIN` | Danh sách / thêm câu hỏi mẫu (`Idempotency-Key`). |
| `PATCH` | `/api/v1/admin/quick-prompts/:id` | `ADMIN` | Sửa hoặc tắt câu hỏi mẫu. |
| `GET/POST` | `/api/v1/admin/fortune-quotes` | `ADMIN` | Danh sách (`?groupNumber`, `?isActive`) / thêm câu luận quẻ (`Idempotency-Key`, tối đa 300 ký tự). |
| `PATCH` | `/api/v1/admin/fortune-quotes/:id` | `ADMIN` | Sửa hoặc tắt câu luận quẻ. Tắt hoặc chuyển nhóm câu đang bật cuối cùng của một nhóm -> `409 ERR-GAME-010`. |
| `GET` | `/api/v1/admin/audit-logs` | `ADMIN` | Tra cứu nhật ký `SECURITY` và `ADMINISTRATION` (chỉ đọc). **Không trả sự kiện tâm lý `CLINICAL`**, vì chỉ riêng danh tính đã lộ người đang được hỗ trợ. |

#### F. Phân hệ Thư giãn & Trò chơi (`RLX`, `GAME`)
| Method | Endpoint | Roles | Mô tả & Ràng buộc Bảo mật |
|---|---|---|---|
| `GET/POST/DELETE` | `/api/v1/relax/certificates` | `EMPLOYEE` | Lấy, ghi nhận hoàn thành 1 phút & xóa chứng chỉ cá nhân. Mỗi bài mỗi ngày một chứng chỉ; gửi lại trong ngày trả `200` với chứng chỉ cũ. |
| `PUT/DELETE` | `/api/v1/games/dear-little-me/consent` | `EMPLOYEE` | Đồng thuận riêng (D7) kèm `version` đang hiển thị (lệch -> `409 ERR-GAME-009`) / rút đồng thuận. |
| `GET` | `/api/v1/games/dear-little-me/quota` | `EMPLOYEE` | `used`, `limit`, `remaining`, `resetsAt`, `consentRequired`, `consentVersion`, `aiEnabled` (máy chủ có bật tạo ảnh AI). |
| `POST` | `/api/v1/games/dear-little-me/images` | `EMPLOYEE` | Upload ảnh (`multipart/form-data`, $\le 10$MB, `Idempotency-Key`) -> đồng thuận -> định dạng -> giữ một lượt -> `ImageGenerationProvider` (không kèm PII) -> URL ký **TTL $\le 15$ phút**. **Lỗi kỹ thuật, quá hạn, ảnh bị từ chối hoặc người dùng đóng trang trong lúc chờ không trừ lượt (D21).** Tính năng tắt -> `503 ERR-GAME-003`. Ảnh gốc chỉ xử lý trong RAM; ảnh kết quả (PNG, cạnh dài $\le 1024$ px) mã hóa trong Redis. |
| `GET/DELETE` | `/api/v1/games/dear-little-me/images/:id` | `EMPLOYEE` | Tải ảnh bằng URL đã ký (mọi trường hợp không hợp lệ -> `404`) / xóa ngay khi đã tải xuống hoặc hủy. |
| `GET` | `/api/v1/games/fortune/quotes` | `EMPLOYEE` | Mọi câu đang bật theo 4 nhóm, không phân trang. |
| `GET` | `/api/v1/games/secret-garden/stats` | `EMPLOYEE` | `bloomingCount` (bông chưa ai hái), `flowersLeftToday`, `picksLeftToday`, `repliesLeftToday`, `canReport`. Giao diện gọi lại mỗi 30 giây. |
| `POST` | `/api/v1/games/secret-garden/flowers` | `EMPLOYEE` | Trồng hoa (`Idempotency-Key`; `flowerType`, `content`, vị trí `x`, `y` trong 0..1): bộ lọc 5 nhóm + Regex liên hệ trước, rồi hạn mức 3 hoa/ngày. Bài bị chặn không tốn lượt. |
| `GET` | `/api/v1/games/secret-garden/reef` | `EMPLOYEE` | Rạn hoa (D51): tối đa 60 bông hái được (`VISIBLE`, chưa ai hái, của người khác còn làm việc, chưa bị mình báo cáo; cũ trước) và 20 bông còn nở của mình (`mine`). Mỗi bông chỉ có `id`, `flowerType`, `x`, `y`, `mine`, `isSeed`, **không có lời nhắn hay tác giả**. Không còn bông hái được thì có 3 hoa mầm. |
| `POST` | `/api/v1/games/secret-garden/flowers/:id/pick` | `EMPLOYEE` | Hái bông (D51, đổi trạng thái nên không cần `Idempotency-Key`): bông rời rạn với mọi người, trả lời nhắn. 3 bông/ngày (`ERR-GAME-004`, `detail.code` là `DAILY_PICK_LIMIT`). Hái lại bông của mình đã hái trả `200`, không tốn lượt; hoa mầm không tốn lượt. Người khác hái trước, bông của mình hoặc đã bị ẩn -> `404`. **Không trường nào cho biết tác giả hay người hái.** |
| `GET` | `/api/v1/games/secret-garden/my-picks` | `EMPLOYEE` | Giỏ hoa đã hái, mới nhất trước, phân trang (bông bị ẩn hoặc tác giả đã nghỉ thì không còn). |
| `GET` | `/api/v1/games/secret-garden/my-flowers` | `EMPLOYEE` | Hoa của mình (gồm `AUTO_HIDDEN`, không gồm đã tự xóa), kèm `picked` cho biết đã có người hái chưa (không nói ai). |
| `GET` | `/api/v1/games/secret-garden/my-inbox` | `EMPLOYEE` | Lời đáp, `?box=RECEIVED|SENT`, phân trang. |
| `DELETE` | `/api/v1/games/secret-garden/flowers/:id` | `EMPLOYEE` | Tác giả tự xóa hoa (`DELETED_BY_AUTHOR`, D21). Không phải của mình -> `404`. |
| `PUT/DELETE` | `/api/v1/games/secret-garden/flowers/:id/heart` | `EMPLOYEE` | Thả tim / bỏ tim bông mình đã hái (tối đa 1 tim/người/hoa); gọi lại không đảo ngược kết quả. |
| `POST` | `/api/v1/games/secret-garden/flowers/:id/replies` | `EMPLOYEE` | Lời đáp ẩn danh cho bông mình đã hái (`Idempotency-Key`; 1 lần/người/hoa, 10 lời/ngày, cùng bộ lọc; D21, D51). |
| `POST` | `/api/v1/games/secret-garden/reports` | `EMPLOYEE` | Báo cáo hoa/lời đáp (`Idempotency-Key`, 4 lý do): kiểm tra khóa 7 ngày (D15), 1 lần/người/mục; bông hoa ẩn ngay ở báo cáo của người hái (D51), lời đáp ẩn ngay ở báo cáo đầu tiên của người nhận (D48). |
| `POST` | `/api/v1/games/plays` | `EMPLOYEE` | Ghi một lượt chơi cho thống kê ẩn danh (mỗi trò mỗi ngày một lượt), trả `204`. |

---

### 3.3. Payload JSON Mẫu cho các API Trọng yếu

#### 1. Phản hồi Dashboard Quản lý với *k-Anonymity* từng ô & Ẩn bù (`GET /api/v1/manager/dashboard/overview`)
```json
{
  "data": {
    "scope": { "type": "GROUP", "id": "6f1c2a7e-3b9d-4e15-9a1c-2d7f0b8e4c11", "name": "Khối Công nghệ", "activeEmployees": 64 },
    "period": { "type": "MONTH", "from": "2026-11-01", "to": "2026-11-30" },
    "kThreshold": 5,
    "sensitiveRestricted": false,
    "summary": {
      "uniqueAiEmployees": 26,
      "aiAdoptionRatePercent": 40.6,
      "totalAiSessions": 49,
      "submittedChatSessions": 14,
      "confirmedSosSessions": "<5",
      "structuredAssessments": 11,
      "uniqueSubmitters": 17,
      "submissionRatePercent": null,
      "activePlans": 6
    },
    "issueCategoryDistribution": [
      { "code": "WORKLOAD", "count": 9, "suppressed": false, "reason": null },
      { "code": "FATIGUE_HEALTH", "count": "<5", "suppressed": true, "reason": "BELOW_K_THRESHOLD" }
    ],
    "severityDistributionLatestPerCase": [
      { "code": "L1_STABLE", "count": 6, "suppressed": false, "reason": null },
      { "code": "L2_MILD", "count": 8, "suppressed": false, "reason": null },
      { "code": "L3_MODERATE", "count": "<5", "suppressed": true, "reason": "BELOW_K_THRESHOLD" },
      { "code": "L4_HIGH", "count": "Ẩn bảo mật", "suppressed": true, "reason": "COMPLEMENTARY_SUPPRESSION" },
      { "code": "L5_CRITICAL", "count": 0, "suppressed": false, "reason": null }
    ],
    "progressDistributionLatestPerCase": [
      { "code": "IMPROVING", "count": 7, "suppressed": false, "reason": null }
    ],
    "wellness": { "relaxCompleted": 31, "gamesPlayed": 58 },
    "comparison": null
  }
}
```
Ô dưới ngưỡng k hiện `"<5"`; ô ẩn bù hiện `"Ẩn bảo mật"` vì giá trị thật có thể từ k trở lên. Tỷ lệ là `null` khi tử số hoặc mẫu số bị ẩn. `comparison` chỉ có ở phạm vi `COMPANY`. `sensitiveRestricted` là `true` chỉ ở phạm vi `COMPANY` với kỳ `WEEK` hoặc `CUSTOM` (`D49`).


#### 2. Sự kiện SSE của `POST /api/v1/chat/sessions/:id/messages`
Các sự kiện: `message_delta` `{delta}` · `message_done` `{messageId, messageCount}` · `sos_triggered` · `sos_confirmation_result` · `reply_failed` `{code, message, hotlines}` (AI lỗi hoặc bị chặn; kèm đường dây nóng, nhân viên gửi lại cùng `Idempotency-Key` để thử lại). Luồng thường: `message_delta`… → `message_done`. Luồng Nhóm 1: `sos_triggered` ngay → `sos_confirmation_result` (tối đa 10 giây phân loại). Ví dụ luồng Nhóm 1:
```text
event: sos_triggered
data: {"sessionId":"sess-901","state":"SOS_PENDING_CONFIRM","message":"Có vẻ bạn đang trải qua khoảng thời gian khó khăn. Hãy hít thở sâu và chia sẻ với người thân hoặc chuyên gia nhé!","hotlines":[{"label":"Cấp cứu y tế 115","phone":"115"},{"label":"Đường dây nóng Ngày Mai","phone":"+84963061414","hours":"13:00–20:30, Thứ 4 – Chủ Nhật"}],"responseNotice":"Đội ngũ Tâm lý viên sẽ phản hồi trong giờ làm việc kế tiếp."}

event: sos_confirmation_result
data: {"sessionId":"sess-901","state":"SOS_ESCALATED","retractable":false}
```

#### 3. Tiến trình của nhân viên (`GET /api/v1/employee/progress`)
Schema `CaseProgress` cấm trường lạ, nên ghi chú chuyên môn, phiếu đánh giá và thông tin ca SOS không thể lọt ra.
```json
{
  "data": {
    "current": {
      "caseId": "0b5e7c1a-9f2d-4a63-8e10-5c4d3b2a1f00",
      "caseCode": "WW-CASE-2026-0042",
      "status": "PLAN_ACTIVE",
      "readOnly": false,
      "psychologistName": "Nguyễn Minh An",
      "submissions": [
        { "id": "3d2c1b0a-8e7f-4d6c-9b5a-4e3d2c1b0a99", "kind": "CHAT", "title": "Áp lực dự án cuối năm", "submittedAt": "2026-11-03T02:15:00Z", "reviewed": true }
      ],
      "advice": [
        { "id": "7a6b5c4d-3e2f-4a1b-8c9d-0e1f2a3b4c5d", "content": "Cảm ơn bạn đã chia sẻ. Mình hẹn gặp bạn vào thứ Năm nhé.", "createdAt": "2026-11-03T07:40:00Z" }
      ],
      "appointment": { "id": "1f2e3d4c-5b6a-4978-8a9b-0c1d2e3f4a5b", "scheduledAt": "2026-11-06T03:00:00Z", "details": "Phòng họp Hoa Sen, tầng 5", "updatedAt": "2026-11-03T07:42:00Z" },
      "plan": { "id": "9e8d7c6b-5a49-4382-9716-0f1e2d3c4b5a", "goal": "Giảm làm thêm giờ", "employeeActions": "Chia nhỏ việc theo ngày", "specialistSupport": "Trao đổi 2 tuần một lần", "reviewDate": "2026-11-20", "updatedAt": "2026-11-06T04:10:00Z" },
      "checkins": [
        { "id": "2b3c4d5e-6f70-4812-9a3b-4c5d6e7f8091", "progressNote": "Tuần này mình về đúng giờ 3 ngày.", "barriersNote": null, "createdAt": "2026-11-13T09:00:00Z" }
      ],
      "canCheckin": true
    },
    "previous": [
      { "caseId": "5c4b3a29-1807-4f6e-8d5c-4b3a29180716", "caseCode": "WW-CASE-2026-0007", "status": "ARCHIVED", "createdAt": "2026-03-02T02:00:00Z", "archivedAt": "2026-05-10T08:00:00Z" }
    ]
  }
}
```

#### 4. Toàn văn bài tự đánh giá cho Tâm lý viên (`GET /api/v1/psychologist/cases/:caseId/submissions/:subId`)
Với phiên chat, `messages` và `aiSignalSummary` có dữ liệu còn `questionSet`, `openAnswers`, `quizChoices`, `notReadyCount` rỗng hoặc `null`. Giao diện chọn câu hỏi và nhãn phương án theo `questionSet` (`D53`). Câu mở bị bỏ qua không có trong `openAnswers`.
```json
{
  "data": {
    "id": "8c7b6a59-4837-4261-9504-a3b2c1d0e9f8",
    "kind": "ASSESSMENT",
    "title": null,
    "submittedAt": "2026-11-03T02:15:00Z",
    "reviewedAt": null,
    "sos": null,
    "messages": [],
    "aiSignalSummary": null,
    "questionSet": 2,
    "openAnswers": [
      { "position": 1, "answer": "Mình hay mất ngủ vì lo deadline.", "triggeredSos": false }
    ],
    "quizChoices": [3, 4, 2, 6, 0, 1, 2, 3, 4, 5, 6, 3],
    "notReadyCount": 2
  }
}
```

#### 5. Hái một bông hoa (`POST /api/v1/games/secret-garden/flowers/:id/pick`)
```json
{
  "data": {
    "id": "6f1b6a3e-2c4d-4f6a-9b1e-0d7a5c2e8f10",
    "flowerType": "TULIP",
    "content": "Hôm nay mình đã hoàn thành một việc khó.",
    "heartCount": 4,
    "likedByMe": false,
    "repliedByMe": false,
    "isSeed": false,
    "sampleReply": null
  }
}
```
Không có tác giả, người hái, phòng ban hay thời điểm trồng. Rạn (`GET …/reef`) chỉ trả vị trí, chưa có lời nhắn:
```json
{
  "data": {
    "flowers": [
      { "id": "6f1b6a3e-2c4d-4f6a-9b1e-0d7a5c2e8f10", "flowerType": "TULIP", "x": 0.41, "y": 0.62, "mine": false, "isSeed": false },
      { "id": "0c9e2f4a-7b1d-4e3a-8f6c-5d2b1a0e9c87", "flowerType": "KELP", "x": 0.18, "y": 0.3, "mine": true, "isSeed": false }
    ]
  }
}
```

#### 6. Hạn mức *Dear Little Me* (`GET /api/v1/games/dear-little-me/quota`)
```json
{
  "data": {
    "used": 1,
    "limit": 3,
    "remaining": 2,
    "resetsAt": "2026-03-11T00:00:00+07:00",
    "consentRequired": false,
    "consentVersion": "v1",
    "aiEnabled": true
  }
}
```

---

## 4. Bảng Mã lỗi Nghiệp vụ Chuẩn hóa (`ERR-*`)

| Mã lỗi | HTTP | Điều kiện kích hoạt | Thông điệp hiển thị đề xuất |
|---|---|---|---|
| `ERR-AUTH-001` | `401` | Sai email, sai mật khẩu hoặc chọn sai khu vực vai trò | *"Thư điện tử hoặc mật khẩu chưa đúng cho khu vực này."* |
| `ERR-AUTH-002` | `423` | Đăng nhập sai 5 lần liên tiếp trong 15 phút | *"Tài khoản tạm khóa 15 phút để bảo vệ an toàn. Vui lòng thử lại sau [X] phút."* |
| `ERR-AUTH-003` | `400` | Mã mời sai, đã dùng hoặc quá hạn 72 giờ | *"Mã mời không hợp lệ, đã được sử dụng hoặc đã hết hạn. Vui lòng liên hệ quản trị hoặc tâm lý viên để cấp mã mới."* |
| `ERR-AUTH-004` | `422` | Chưa tích ô Đồng thuận bảo mật hoặc mật khẩu $< 12$ ký tự | *"Bạn cần đặt mật khẩu tối thiểu 12 ký tự và đồng ý với điều khoản bảo mật."* |
| `ERR-AUTH-005` | `422` | Vai trò hoặc phân công không hợp lệ: thiếu phòng ban/TLV/phạm vi theo vai trò, TLV chính == TLV dự phòng, TLV không `ACTIVE` | *"Vai trò hoặc người phụ trách chưa hợp lệ. Vui lòng kiểm tra lại các mục được đánh dấu."* |
| `ERR-AUTH-006` | `409` | Cố khóa tài khoản Tâm lý viên đang còn nhân sự hoặc hồ sơ phụ trách | *"Vui lòng chuyển giao toàn bộ phần việc của Tâm lý viên này trước khi khóa tài khoản."* |
| `ERR-AUTH-007` | `400` | Token đặt lại mật khẩu sai, đã dùng hoặc quá 30 phút | *"Liên kết đặt lại mật khẩu không còn hiệu lực. Vui lòng yêu cầu liên kết mới."* |
| `ERR-AUTH-008` | `422` | Nhập sai mật khẩu hiện tại khi đổi mật khẩu | *"Mật khẩu hiện tại chưa đúng."* |
| `ERR-ADM-001` | `409` | Email đã có tài khoản; nếu tài khoản đang khóa, `details` gợi ý mở lại | *"Email này đã có tài khoản trong hệ thống."* |
| `ERR-ADM-002` | `409` | Thao tác không hợp với trạng thái hoặc vai trò hiện tại của tài khoản | *"Không thể thực hiện với trạng thái hiện tại của tài khoản."* |
| `ERR-ADM-003` | `409` | Tự khóa chính mình hoặc khóa Quản trị cuối cùng | *"Hệ thống cần ít nhất một Quản trị đang hoạt động."* |
| `ERR-ADM-004` | `409` | Cấp mã mời cho tài khoản không còn `PENDING` | *"Tài khoản này đã kích hoạt hoặc đã khóa nên không cần mã mời."* |
| `ERR-ADM-005` | `409` | Xác nhận lượt import còn lỗi, đã hết hạn hoặc dữ liệu đã thay đổi | *"Danh sách cần được kiểm tra lại. Vui lòng tải tệp lên lần nữa."* |
| `ERR-ADM-006` | `409` | Người nhận bàn giao đang giữ vai còn lại của một số nhân viên | *"Cần chọn thêm người thay vào vai còn lại cho các nhân viên được liệt kê."* |
| `ERR-ADM-007` | `409` | Trùng mã giữa các phòng ban và Khối | *"Mã này đã được sử dụng."* |
| `ERR-ADM-008` | `409` | Vô hiệu hóa phòng ban còn nhân sự, hoặc Khối còn phòng ban | *"Vui lòng chuyển nhân sự hoặc phòng ban sang nơi khác trước."* |
| `ERR-ADM-009` | `409` | Sửa tham số chỉ đổi được khi triển khai | *"Tham số này do đội kỹ thuật quản lý."* |
| `ERR-ADM-010` | `409` | Tắt đường dây nóng cuối cùng | *"Phải còn ít nhất một đường dây nóng đang bật."* |
| `ERR-ADM-011` | `409` | Tắt hoặc sửa từ cấm Nhóm 1 mà không gửi `confirmed: true` | *"Từ này giúp phát hiện nguy cơ an toàn. Hãy xác nhận nếu bạn chắc chắn muốn thay đổi."* |
| `ERR-CHAT-001` | – | *Không còn dùng từ v1.5 (`D31`): Chat AI không chặn Nhóm 2–5. Không tái sử dụng mã này.* | – |
| `ERR-CHAT-002` | `422` | Phiên chat đã chạm giới hạn 50 lượt nhắn (D17) | *"Phiên trò chuyện này đã đủ dài (50 lượt). Bạn có thể lưu lại, gửi cho Tâm lý viên hoặc mở phiên mới nhé."* |
| `ERR-CHAT-003` | `409` | Cố xóa cứng phiên chat đã gửi Tâm lý viên | *"Phiên trò chuyện đã gửi cho Tâm lý viên không thể xóa trực tiếp."* |
| `ERR-CHAT-004` | `409` | Cố thu hồi phiên khi TLV đã đọc hoặc phiên `SOS_PENDING_CONFIRM`/`SOS_ESCALATED` | *"Không thể thu hồi phiên đã được Tâm lý viên tiếp nhận hoặc phiên cảnh báo an toàn."* |
| `ERR-CHAT-005` | `409` | Gửi tin nhắn hoặc đổi tiêu đề phiên đã `SUBMITTED` (chỉ đọc). Phiên `SOS_ESCALATED` **vẫn nhắn tiếp được** | *"Phiên này đã được gửi đi nên bạn không chỉnh sửa hoặc nhắn tiếp được. Bạn có thể mở phiên mới nhé."* |
| `ERR-CHAT-006` | `409` | Phiên đang bận: AI đang trả lời (khóa `reply_expires_at` tự hết hạn) hoặc đang xác nhận an toàn | *"Phiên đang xử lý, bạn đợi một chút rồi thử lại nhé."* |
| `ERR-SOS-001` | `409` | Tiếp nhận hoặc kết luận ca đã có Tâm lý viên khác tiếp nhận | *"Ca này đã được một Tâm lý viên khác tiếp nhận."* |
| `ERR-SOS-002` | `409` | Kết luận khác với kết luận đã ghi nhận của ca | *"Ca này đã có kết luận khác."* |
| `ERR-CASE-001` | `422` | Bấm Lưu trữ hồ sơ khi chưa có Phiếu Đánh giá chuẩn hóa nào | *"Vui lòng hoàn tất ít nhất 01 Phiếu Đánh giá chuẩn hóa trước khi lưu trữ hồ sơ."* |
| `ERR-CASE-002` | `409` | Thao tác ghi trên hồ sơ đã `ARCHIVED`, `FROZEN_OFFBOARDED` hoặc `PURGED`, kể cả check-in của nhân viên | *"Hồ sơ này đã đóng ở chế độ chỉ đọc và không thể chỉnh sửa."* |
| `ERR-CASE-003` | `422` | Hồ sơ chưa đủ điều kiện: đặt lịch khi chưa có bài gửi (`NO_SUBMISSION`), lập kế hoạch khi chưa có lịch hẹn (`NO_APPOINTMENT`) | *"Hồ sơ chưa đủ điều kiện cho thao tác này."* |
| `ERR-CASE-004` | `409` | Mời làm Tự đánh giá khi nhân viên chưa kích hoạt hoặc đã nghỉ việc | *"Nhân viên này chưa thể nhận lời mời."* |
| `ERR-ERA-001` | `409` | Sửa hoặc thực hiện lại yêu cầu xóa sớm đã hoàn tất | *"Yêu cầu này đã được xử lý xong."* |
| `ERR-ERA-002` | `409` | Tạo yêu cầu xóa sớm cho người chưa nghỉ việc, hoặc người đã có yêu cầu chưa hoàn tất | *"Không thể tạo yêu cầu xóa sớm cho người này lúc này."* |
| `ERR-ERA-003` | `409` | Thực hiện xóa sớm khi người đó còn ca SOS chưa kết luận (xóa lúc này sẽ mất nội dung Tâm lý viên cần đọc) | *"Người này còn một ca an toàn chưa có kết luận. Vui lòng xử lý ca đó trước."* |
| `ERR-MGR-001` | `422` | Quản lý lọc kỳ `WEEK`/`CUSTOM` ở cấp Phòng ban/Khối hoặc kỳ chồng lấn | *"Để bảo vệ quyền riêng tư, thống kê theo Phòng ban/Khối chỉ hỗ trợ kỳ Tháng hoặc Quý theo lịch."* (cũng trả khi `from`/`to` không trùng ranh giới tháng/quý dương lịch, `WEEK` không phải thứ Hai đến Chủ nhật, hoặc `CUSTOM` dài quá 366 ngày) |
| `ERR-GAME-001` | `403` | Gọi AI *Dear Little Me* khi chưa bấm đồng thuận riêng (D7) | *"Vui lòng xác nhận đồng thuận xử lý ảnh trước khi dùng tính năng AI, hoặc chọn tự tải 2 ảnh thủ công."* |
| `ERR-GAME-002` | `429` | Hết hạn mức 3 lượt tạo ảnh AI/ngày (*Dear Little Me*) | *"Bạn đã dùng hết 3 lượt tạo ảnh AI hôm nay. Bạn vẫn có thể tự tải ảnh ngày bé thủ công hoặc quay lại vào ngày mai."* |
| `ERR-GAME-003` | `503` | Lỗi kỹ thuật/timeout từ nhà cung cấp AI tạo ảnh (đã hoàn quota, D21) | *"Dịch vụ tạo ảnh tạm thời bận. Lượt sử dụng của bạn không bị trừ; bạn có thể thử lại hoặc tự tải 2 ảnh thủ công."* |
| `ERR-GAME-004` | `429` | Vượt hạn mức *Khu vườn bí mật*: `detail.code` là `DAILY_LIMIT` (3 hoa/ngày, 10 lời đáp/ngày), `DAILY_PICK_LIMIT` (hái 3 bông/ngày, D51) hoặc `ALREADY_REPLIED` | *"Bạn đã đạt giới hạn chia sẻ hôm nay (hoặc đã gửi lời đáp cho bông hoa này). Hẹn gặp lại bạn vào ngày mai nhé!"* |
| `ERR-GAME-005` | `403` | Tài khoản đang bị tự động tạm khóa quyền Báo cáo 7 ngày (D15) | *"Tính năng báo cáo tạm thời không khả dụng."* |
| `ERR-GAME-006` | `422` | Hoa/lời đáp dính từ cấm Nhóm 2–5 hoặc thông tin liên hệ | *"Lời nhắn có chứa từ ngữ chưa phù hợp, bạn điều chỉnh lại một chút nhé!"* |
| `ERR-GAME-007` | `422` | Hoa/lời đáp dính Nhóm 1; giao diện mở khối SOS, không định danh | *"Có vẻ bạn đang trải qua khoảng thời gian khó khăn. Hãy hít thở sâu và chia sẻ với người thân hoặc chuyên gia nhé!"* |
| `ERR-GAME-008` | `422` | Nhà cung cấp AI từ chối ảnh (chính sách nội dung, không thấy khuôn mặt); đã hoàn lượt | *"Chưa tạo được ảnh từ tấm này. Lượt sử dụng của bạn không bị trừ; bạn thử ảnh khác hoặc tự tải 2 ảnh thủ công nhé."* |
| `ERR-GAME-009` | `409` | Đồng thuận theo phiên bản nội dung đã cũ | *"Nội dung đồng thuận vừa được cập nhật. Bạn đọc lại và xác nhận giúp nhé."* |
| `ERR-GAME-010` | `409` | Tắt hoặc chuyển nhóm câu luận quẻ đang bật cuối cùng của một nhóm | *"Mỗi nhóm quẻ cần còn ít nhất một câu đang bật."* |
| `ERR-COMMON-*` | nhiều | Lỗi chung theo status code, xem [10 §2.2](./10_Kien_Truc_Backend_Va_Quy_Uoc_API.md) | – |
