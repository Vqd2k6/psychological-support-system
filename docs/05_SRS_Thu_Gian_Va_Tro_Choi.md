# 05. Đặc tả Yêu cầu Chức năng (SRS) — Phân hệ Thư giãn & 6 Trò chơi Giải trí Tâm lý

> **Mã tài liệu:** `WW-SRS-05` | **Phiên bản:** `1.7` *(đồng bộ D7, D9, D12, D15, D21, D24, D26, D29, D30, D31, D38: Vertex AI (Gemini) Image Generation qua Adapter, hoàn quota khi lỗi kỹ thuật, Khu vườn bí mật chống spam + khóa báo cáo 7 ngày theo ngưỡng >=3 cùng tác giả/24h hoặc >=5/1h)* | **Liên kết:** [← 04. SRS Trợ lý AI & An toàn](./04_SRS_Tro_Ly_AI_Va_An_Toan.md) · [Mục lục](./README.md) · [06. Mô hình Dữ liệu, Phân quyền & NFR →](./06_Mo_Hinh_Du_Lieu_Phan_Quyen_Va_NFR.md)

Tài liệu này đặc tả đầy đủ phân hệ **Thư giãn và Trò chơi** dành cho **Nhân viên**, dựa trên `Ý TƯỞNG TRÒ CHƠI.pdf`, `NGÂN HÀNG CÂU LUẬN QUẺ.pdf`, `DANH SÁCH TỪ CẤM.pdf`, `WorkWell-prototype-cap-nhat.html` và các quyết định đã chốt cùng Stakeholder.

---

## 1. Nguyên tắc Chung của Phân hệ Thư giãn & Trò chơi (`BR-GAME`)

1. **Cô lập tuyệt đối khỏi đánh giá tâm lý (`BR-GAME-01`):** Mọi nội dung nhân viên viết, chọn hoặc tạo trong phân hệ Thư giãn và 6 trò chơi **hoàn toàn nằm ngoài phần tự đánh giá**, không gắn vào hồ sơ Tâm lý viên và không ảnh hưởng tới bất kỳ đánh giá/thống kê tâm lý nào của nhân viên.
2. **Không lưu trữ nội dung riêng tư không cần thiết (`BR-GAME-02`):**
   - *Blend Your Mood*, *Gieo quẻ*, *Bản đồ năng lượng*, *Khu vườn nhỏ* (và *Viết tự do* khi được bật): xử lý nội dung cá nhân trên trình duyệt (client-side), không lưu văn bản tâm sự lên server.
   - *Dear Little Me*: ảnh hiện tại tải lên và ảnh kết quả do AI tạo chỉ lưu tạm trên server để xử lý và **tự động xóa vĩnh viễn sau tối đa 15 phút** (`TTL <= 15 minutes`); ảnh chỉ được gửi tới nhà cung cấp AI bên ngoài sau **đồng thuận riêng** của nhân viên.
   - *Khu vườn bí mật*: lưu CSDL để nhân viên toàn công ty tương tác **ẩn danh**, không bao giờ hiển thị danh tính tác giả cho người khác hoặc cho bất kỳ vai trò nào (Quản trị, Quản lý, Tâm lý viên); **hệ thống không có chức năng tra ngược tác giả** (D9).
3. **Thẩm mỹ & Trợ năng:** Tông màu pastel ấm áp, minh họa 2D dịu mắt, tôn trọng thiết lập `prefers-reduced-motion` (giảm hiệu ứng rung/nhấp nháy nếu người dùng bật chế độ giảm chuyển động).
4. **Đếm lượt chơi (`BR-GAME-03`):** Mở một trong 6 trò chơi thì ghi một lượt vào thống kê ẩn danh, mỗi người mỗi trò mỗi ngày tính một lần. Chỉ ghi mã trò chơi, không ghi nội dung; Dashboard chỉ hiện tổng số lượt, áp ngưỡng k như mọi số liệu khác.

---

## 2. Phân hệ Hoạt động Thư giãn & Chứng chỉ (`FR-RLX`)

### `FR-RLX-01`: 3 Hoạt động Thư giãn
- **Vị trí:** Trang **Thư giãn** (*"Nạp lại năng lượng trong vài phút từ những việc nhỏ"*), hiển thị thanh tiến độ *"Hôm nay bạn đã hoàn thành X / 3 hoạt động"* theo ngày Việt Nam (`Asia/Ho_Chi_Minh`).
- **Danh sách 3 hoạt động hiện hành:**
  1. **Uống nước (`WATER`):** Hướng dẫn *"Dành khoảng một phút để uống ba ngụm nước"*. Người dùng bấm uống từng ngụm (`1 → 3`) cùng 3 giọt nước và sân khấu cá ngựa đổi biểu cảm; sau ngụm thứ 3 (~1,9 giây) tự động ghi nhận hoàn thành.
  2. **Hít thở (`BREATH`):** Hướng dẫn *"Hít vào, giữ hơi, thở ra rồi thả lỏng. Mỗi nhịp kéo dài 4 giây"* trên khung ảnh Seahorses; chu kỳ 4–4–4–4 giây × 3 vòng (**48 giây**), tự chạy khi mở bài tập kèm vòng tròn phóng to/thu nhỏ (tự tắt hoạt ảnh khi giảm chuyển động).
  3. **Vận động nhẹ (`MOVE`):** Hướng dẫn *"Dành một phút để thả lỏng cổ, vai và cánh tay"* gồm 3 hiệp × 20 giây (**60 giây**: *Xoay cổ*, *Xoay khớp vai*, *Vươn tay*) kèm thanh bước và minh họa SVG cá ngựa chuyển động theo từng hiệp (tắt khi giảm chuyển động).
- **2 bài tạm ẩn (`SENSES` — *Để ý xung quanh*, `WRITING` — *Viết tự do*):** Tạm ẩn khỏi trang chọn bài và khóa link trực tiếp; vẫn giữ mã hoạt động trong DB/API để xem và tải lại chứng chỉ cũ.
- **Cơ chế hoàn thành:**
  - Khi kết thúc (hết thời gian với *Hít thở* / *Vận động nhẹ*, hoặc sau 3 ngụm của *Uống nước*), hệ thống tự động gọi API ghi nhận ngày hoàn thành (múi giờ Việt Nam `YYYY-MM-DD`, nếu lỗi mạng cho phép bấm **"Thử lại"**) và chuyển sang **Chứng chỉ của mình** kèm pháo hoa cá ngựa và cửa sổ chúc mừng. Người dùng có thể bấm **"Để lúc khác"** bất cứ lúc nào để dừng.
  - Ngày do máy chủ tính. Mỗi bài mỗi ngày chỉ có **một** chứng chỉ; hoàn thành lại trong ngày thì mở chứng chỉ đã có.

### `FR-RLX-02`: Quản lý & Tải Chứng chỉ Tham gia (PNG)
- Liệt kê các chứng chỉ đã đạt được kèm danh hiệu, tên hoạt động, ngày hoàn thành (`DD/MM/YYYY`) và lời chúc.
- Nút **"Xem chứng chỉ"** / **"Tải chứng chỉ PNG"**: Render trực tiếp tệp ảnh PNG (`1200 × 900 px`) theo 3 mẫu minh họa cá ngựa riêng của Seahorses cho `WATER`, `BREATH`, `MOVE` (nội dung & con dấu từ prototype kèm dòng *"Ngày hoàn thành: DD/MM/YYYY"*; chứng chỉ cũ `SENSES`/`WRITING` dùng khung mặc định), tên file `seahorses-<id>-<date>.png`.
- Nút **"Xóa chứng chỉ"** (có hộp thoại xác nhận) cho phép nhân viên chủ động xóa lịch sử chứng chỉ của mình.

---

## 3. Đặc tả Chi tiết 6 Trò chơi Giải trí Tâm lý (`FR-GAME`)

### `FR-GAME-01`: Trò chơi 1 — "Dear Little Me — Gửi em của ngày bé"
- **Mục đích:** Tạo cảm giác hoài niệm, tự trân trọng hành trình trưởng thành của bản thân.
- **Phong cách giao diện:** Phong cách album kỷ niệm trên giấy màu cát (`#F8E8C8`) với dải sóng biển ở mép (giao diện Seahorses, D50), nhiễu hạt nhẹ, trang trí băng keo giấy sọc xanh biển, sao biển, vỏ sò; bố cục gồm **2 khung ảnh Polaroid đặt cạnh nhau** (Trái: *Ảnh lúc nhỏ*; Phải: *Ảnh hiện tại*) và phần **lá thư viết tay** phía dưới.
- **Luồng chức năng & Tích hợp AI Tạo ảnh Lúc nhỏ:**
  0. **Đồng thuận riêng cho tính năng AI (D7 — bắt buộc trước khi gửi ảnh):** Trước lần đầu bấm **"Tạo ảnh lúc nhỏ bằng AI"** (và nhắc lại khi chính sách thay đổi), hiển thị hộp thoại riêng nêu rõ: (a) ảnh khuôn mặt là **dữ liệu nhạy cảm**; (b) ảnh được **gửi tới nhà cung cấp dịch vụ tạo ảnh AI bên ngoài** (ở giai đoạn 1; sau này có thể chuyển sang hạ tầng nội bộ); (c) nhà cung cấp bị ràng buộc **không lưu và không dùng ảnh để huấn luyện**; (d) ảnh trên server WorkWell tự xóa sau tối đa 15 phút; (e) có thể **từ chối** mà vẫn chơi bằng cách tải 2 ảnh thủ công. Có hai nút **"Đồng ý và tiếp tục"** / **"Không đồng ý — tự tải 2 ảnh"**; ghi nhận đồng thuận (thời điểm, phiên bản nội dung) vào Audit Log. **Nếu từ chối: không phát sinh bất kỳ request nào tới nhà cung cấp**, ảnh hiện tại chỉ xử lý trong trình duyệt.
     - Nhân viên **rút lại đồng thuận** được bất cứ lúc nào. Khi nội dung đồng thuận đổi phiên bản, hộp thoại hiện lại trước lần dùng kế tiếp.
  1. **Tải ảnh hiện tại:** Nhân viên chọn ảnh chân dung hiện tại (định dạng `JPEG`, `PNG`, `WebP`; dung lượng tối đa **10 MB**). Hệ thống tự kiểm tra kích thước/định dạng trước khi tải lên.
  2. **Tạo ảnh ngày bé bằng AI (Bắt buộc theo phạm vi đã chốt):**
     - Nhân viên bấm **"Tạo ảnh lúc nhỏ bằng AI"**.
     - Hệ thống kiểm tra **Hạn mức sử dụng AI (`AIGenerationQuota`)**: mặc định tối đa **3 lượt tạo ảnh AI / ngày / nhân viên** (Quản trị cấu hình được tại `FR-ADM-05`, reset 00:00 giờ Việt Nam). Hiển thị rõ số lượt còn lại (*"Còn 2/3 lượt tạo ảnh AI hôm nay"*).
     - **Quy tắc trừ & hoàn lượt (D21):** Chỉ trừ 1 lượt khi API tạo ảnh trả kết quả **thành công** (bao gồm trường hợp nhân viên không ưng và bấm tạo lại). Nếu phát sinh **lỗi kỹ thuật hoặc quá hạn (timeout / HTTP 5xx)** từ nhà cung cấp AI -> **KHÔNG trừ lượt (hoàn lại quota)** và thông báo thân thiện.
     - **Ảnh bị nhà cung cấp từ chối** (chính sách nội dung, không nhận ra khuôn mặt): hoàn lượt và gợi ý thử ảnh khác hoặc tự tải 2 ảnh.
     - Gọi dịch vụ AI Image Generation (age-regression) với **1 ảnh hiện tại** qua **lớp trừu tượng nhà cung cấp (`ImageGenerationProvider`)**: giai đoạn 1 chốt dùng **Google Vertex AI (Gemini) Zero-Retention (`D26`, `D30`)**, giai đoạn sau có thể thay bằng mô hình triển khai nội bộ **không đổi nghiệp vụ**. Tạo ảnh phiên bản thời thơ ấu giữ các nét nhận diện tương đồng, kèm thanh trạng thái xử lý (SLA mục tiêu $\le 30$ giây, cho phép hủy). Payload gửi đi **không chứa** `user_id`/email/họ tên. Ảnh upload gốc chỉ xử lý trong RAM (không lưu); ảnh kết quả lưu **mã hóa trong Redis với `EXPIRE 900`** (`D29`) và tải qua URL ký $\le 15$ phút.
     - **Chế độ dự phòng (Fallback):** Nếu nhân viên đã hết 3 lượt AI trong ngày, hoặc muốn dùng ảnh thật hồi nhỏ, hoặc dịch vụ AI tạm thời gián đoạn -> luôn cho phép bấm **"Tải ảnh ngày bé từ thiết bị"** để tự ghép 2 ảnh thủ công (xử lý trực tiếp trên trình duyệt).
  3. **Viết lời nhắn & Trang trí:**
     - Ô nhập *"Gửi em của ngày bé…"* hiển thị bằng **font chữ viết tay**, tối đa **600 ký tự**.
     - Phần **Hoàn thiện** chỉ hiện khi đã có **ít nhất 1 ảnh**, gồm 4 nút **"Trang trí"**, **"Xem trước bưu thiếp"**, **"Tải bưu thiếp PNG"**, **"Làm lại"** và một dòng tóm tắt trang trí đang dùng.
     - **Trang trí** mở cửa sổ riêng: bên trái là **đúng tấm bưu thiếp sẽ tải về** (vẽ bằng canvas), bên phải (dưới, trên điện thoại) là khay **sticker giấy cắt** (cá ngựa, sao biển, vỏ sò, san hô, cá, bong bóng, rong biển, mỏ neo, thuyền), tối đa **12 sticker**. **Kéo sticker từ khay thả vào thiệp** để dán đúng chỗ, hoặc **bấm** để dán vào chỗ trống kế tiếp (tránh ảnh và chữ). Trên thiệp: kéo thả hoặc **phím mũi tên** để đổi chỗ, nút × hoặc phím *Delete* để gỡ. Chọn màu **băng keo** dán khung ảnh (*Xanh biển*, *Hồng*, *Vàng cát*, *Không dán*). Nút **"Trang trí mẫu"** dán lại bộ mặc định (băng keo xanh biển, sao biển, vỏ sò) và **"Bỏ hết trang trí"** gỡ tất cả. Vị trí sticker lưu theo tỷ lệ bưu thiếp nên thấy sao thì PNG ra vậy; album trên trang chỉ hiện sticker để nhìn.
  4. **Lưu & Tải về / Làm lại:**
     - Nút **"Xem trước bưu thiếp"**: mở cửa sổ hiện đúng ảnh PNG sẽ tải về (trên điện thoại album xếp 1 cột nên bố cục khác bưu thiếp), có nút tải về dùng lại ảnh đã vẽ.
     - Nút **"Tải bưu thiếp PNG"**: Render toàn bộ 2 khung ảnh + lời nhắn + trang trí thành 1 ảnh PNG độ phân giải cao (`1000 × 1100 px`, tên file `dear-little-me.png`) tải về thiết bị.
     - Nút **"Làm lại"**: Xóa sạch phiên hiện tại để thực hiện lại.
- **Ràng buộc Bảo mật Ảnh Sinh trắc học (Bắt buộc — Đã chốt với Stakeholder):**
  - Ảnh chân dung hiện tại tải lên server và ảnh kết quả AI sinh ra **chỉ lưu trữ tạm thời (ephemeral storage)** để phục vụ hiển thị/tải xuống và **tự động xóa vĩnh viễn khỏi server sau tối đa 15 phút** (`TTL <= 15 phút`) nhờ cơ chế hết hạn khóa (`EXPIRE 900`) của Redis (`D29`); ảnh upload gốc không được ghi xuống đĩa.
  - Tuyệt đối không lưu ảnh vào hồ sơ nhân viên và không dùng ảnh để huấn luyện AI (hợp đồng nhà cung cấp phải có điều khoản **không lưu / không huấn luyện — zero-retention**; việc bật tính năng cần hoàn tất **đánh giá tác động xử lý dữ liệu cá nhân**, xem `NFR-SEC-05` tại [06](./06_Mo_Hinh_Du_Lieu_Phan_Quyen_Va_NFR.md)). Hiển thị thông báo minh bạch *"Ảnh của bạn được tự động xóa khỏi máy chủ tối đa sau 15 phút"* ngay cạnh nút tải ảnh.
  - Khi nhân viên bấm **Tải xuống** hoặc **Hủy**, giao diện yêu cầu máy chủ xóa ảnh ngay, không chờ hết 15 phút.

---

### `FR-GAME-02`: Trò chơi 2 — "Blend Your Mood — Sinh tố cảm xúc"
- **Mục đích:** Giúp nhân viên gọi tên cảm xúc hiện tại và giải tỏa căng thẳng qua thao tác dầm trái cây theo mục tiêu nhịp và thưởng thức thành phẩm tươi mát.
- **Luồng chức năng:**
  1. **Chọn trái cây & Gắn cảm xúc:**
     - Hiển thị **6 loại trái cây** với màu sắc đặc trưng: 🍓 *Dâu* (`#F07998`), 🍌 *Chuối* (`#F6DB79`), 🥭 *Xoài* (`#F7B555`), 🍍 *Dứa* (`#F0CF77`), 🫐 *Việt quất* (`#9994CE`), 🍊 *Cam* (`#F5A062`).
     - Chọn tối thiểu **1 loại trái cây** (tối đa 6). Với mỗi trái cây được chọn, xuất hiện ô nhập *"Cảm xúc của bạn..."* (tùy chọn, tối đa **50 ký tự**), đồng thời hình ảnh nguyên liệu xuất hiện bên trong bình xay.
     - Mục tiêu dầm tối thiểu là **10 lần** cho 1 phần trái cây và tự động tăng **+4 lần** cho mỗi phần trái cây thêm vào (kể cả khi chọn từ đầu hoặc kéo/chạm hoa quả trôi nổi thả thêm lúc đang dầm).
  2. **Bắt đầu & Dầm đủ số lần mục tiêu:**
     - Nút **"START"** chỉ kích hoạt khi đã chọn ít nhất 1 trái cây.
     - Nhấn **START** -> ghi nhận nhịp dầm đầu tiên, nút chuyển thành **"Dầm tiếp"** (kèm nút phụ **"Dừng và làm lại"**), hiển thị bộ đếm `X / Y lần dầm` cùng thanh tiến độ `<progress>`.
     - Mỗi lần nhân viên nhấn liên tục (chuột / chạm cảm ứng / phím Space): chày dầm bên trong bình chuyển động lên xuống theo hiệu ứng đàn hồi, mực sinh tố dâng dần (tối đa 90%), màu nền chuyển dải gradient hòa trộn từ các loại trái cây đã chọn và độ rõ của miếng trái cây mờ dần mô phỏng quá trình nghiền nhỏ.
  3. **Hoàn thành (Rót ra ly & Lời chúc tươi mát):**
     - Khi đạt đủ số lần dầm mục tiêu (`X >= Y`), hệ thống tự động phát chuỗi chuyển động **cối nghiêng rót sinh tố ra ly** (giảm chuyển động khi người dùng bật `prefers-reduced-motion` hoặc công tắc Giảm chuyển động), hiển thị **Lời chúc tươi mát** cùng tên ly sinh tố hòa trộn, danh sách nguyên liệu & cảm xúc đã gắn và nút **"Làm ly khác"**.

---

### `FR-GAME-03`: Trò chơi 3 — "Gieo Quẻ (Thầy Mèo)"
- **Mục đích:** Tạo tiếng cười nhẹ nhàng, tích cực với nhân vật **Thầy Mèo** trước bối cảnh sân chùa pastel ấm áp.
- **Luồng 4 Màn hình nối tiếp:**
  1. **Màn hình 1 — Mở đầu:** Tiêu đề *"Gieo Quẻ"*, dòng phụ *"Xin một quẻ cho vui, tin một chút thôi nha"*, minh họa Thầy Mèo ôm ống xăm trước sân chùa và nút **"Bắt đầu xin quẻ"**.
  2. **Màn hình 2 — Điền thông tin (Bước 1/2):**
     - `Tên hiển thị` (tùy chọn, tối đa 32 ký tự).
     - `Ngày sinh` (tùy chọn, chọn ngày hợp lệ từ `1900-01-01` đến hiện tại): ngay khi nhập, hệ thống **tự động tính và hiển thị Cung hoàng đạo** (12 cung Dương lịch) và **Con giáp** (12 con giáp theo Âm lịch Việt Nam / Chinese Calendar `Asia/Ho_Chi_Minh`).
     - `Hôm nay con thấy sao?` (thẻ chọn tâm trạng tùy chọn): *Ổn áp / Vui vẻ*, *Bình yên*, *Hơi mệt*, *Rối như tơ / Bận tâm*, *Lười vô đối*.
     - `Điều con lo nhất lúc này` (thẻ chọn nỗi lo tùy chọn): *Deadline*, *Crush chưa rep*, *Ví tiền*, *Hôm nay ăn gì / Chỉ muốn chơi*.
     - Nút **"Lắc ống xăm"** chuyển sang Bước 2/2.
  3. **Màn hình 3 — Lắc ống xăm (Bước 2/2):**
     - Minh họa ống xăm ở trung tâm + chỉ báo tiến trình **3 chấm tròn** (`○ ○ ○` → `● ○ ○` → `● ● ○` → rút quẻ).
     - Hỗ trợ **2 cách tương tác**: bấm nút **"Lắc!"** đủ 3 lần HOẶC bấm **"Bật lắc thiết bị"** và lắc trực tiếp điện thoại đủ 3 lần (sử dụng Web API `DeviceMotionEvent` — có bước gọi `DeviceMotionEvent.requestPermission()` trên iOS Safari, ngưỡng gia tốc $> 14\text{ m/s}^2$, chống rung liên tiếp trong 650ms, hỗ trợ rung phản hồi `navigator.vibrate(45)` nếu thiết bị hỗ trợ; fallback mượt sang nút bấm nếu thiết bị không có cảm biến).
  4. **Màn hình 4 — Thẻ kết quả:**
     - Hiển thị **thẻ quẻ giấy kiểu Seahorses** (thanh gỗ xăm nghiêng bên trái, minh họa Thầy Mèo nháy mắt vẫy tay, bong bóng lời phán, ô vàng lời nhắn và dấu mộc tròn đỏ `"THẦY MÈO ĐÃ PHÁN • CẤM CÃI •"`) gồm đầy đủ:
       - **Hạng quẻ (trên thanh gỗ & tiêu đề):** `ĐẠI CÁT` (độ may mắn ngẫu nhiên `80%–99%`) hoặc `TRUNG CÁT` / `CÁT` (độ may mắn ngẫu nhiên `50%–79%`).
       - **Số quẻ** (`01–99`), **Ngày tháng** hiện tại (giờ Việt Nam).
       - **Tên người chơi**, **Cung hoàng đạo**, **Con giáp** (nếu có nhập).
       - **Lời phán của Thầy Mèo** (chọn ngẫu nhiên từ ngân hàng câu luận quẻ theo luật ưu tiên bên dưới).
       - **4 Chỉ số may mắn:** *Độ may mắn (%)*, *Khả năng gặp crush (1–5 sao hoặc %)*, *Màu may mắn*, *Con số may mắn (0–9)*.
     - Các nút thao tác: **"Tải thẻ về"** (xuất tệp PNG `que-thay-meo.png` tỷ lệ `1080 × 1920`), **"Gieo lại"** và **"Đổi thông tin"**.
- **Luật chọn Lời phán từ Ngân hàng 46 Câu Luận Quẻ (`NGÂN HÀNG CÂU LUẬN QUẺ.pdf` — quản trị động tại `FR-ADM-05`):**
  - Quản trị thêm, sửa, tắt câu; mỗi nhóm phải còn ít nhất một câu đang bật.
  - Nếu chọn nỗi lo **`Crush chưa rep`** -> Ưu tiên lấy ngẫu nhiên từ **Nhóm 3: Tình Duyên & Crush** (10 câu).
  - Nếu chọn nỗi lo **`Deadline`** hoặc **`Ví tiền`** -> Ưu tiên lấy ngẫu nhiên từ **Nhóm 4: Công Việc, Học Tập & Ví Tiền** (10 câu).
  - Các trường hợp khác -> Nếu dấu mộc là **`ĐẠI CÁT`** lấy từ **Nhóm 1: Đại Cát** (12 câu); nếu là **`TRUNG CÁT / CÁT`** lấy từ **Nhóm 2: Trung Cát / Cát** (14 câu).

---

### `FR-GAME-04`: Trò chơi 4 — "Khu vườn bí mật (Secret Garden)"
- **Mục đích:** Tạo kết nối tích cực, đồng cảm **ẩn danh hoàn toàn** giữa các nhân viên trong cùng công ty.
- **Phong cách giao diện:** Rạn san hô dưới nước vẽ kiểu giấy cắt (giao diện Seahorses, D50). Hoa đung đưa, bông hái được phát sáng nhẹ; đàn cá bơi ngang, cua bò trên cát, tôm nhảy, sứa trôi, cá ngựa nhấp nhô và bong bóng nổi lên. Các sinh vật chỉ để trang trí (không bấm được, trình đọc màn hình bỏ qua) và đứng yên khi người dùng bật giảm chuyển động.
- **Bố cục & Chức năng chi tiết:**
  1. **Màn hình chính:**
     - Tiêu đề *"Khu Vườn Bí Mật"* + dòng dẫn *"Thả điều chưa nói xuống rạn san hô. Không ai biết đó là bạn."*
     - **Rạn hoa cuộn ngang (D51):** rạn gồm **4 khu** nằm cạnh nhau — *Rạn san hô*, *Rừng rong biển*, *Bãi cát vàng*, *Hang đá ngầm* — mỗi khu rộng bằng khung nhìn, có cảnh nền riêng. Người dùng vuốt/cuộn ngang (dừng đúng từng khu), bấm **"Khu trước" / "Khu tiếp theo"** hoặc chấm chỉ khu; dòng *"Khu 2/4 · Rừng rong biển"* báo khu đang xem. Khung rạn nhận tiêu điểm bàn phím để cuộn bằng phím mũi tên.
     - Mỗi bông nằm đúng vị trí người trồng đã chọn (`x` theo cả dải 4 khu, `y` theo lớp đáy cát; bông ở thấp hơn trông gần hơn nên to hơn). Rạn hiện tối đa **60 bông hái được** (bông cũ trước để bông nào cũng tới lượt) và **20 bông của chính mình** còn đang nở, gắn nhãn *"Của bạn"* và không hái được. Rạn tải lại mỗi 30 giây.
     - **Bộ đếm số hoa đang nở** (tổng số hoa `VISIBLE` của người còn làm việc), cập nhật mỗi 30 giây khi trang đang mở.
     - Cụm icon quản lý góc phải: **Hộp thư lời đáp** (xem lời đáp ẩn danh người khác gửi cho hoa của mình & lời đáp mình đã gửi) và **Lịch sử hoa đã trồng** (xem lại các bông hoa của chính mình kèm số lượt tim và nút **"Xóa bông hoa này"** cho phép tác giả tự xóa hoa mình đã trồng — D21).
     - 2 nút chính phía dưới: **"Trồng bông hoa"** và **"Hái bông hoa"**; 3 nút phụ: **"Giỏ hoa đã hái"**, **"Hộp thư lời đáp"**, **"Lịch sử hoa đã trồng"**. Cuối trang: *"Hôm nay bạn còn X lượt trồng hoa, Y lượt hái hoa và Z lời đáp."*
  2. **Trồng bông hoa (`Plant Flower`) & Chống Spam (D21):**
     - **Giới hạn chống spam:** Mỗi nhân viên trồng tối đa **3 bông hoa/ngày** và gửi tối đa **10 lời đáp/ngày** (cấu hình được tại `FR-ADM-05`, reset 00:00 giờ Việt Nam). Khi chạm giới hạn hiển thị thông báo dịu dàng hẹn quay lại ngày mai.
     - Bấm **"Trồng bông hoa"** mở khay **10 loài hoa biển**: Hoa cát vàng (`DAISY`), San hô hồng (`TULIP`), Sao biển (`SUNFLOWER`), Hải quỳ tím (`LAVENDER`), Hoa bong bóng (`CHERRY`), Rong biển xanh (`KELP`), Quạt biển cam (`SEA_FAN`), San hô nấm (`MUSHROOM`), Huệ biển (`SEA_LILY`), Sò ngọc trai (`PEARL`). Năm mã đầu giữ tên cũ trong API và CSDL; chỉ hình và tên hiển thị đổi theo giao diện Seahorses (D50).
     - **Kéo thả để trồng (D51):** kéo một loài từ khay thả vào chỗ muốn trồng trên rạn; kéo tới sát mép khung thì rạn tự cuộn sang khu bên cạnh. Thả ngoài rạn thì không trồng. Bấm (hoặc dùng bàn phím) vào một loài thì hoa được đặt vào **chỗ trống nhất của khu đang xem**. Một mầm mờ hiện ở chỗ đã chọn trong lúc viết lời nhắn; bấm **"Hủy"** thì mầm biến mất.
     - Loài vừa nở ở *Khu vườn nhỏ* (`FR-GAME-06`) được mang sang: khay mở sẵn, loài đó đứng đầu với nhãn *"Từ Khu vườn nhỏ"*.
     - Nhập lời nhắn ẩn danh trong hộp thoại *"Lời nhắn cho bông {tên loài}"* (Bắt buộc, tối đa **280 ký tự**).
     - Bấm **"Gieo xuống vườn"** -> Chạy **Bộ lọc Kiểm duyệt Tự động 5 nhóm + Regex thông tin liên hệ** (`FR-AI-06`):
       - Dính **Nhóm 1 (Tự hại)**: Chặn đăng, hiện popup dịu dàng + nút mở **Hỗ trợ ngay (SOS)** (giữ ẩn danh tuyệt đối; **không** gửi cảnh báo cho Tâm lý viên và **không** ghi nhận nội dung/định danh).
       - Dính **Nhóm 2–5 hoặc Regex URL/Email/SĐT**: Chặn đăng, hiện thông báo nhắc điều chỉnh nhẹ nhàng.
       - Hợp lệ: Lưu DB (`status = VISIBLE`, kèm vị trí `pos_x`, `pos_y`), bông nở ngay tại chỗ đã chọn, tăng bộ đếm hoa nở và xuất hiện trong lịch sử trồng hoa của tác giả với nhãn *"Đang nở trên rạn"* (đổi thành *"Đã có đồng nghiệp hái"* khi có người hái).
     - **Quyền tự xóa của tác giả (D21):** Trong tab *Lịch sử hoa đã trồng*, tác giả có thể bấm **"Xóa bông hoa"** (có hộp thoại xác nhận) -> chuyển `status = DELETED_BY_AUTHOR`, lập tức gỡ khỏi khu vườn chung và giảm bộ đếm hoa đang nở.
  3. **Hái bông hoa (`Pick Flower`) & Tương tác (D51):**
     - Bấm **"Hái bông hoa"** làm các bông hái được phát sáng, hiện *"Chạm vào một bông hoa đang phát sáng trên rạn để hái. Hôm nay bạn còn N lượt hái."* và cuộn tới khu gần nhất còn bông. Bông hái được là bông `VISIBLE`, **chưa ai hái**, **không thuộc về người đang hái**, **chưa bị người này báo cáo** và tác giả còn làm việc.
     - **Người chơi tự chọn bông:** chạm vào một bông mở hộp thoại hỏi lại *"Hái bông {tên loài}?"* — *"Bông hoa sẽ rời khu vườn và chỉ bạn đọc được lời nhắn."* với 2 nút **"Hái bông này"** / **"Để lại"**.
     - **Mỗi bông chỉ một người đọc:** hái xong, bông bay lên rồi biến khỏi rạn **với mọi người**, thẻ lời nhắn mở ra và bông vào **Giỏ hoa đã hái** của người hái. Hai người hái cùng lúc thì chỉ người đến trước được; người sau thấy *"Bông hoa này vừa được người khác hái."* và bông rời rạn.
     - **Giới hạn hái:** tối đa **3 bông/ngày** (`secret_garden_daily_pick_limit`, cấu hình được tại `FR-ADM-05`, reset 00:00 giờ Việt Nam). Hết lượt thì bông không hái được và hiện *"Hôm nay bạn đã hái đủ số hoa. Hẹn gặp lại bạn vào ngày mai nhé!"*. Mở lại bông mình đã hái không tốn thêm lượt.
     - Nếu rạn chưa có bông nào của người khác để hái, rạn có **3 hoa mầm mặc định của hệ thống** (seed notes tích cực từ Prototype) để trải nghiệm không bao giờ trống. Hoa mầm **không tốn lượt hái**, không thả tim, trả lời hay báo cáo được; thẻ hiện lời đáp mẫu và hoa mầm ẩn đi sau khi đọc (hiện lại khi mở lại trang).
     - **Giỏ hoa đã hái:** danh sách các bông mình đã hái (mới nhất trước, phân trang), mỗi bông vẫn thả tim, trả lời và báo cáo được như trên thẻ. Bên dưới là mục *Hoa mầm đã đọc*, chỉ để đọc lại: danh sách này lưu trong trình duyệt theo từng tài khoản và bị xóa khi đăng xuất, vì server không ghi ai đã đọc hoa mầm.
     - Chỉ **người đã hái** thả tim, trả lời và báo cáo được bông đó. Trên thẻ lời nhắn ẩn danh, người chơi có 3 thao tác:
       - **Thả tim (`♡`)**: Toggle thích/bỏ thích (tối đa 1 tim/nhân viên/bông hoa), cập nhật bộ đếm lượt tim.
       - **Gửi lời đáp**: Mở ô viết lời đáp ($\le 280$ ký tự, cũng đi qua Bộ lọc từ cấm 5 nhóm + Regex liên hệ) -> gửi ẩn danh vào **Hộp thư lời đáp** của tác giả bông hoa đó. Một bông hoa có thể nhận nhiều lời đáp từ nhiều đồng nghiệp khác nhau, nhưng **mỗi nhân viên chỉ được gửi tối đa 01 lời đáp trên cùng 01 bông hoa** (D21).
       - **Báo cáo (`Report`)**: Mở hộp thoại xác nhận lý do nhanh (Nội dung tiêu cực / Quấy rối / Spam / Không phù hợp).
  4. **Cơ chế Kiểm duyệt Tự động 100% bằng Báo cáo (`Auto-Hide Moderation` — Đã chốt với Stakeholder):**
     - Mỗi nhân viên chỉ được báo cáo **tối đa 01 lần** cho mỗi bông hoa hoặc mỗi lời đáp.
     - Lý do chọn một trong 4: *Nội dung tiêu cực, Quấy rối, Spam, Không phù hợp*. Không báo cáo được nội dung của chính mình. Lời đáp chỉ tác giả bông hoa thấy, nên chỉ người đó báo cáo được và lời đáp bị ẩn khỏi hộp thư của họ.
     - **Lời đáp bị báo cáo (D48):** vì chỉ một người thấy lời đáp, **một báo cáo là lời đáp chuyển `AUTO_HIDDEN`**; người gửi thấy nhãn bị ẩn trong hộp thư Đã gửi.
     - **Khóa báo cáo bất thường (D15, D24):** Hệ thống tự động tạm khóa quyền Báo cáo của tài khoản trong **7 ngày** (cấu hình được) và hiển thị *"Tính năng báo cáo tạm thời không khả dụng"* nếu vi phạm một trong hai ngưỡng mặc định: **(a) gửi $\ge 3$ lượt báo cáo nhắm vào các bông hoa/lời đáp của cùng một tác giả trong vòng 24 giờ**, HOẶC **(b) gửi tổng cộng $\ge 5$ lượt báo cáo bất kỳ trong vòng 1 giờ**. Các báo cáo hợp lệ trước khi vượt ngưỡng vẫn được tính; không gửi cờ/thông báo cho bất kỳ vai trò nào.
     - **Bông hoa bị báo cáo (D51):** vì bông đã hái chỉ người hái đọc được, **một báo cáo của người hái là bông chuyển `AUTO_HIDDEN`** (ẩn vĩnh viễn, rời Giỏ hoa của người hái), tăng `report_count`, không cần hàng đợi duyệt thủ công của Quản trị và vẫn bảo toàn hoàn toàn tính ẩn danh của tác giả.
     - **Tác giả thấy bài bị ẩn (D12):** Trong *Lịch sử hoa đã trồng* / *Hộp thư lời đáp*, bài đã `AUTO_HIDDEN` hiển thị nhãn *"Bài này đã bị ẩn khỏi khu vườn chung"* (không nêu ai báo cáo, không nêu số người). **Không có cơ chế khiếu nại** ở giai đoạn 1 (rủi ro đã chấp nhận: báo cáo phối hợp của 3 tài khoản vẫn có thể ẩn bài của người khác).
     - **Không tra ngược tác giả (D9):** Không vai trò nào có API hoặc giao diện tra `author_id` / `reporter_id`; truy xuất chỉ qua quy trình ngoài hệ thống theo yêu cầu của cơ quan chức năng, được khai báo trung thực ở màn hình Đồng thuận bảo mật.
     - **Người nghỉ việc:** khi tài khoản bị khóa, hoa của họ rời rạn và giỏ hoa của người đã hái; khi dữ liệu bị xóa (12 tháng hoặc xóa sớm), hoa, lời đáp, tim, báo cáo và chứng chỉ thư giãn của họ bị xóa hẳn.

---

### `FR-GAME-05`: Trò chơi 5 — "Bản đồ năng lượng (Energy Map)"
- **Mục đích:** Giúp nhân viên nhận diện và trực quan hóa những nguồn năng lượng tích cực, những điều bản thân yêu thích và trân trọng trong cuộc sống/công việc.
- **Bố cục màn hình (Khung ngang 16:9 trên Desktop, xếp dọc tự động trên Mobile):**
  - **Bên trái — Khu vực Bản đồ:**
    - Vòng tròn lớn tiêu đề *"Bản Đồ Năng Lượng"* với **nhân vật chibi đại diện** ở chính giữa kèm tên hiển thị bên dưới.
    - Xung quanh là các **bong bóng từ khóa pastel** (tối đa **12 bong bóng**) có kích thước lớn/nhỏ hài hòa, tự động bố trí gọn vào 2 vòng tròn đồng tâm quanh nhân vật.
    - Bấm trực tiếp vào bất kỳ bong bóng nào để mở chế độ **Chỉnh sửa** hoặc **Xóa bong bóng**.
  - **Bên phải — Bảng điều khiển:**
    1. **Nhân vật trung tâm:** Chọn 1 trong bộ avatar chibi đại diện (tối thiểu 5 mẫu nhân vật) và nhập `Tên hiển thị` (tùy chọn, tối đa 30 ký tự).
    2. **Thêm bong bóng:** Nhập `Điều bạn yêu thích / trân trọng` (tối đa **24 ký tự**), chọn 1 trong **6 màu bong bóng pastel** (*Hồng, Vàng nắng, Xanh matcha, Xanh việt quất, Tím oải hương, Cam san hô*) và bấm **"+ Thổi bong bóng"** (vô hiệu hóa khi đã đủ 12 bong bóng).
    3. **Gợi ý ngẫu nhiên:** Mở popup hiển thị 1 câu hỏi gợi mở ngẫu nhiên (ví dụ: *"Một món ăn hoặc đồ uống khiến bạn thấy vui ngay lập tức?"*, *"Điều gì giúp bạn có thêm năng lượng sau giờ làm?"*, *"Bạn trân trọng điều gì ở những người quanh mình?"*, *"Khoảnh khắc nhỏ nào khiến bạn thấy vui?"*) kèm **3–6 thẻ bong bóng từ khóa mẫu** để bấm chọn nhanh, ô tự nhập câu trả lời, nút **"Đổi câu hỏi khác"** và **"+ Thêm vào bản đồ"**.
    4. **Hoàn thành & Lưu trữ:** Nút **"Lưu bản đồ"** (render ảnh PNG `960 × 1010 px`, tên file `ban-do-nang-luong.png`) và nút **"Làm lại"** (xóa bản đồ hiện tại để tạo mới).

---

### `FR-GAME-06`: Trò chơi 6 — "Khu vườn nhỏ (Mini Garden)"
- **Mục đích:** Hoạt động vi tương tác (micro-break) đơn giản, mang lại cảm giác chăm sóc và nuôi dưỡng nhẹ nhàng.
- **Bố cục:** hũ thủy tinh trên kệ gỗ dưới nước (giao diện Seahorses, D50) ở bên trái, bảng chăm sóc ở bên phải; trên điện thoại xếp dọc, hũ ở trên. Bong bóng nhỏ luôn nổi lên từ cát, bông hoa đung đưa; mọi chuyển động tắt khi người dùng bật giảm chuyển động.
- **Cơ chế:**
  1. **Chọn hạt giống:** 10 gói hạt, cùng 10 loài hoa biển của *Khu vườn bí mật* (`FR-GAME-04`), mỗi gói có tên và một câu mô tả. Chọn một gói thì hạt rơi xuống cát và nhú hai lá.
  2. **Chăm mầm qua 4 giai đoạn:** *Mầm {loài} đang chờ bạn* → *{loài} đã nhú mầm* → *{loài} đang lớn lên* → *{loài} đã nở rực rỡ*. Mỗi lần lớn cần đủ **3 bước theo thứ tự**, hiện thành danh sách bước có đánh dấu bước đang làm:
     - **Thổi bong bóng:** giữ nút *"Giữ để thổi bong bóng"*, bong bóng phồng dần ở đáy hũ (khoảng 0,9 giây là đầy). Thả tay khi đã đầy thì bong bóng bay lên, cần đủ **3 bong bóng**; thả quá sớm thì bong bóng vỡ và hiện *"Giữ lâu hơn một chút nhé"*. Bàn phím và trình đọc màn hình: nhấn Enter/Space là thổi một bong bóng đầy.
     - **Rắc dinh dưỡng:** một lần bấm, vụn dinh dưỡng rơi xuống hũ.
     - **Bật đèn ấm:** một lần bấm, đèn trên hũ sáng ấm, bông lớn thêm một cỡ (nảy nhẹ) rồi đèn tắt.
  3. **Bạn dọn vào hũ:** mầm nhú thì có **ốc sên**, mầm lớn thì có **cua đỏ** bò trên cát, hoa nở thì có **cá ngựa** và **cá vàng** bơi quanh. Mục *Bạn trong hũ* cho biết bạn nào đã tới, bạn nào còn chờ; dòng trạng thái báo khi có bạn mới.
  4. **Khi hoa nở:** nút **"Trồng sang Khu vườn bí mật"** mở *Khu vườn bí mật* với khay trồng hoa mở sẵn, loài vừa nở đứng đầu khay (nhãn *"Từ Khu vườn nhỏ"*), rồi hũ trở về trống. Nút **"Gieo một mầm mới"** làm trống hũ để chọn hạt khác.
- **Lưu tiến độ:** hũ (loài, giai đoạn, bước, số bong bóng) lưu trong trình duyệt **theo từng tài khoản**, mở lại trang vẫn còn; dữ liệu hỏng thì bắt đầu hũ trống. Không gửi về server. **Đăng xuất (bấm *Đăng xuất* hoặc tự đăng xuất vì không thao tác) xóa toàn bộ** dữ liệu riêng của mọi tài khoản trên trình duyệt (`FR-AUTH-03`).
