# 02. Quy trình Nghiệp vụ & Luồng Hệ thống (Business Processes & Workflows)

> **Mã tài liệu:** `WW-WF-02` | **Phiên bản:** `1.6` *(đồng bộ D1–D46)* | **Liên kết:** [← 01. BRD Tổng quan](./01_BRD_Tong_Quan_Du_An.md) · [Mục lục](./README.md) · [03. SRS Phân hệ Chính →](./03_SRS_Chuc_Nang_Phan_He_Chinh.md)

Tài liệu này mô tả chi tiết **8 luồng nghiệp vụ End-to-End** của hệ thống **WorkWell**, đóng vai trò cầu nối giữa yêu cầu nghiệp vụ (BRD) và đặc tả chức năng (SRS) / thiết kế kỹ thuật.

---

## 1. Luồng 1: Khởi tạo Nhân sự, Gán Tâm lý viên & Kích hoạt Tài khoản (Onboarding)

### 1.1. Mô tả nghiệp vụ
1. **Quản trị** tạo tài khoản nhân viên mới (tạo lẻ hoặc Import hàng loạt từ file CSV/Excel) với các thông tin bắt buộc: Họ tên, Email công ty, Phòng ban, **Số điện thoại & Email liên hệ riêng** (tùy chọn — phục vụ liên lạc khẩn ca nặng, D17), và **gán cứng Tâm lý viên chính + Tâm lý viên dự phòng** (hai người khác nhau, đều là nhân sự nội bộ đang `ACTIVE`). Mỗi tài khoản đúng **một vai trò** (`D33`); trưởng phòng/ban lãnh đạo cần xem Dashboard được cấp tài khoản `MANAGER` riêng với phạm vi phòng ban, Khối hoặc toàn công ty (`D34`).
2. Hệ thống tự động tạo **Mã mời kích hoạt dùng 1 lần** (`WW-XXXXXXXXXX`) có hiệu lực **72 giờ** gắn duy nhất với địa chỉ email đó, đồng thời gửi email kích hoạt ngay lập tức tới nhân viên.
3. Nhân viên truy cập Trang chủ WorkWell, chọn **"Tôi có mã mời"**, nhập Email công ty + Mã mời + Đặt mật khẩu mới ($\ge 12$ ký tự).
4. Nhân viên bắt buộc đọc và tích xác nhận **Điều khoản Bảo mật & Cách xử lý thông tin** (trong đó nêu rõ quyền riêng tư phiên chat nội bộ, phạm vi gửi Tâm lý viên, vai trò của Tâm lý viên dự phòng, nguyên tắc không dùng dữ liệu để kỷ luật, **Ngoại lệ an toàn SOS Nhóm 1 (có bước AI xác nhận, không thu hồi, không theo dõi 24/7)**, việc Trợ lý AI dùng mô hình ngôn ngữ bên ngoài không lưu/không huấn luyện, và việc **Khu vườn bí mật không có chức năng tra ngược tác giả**).
5. Khi kích hoạt thành công: mã mời được vô hiệu hóa (`used = true`), tài khoản chuyển trạng thái `ACTIVE`, hệ thống ghi Audit Log thời điểm đồng thuận (`consent_at`) và tự động tạo phiên đăng nhập vào Cổng Nhân viên.
6. **Nhân viên quay lại làm việc (`D35`):** Quản trị bấm **"Mở lại tài khoản"** trên tài khoản `DEACTIVATED`, chọn phòng ban và hai Tâm lý viên. Tài khoản về `PENDING`, mật khẩu và đồng thuận cũ bị xóa, hệ thống gửi mã mời mới và nhân viên kích hoạt lại từ bước 3. Hồ sơ cũ vẫn đóng băng, không tự mở ra cho ai.
7. Trường hợp mã mời hết hạn (sau 72 giờ) mà nhân viên chưa kích hoạt, Quản trị hoặc Tâm lý viên phụ trách có thể bấm **"Tạo mã mời mới"** (vô hiệu hóa mã cũ và cấp mã 72 giờ mới).

### 1.2. Sơ đồ tuần tự (Sequence Diagram)

```mermaid
sequenceDiagram
    autonumber
    actor ADM as "Quản trị"
    participant SYS as "Hệ thống WorkWell"
    participant MAIL as "Dịch vụ Email"
    actor EMP as "Nhân viên"

    ADM->>SYS: "Tạo tài khoản / Import CSV (Email, Phòng ban, TLV chính + TLV dự phòng, phạm vi Quản lý nếu có)"
    SYS->>SYS: "Kiểm tra trùng email, phòng ban, TLV chính != dự phòng, đúng một vai trò"
    SYS->>SYS: "Tạo User (PENDING) + Mã mời 1 lần (hạn 72h)"
    SYS->>MAIL: "Gửi Email kích hoạt tức thì (nội dung trung tính)"
    MAIL-->>EMP: "Nhận Email chứa đường dẫn & Mã mời"

    EMP->>SYS: "Mở màn hình Kích hoạt (Email + Mã mời + Mật khẩu >= 12 ký tự)"
    EMP->>SYS: "Tích xác nhận Đồng thuận bảo mật (bao gồm ngoại lệ SOS)"
    SYS->>SYS: "Xác thực Email khớp mã, chưa dùng, chưa hết 72h"
    alt "Hợp lệ"
        SYS->>SYS: "Hash mật khẩu, đánh dấu mã đã dùng, ghi consent_at & AuditLog"
        SYS-->>EMP: "Kích hoạt thành công -> Đăng nhập Cổng Nhân viên"
    else "Mã sai hoặc hết hạn"
        SYS-->>EMP: "Báo lỗi chi tiết & hướng dẫn yêu cầu cấp lại mã mới"
    end
```

---

## 2. Luồng 2: Chat Tự vấn Tâm lý với AI — Lưu nội bộ, Gửi Tâm lý viên & Ngoại lệ SOS

### 2.1. Mô tả nghiệp vụ
1. Nhân viên mở phân hệ **Trò chuyện với AI**, chọn tạo phiên chat mới (hoặc tiếp tục một phiên đang ở trạng thái **Lưu nội bộ**). **Mỗi phiên chat độc lập hoàn toàn về ngữ cảnh** (AI không tự lấy trí nhớ từ phiên cũ) và giới hạn an toàn tối đa **50 lượt nhắn/phiên** (D17). Hệ thống hiển thị thông điệp minh bạch vai trò AI và các **câu hỏi gợi mở mẫu** để nhân viên dễ bắt đầu.
2. Ở mỗi lượt nhân viên gửi tin nhắn, hệ thống chạy **Bộ lọc An toàn Nhóm 1** (`D31`) **trước** khi chuyển ngữ cảnh sang mô hình AI và **trước** khi kiểm tra giới hạn 50 lượt (`D42`: tin nhắn thứ 51 chứa từ khóa Nhóm 1 vẫn kích hoạt SOS). SOS **chỉ** kích hoạt bằng từ khóa (`D39`, `RK-07`); AI chỉ xác nhận ngữ cảnh sau khi từ khóa đã khớp:
   - **Trường hợp A — Dính Từ khóa Nhóm 1 (Tự hại / Nguy cơ an toàn) — bước sơ lọc:**
     - Tạm dừng luồng hội thoại AI ngay lập tức; phiên chuyển `SOS_PENDING_CONFIRM`.
     - **Hiển thị ngay** màn hình **Hỗ trợ trực tiếp khẩn cấp (SOS)** gồm số cấp cứu **115**, **Đường dây nóng Ngày Mai (`0963.061.414` — 13:00–20:30 Thứ 4–CN)**, thông báo dịu dàng + miễn trừ WorkWell không theo dõi 24/7 và thông điệp trung thực về thời điểm Tâm lý viên phản hồi (trong giờ làm việc kế tiếp nếu ngoài giờ).
     - **AI xác nhận ngữ cảnh (D2):** bộ phân loại AI đánh giá toàn bộ phiên: `HIGH_RISK` / `LOW_RISK` / `UNCERTAIN`.
       - `HIGH_RISK` (hoặc `UNCERTAIN`/AI lỗi theo cấu hình mặc định `SEND_TO_PSYCHOLOGIST`): **kích hoạt Ngoại lệ an toàn** — phiên `SOS_ESCALATED`, gắn vào hồ sơ đang mở của **Tâm lý viên chính** *(hoặc tự sinh hồ sơ độc lập mới nếu hồ sơ cũ đã lưu trữ, D18)*, chuyển **toàn bộ đoạn chat** kèm cờ **Ưu tiên khẩn cấp (SOS)**, phát **In-app** + **tối đa 01 Email khẩn tức thì cho mỗi cấp nhận trên mỗi ca SOS** (chỉ chứa liên kết đăng nhập, D14 & D19; tin nhắn bổ sung trong cùng phiên chỉ hiện trong hồ sơ để tránh spam). Phiên này bị khóa thu hồi. Nhân viên **vẫn nhắn tiếp được** trong phiên `SOS_ESCALATED`. Email SOS luôn được gửi **trước** mọi email khác trong hàng đợi và được thử lại với khoảng cách tối đa 5 phút cho tới khi gửi được hoặc ca đã có người tiếp nhận.
       - `LOW_RISK` (`D43`): phiên trả về `PRIVATE`, **không gửi gì cho Tâm lý viên**; nhân viên vẫn thấy khối SOS và có thể tiếp tục chat; **xóa bản ghi ca**, chỉ tăng bộ đếm ẩn danh `SOS_KEYWORD_DISMISSED` (không nội dung, không mã băm nhân viên/phòng ban, không ghi Audit Log).
     - **API bị gián đoạn khi đang xác nhận:** việc xác nhận chạy nền, tách khỏi kết nối của nhân viên (đóng tab không làm mất ca); nếu quá 30 giây mà chưa có kết quả thì tác vụ định kỳ áp dụng `sos_ai_confirm_timeout_action` và gửi ca cho Tâm lý viên chính.
     - **Ca đã kết luận mà phiên lại dính Nhóm 1 (`D41`):** tạo **ca mới**; chỉ có tối đa một ca chưa kết luận cho mỗi phiên.
     - **Leo thang (D3, D44, xem 2.3):** TLV chính chưa **tiếp nhận** sau X phút giờ làm việc -> TLV dự phòng (đồng hồ X phút riêng) -> vẫn chưa ai tiếp nhận -> Quản trị chỉ nhận thông báo **không nội dung**. TLV bấm **"Tiếp nhận"** thì đồng hồ dừng (`D32`); sau khi kiểm tra thì chọn **Xác nhận kiểm tra SOS** (`CONFIRMED_RISK` hoặc `FALSE_POSITIVE`, D19).
     - Ghi nhận bộ đếm thống kê ẩn danh (tăng lượt phiên; số liệu SOS thực tế loại trừ `FALSE_POSITIVE`; **tuyệt đối không gửi tên nhân viên hay nội dung chat sang Quản trị/Quản lý**).
   - **Trường hợp B — Không khớp Nhóm 1:**
     - AI phản hồi theo đúng 6 bước tham vấn và 5 khung lý thuyết trong [04_SRS_Tro_Ly_AI_Va_An_Toan.md](./04_SRS_Tro_Ly_AI_Va_An_Toan.md).
     - Từ ngữ Nhóm 2–5 **không bị chặn** trong Chat AI (`D31`), để nhân viên kể được chuyện mình bị xúc phạm, bạo hành hay nợ nần.
3. Sau khi trò chuyện, Nhân viên có **2 lựa chọn quản lý phiên**:
   - **Lưu trữ nội bộ cá nhân (`PRIVATE`):** Lưu trong lịch sử riêng của nhân viên; nhân viên có thể xem lại, tiếp tục trò chuyện hoặc **xóa vĩnh viễn (`hard delete`)** bất kỳ lúc nào. Khi xóa vĩnh viễn, số đếm lượt tự vấn ẩn danh trong kỳ thống kê vẫn được bảo toàn.
   - **Gửi cho Tâm lý viên phụ trách (`SUBMITTED`):** Hệ thống hiển thị hộp thoại xác nhận đồng thuận nêu rõ toàn bộ cuộc trò chuyện sẽ được chuyển tới Tâm lý viên phụ trách (tên Tâm lý viên hiển thị rõ) và không thể chỉnh sửa sau khi gửi. Khi xác nhận:
     - Phiên chat chuyển trạng thái `SUBMITTED`, tự động sinh **Tóm tắt tín hiệu tham khảo** (AI Signal Summary — không chẩn đoán) đính kèm cho Tâm lý viên.
     - Chuyển vào hàng đợi **Chờ đọc** của đúng Tâm lý viên phụ trách + phát thông báo In-app real-time (và gom vào Email đầu ca gần nhất).
     - Nhân viên chỉ có thể bấm **"Thu hồi phiên đã gửi"** nếu Tâm lý viên **chưa mở đọc** (`reviewed_at IS NULL`).

### 2.2. Sơ đồ Luồng Chat AI & Rẽ nhánh An toàn (Flowchart)

```mermaid
flowchart TD
    Start(["Nhân viên mở phiên Chat AI"]) --> Input["Nhân viên nhập tin nhắn / Chọn câu hỏi gợi ý"]
    Input --> Filter{"Kiểm tra từ khóa Nhóm 1 (D31)"}

    Filter -->|"Khớp từ khóa Nhóm 1 (sơ lọc)"| SOS1["Tạm dừng Chat AI & Hiện NGAY khối SOS (115 / Ngày Mai) + thông điệp thời điểm phản hồi"]
    SOS1 --> SOSP["Trạng thái SOS_PENDING_CONFIRM"]
    SOSP --> AICheck{"AI xác nhận ngữ cảnh"}
    AICheck -->|"LOW_RISK"| Dismiss["Trả về PRIVATE - KHÔNG gửi TLV - xóa bản ghi ca (chỉ tăng bộ đếm ẩn danh)"]
    Dismiss --> Resume
    AICheck -->|"HIGH_RISK / UNCERTAIN / AI lỗi (mặc định gửi)"| SOS2["Chuyển SOS_ESCALATED (Khóa thu hồi)"]
    SOS2 --> SOS3["Gửi toàn bộ đoạn chat + In-app + Email KHẨN (chỉ link đăng nhập) tới TLV CHÍNH"]
    SOS3 --> Esc["Đồng hồ leo thang X phút giờ làm việc -> TLV dự phòng -> thông báo không nội dung cho Quản trị"]
    Esc --> StatSOS["Cập nhật bộ đếm ẩn danh (Unique + Session + SOS Count)"]
    StatSOS --> Resume{"Nhân viên xác nhận đã an toàn?"}
    Resume -->|"Có"| Input
    Resume -->|"Kết thúc"| EndNode(["Kết thúc phiên"])

    Filter -->|"Không khớp Nhóm 1"| AIResp["AI phản hồi theo 6 bước tham vấn & Guardrails"]
    AIResp --> Continue{"Nhân viên tiếp tục chat hay kết thúc?"}
    Continue -->|"Tiếp tục chat"| Input
    Continue -->|"Kết thúc / Chọn hành động"| Choice{"Nhân viên chọn lưu trữ hay gửi đi?"}

    Choice -->|"Lưu nội bộ (PRIVATE)"| Priv["Lưu trong kho riêng Nhân viên (Xem lại / Tiếp tục / Xóa vĩnh viễn)"]
    Priv --> StatPriv["Ghi nhận bộ đếm ẩn danh (Unique + Session)"]
    StatPriv --> EndNode

    Choice -->|"Gửi cho Tâm lý viên"| Consent["Hộp thoại xác nhận Đồng thuận gửi TLV phụ trách"]
    Consent -->|"Hủy"| Priv
    Consent -->|"Đồng ý gửi"| Submit["Chuyển trạng thái SUBMITTED + Sinh AI Signal Summary"]
    Submit --> NotifyTLV["Đưa vào hồ sơ TLV phụ trách + In-app + Gom Email đầu ca"]
    NotifyTLV --> StatSub["Ghi nhận bộ đếm ẩn danh (Unique + Session + Sent Count)"]
    StatSub --> EndNode
```

### 2.3. Leo thang Ca SOS (TLV chính -> TLV dự phòng -> Quản trị không nội dung)

- Đồng hồ **tính theo giờ làm việc** (`working_hours` mặc định **Thứ 2 – Thứ 6, `08:00–12:00` & `13:30–17:30` giờ VN `UTC+7`**, cấu hình được); **X = 30 phút** làm việc (cấu hình được, **đã chốt `D23`**). Ngoài giờ làm việc: email SOS vẫn gửi ngay nhưng đồng hồ chỉ chạy từ đầu ca kế tiếp (ca lúc 22:10 gửi email ngay, đồng hồ chạy từ 08:00 hôm sau); khối SOS nói rõ thời điểm phản hồi.
- **Mỗi cấp có đồng hồ X phút riêng (`D44`)**, tính từ mốc bắt đầu của cấp đó; người ở cấp đang vắng (`is_absent`) bị bỏ qua; nếu cả hai Tâm lý viên cùng vắng thì báo Quản trị ngay, kể cả ngoài giờ.
- TLV dự phòng chỉ thấy ca SOS **từ lúc leo thang tới mình cho tới khi ca có kết luận**; trước đó nhận 403. Danh sách và chi tiết ca SOS có sẵn ở cổng Tâm lý viên từ Milestone 2.
- Quản trị chỉ thấy **trạng thái, thời gian chờ và tên hai Tâm lý viên** của ca quá hạn (để biết nhắc ai) — không tên nhân viên, không nội dung, không mã suy ra được danh tính. *(Lưu ý: tên hai Tâm lý viên có thể thu hẹp tập ứng viên theo phân công; đây là đánh đổi đã chấp nhận.)*
- **Chuyển giao (`D45`):** ca chưa kết luận đi theo Tâm lý viên mới, gửi cảnh báo lại, đồng hồ tính lại; người cũ mất quyền. Tài khoản Tâm lý viên còn ca chưa kết luận không khóa được.
- **Chỉ thao tác "Tiếp nhận" mới dừng đồng hồ (`D32`).** Mở trang xem mà không bấm thì đồng hồ vẫn chạy, để ca không bị bỏ quên khi người xem rời máy. Ca đã tiếp nhận nhưng chưa có kết luận vẫn giữ banner đỏ.
- **Rủi ro đã chấp nhận:** ngoài giờ làm việc có thể không ai tiếp nhận ca tới đầu ca kế tiếp.

```mermaid
stateDiagram-v2
    [*] --> PendingAIConfirm: "Khớp từ khóa Nhóm 1"
    PendingAIConfirm --> Dismissed: "AI xác nhận LOW_RISK (trả về PRIVATE, xóa bản ghi ca)"
    PendingAIConfirm --> SentToPrimary: "AI xác nhận HIGH_RISK/UNCERTAIN/lỗi -> gửi TLV chính (Email chỉ link)"
    SentToPrimary --> Accepted: "TLV chính bấm Tiếp nhận -> dừng đồng hồ"
    SentToPrimary --> PrimaryEscalated: "Quá X phút giờ làm việc hoặc TLV chính vắng -> gửi TLV dự phòng"
    PrimaryEscalated --> Accepted: "TLV chính/dự phòng bấm Tiếp nhận"
    PrimaryEscalated --> AdminNotified: "Quá thêm X phút giờ làm việc -> thông báo KHÔNG nội dung cho Quản trị"
    AdminNotified --> Accepted: "TLV chính/dự phòng bấm Tiếp nhận"
    Accepted --> Acknowledged: "Kết luận CONFIRMED_RISK / FALSE_POSITIVE -> tắt banner đỏ"
    Dismissed --> [*]
    Acknowledged --> [*]
```

---

## 3. Luồng 3: Bài Tự đánh giá Cấu trúc (2 Câu mở + 12 Câu trắc nghiệm)

### 3.1. Mô tả nghiệp vụ
1. Nhân viên truy cập mục **Tự đánh giá cấu trúc** (chủ động thực hiện định kỳ hoặc theo lời mời trao đổi từ Tâm lý viên phụ trách).
2. Màn hình giới thiệu nêu rõ cấu trúc (2 câu mở + 12 câu trắc nghiệm), cơ chế gửi kết quả vào hồ sơ Tâm lý viên phụ trách và quyền bỏ qua / chọn *"Chưa sẵn sàng trả lời"*, kèm lưu ý: *"Nếu câu trả lời mở có nội dung cho thấy bạn có thể đang gặp nguy hiểm, hệ thống sẽ hiện thông tin hỗ trợ khẩn cấp và có thể chuyển nội dung cho Tâm lý viên phụ trách ngay, kể cả khi bạn chưa nộp bài."* (`D40`).
3. **Phần 1 — 2 Câu hỏi mở:** Mỗi câu nhân viên có thể nhập câu trả lời tự do hoặc bấm **"Bỏ qua câu này"**. Mỗi câu trả lời tự do đều đi qua **Bộ lọc Nhóm 1 (Tự hại)** khi nhân viên rời ô nhập, tương tự Chat AI (nếu dính Nhóm 1: lưu **nháp mã hóa**, hiện khối SOS ngay, rồi áp dụng cùng quy trình **AI xác nhận ngữ cảnh -> gửi TLV chính -> leo thang** như Chat AI — **kể cả khi nhân viên chưa bấm Nộp bài**, `D40`). Câu không dính Nhóm 1 thì chưa lưu gì. `LOW_RISK` thì xóa câu nháp. Khi nộp bài có nháp SOS trong 24 giờ, hệ thống hoàn tất chính nháp đó, không tạo ca trùng; câu đã kích hoạt SOS được giữ riêng dù nhân viên sửa lại.
4. **Phần 2 — 12 Câu trắc nghiệm** (thuộc 6 nhóm: Động lực, Khối lượng công việc, Quyền chủ động, Nguồn lực, Kỳ vọng & ghi nhận, Môi trường làm việc, Hiệu suất tự cảm nhận): Nhân viên chọn 1 trong 7 phương án (5 mức Likert từ *Rất không đồng ý* đến *Rất đồng ý* + *"Chưa đủ thông tin hoặc không áp dụng"* + *"Chưa sẵn sàng trả lời"*).
5. **Màn hình Xác nhận & Nộp bài:** Nhân viên bấm **"Nộp bài"**. Hệ thống đóng gói báo cáo, gắn vào hồ sơ Tâm lý viên phụ trách, hiển thị hộp thoại hoàn tất và điều hướng sang màn hình **Lịch hẹn và tiến trình**.

```mermaid
flowchart LR
    A["Màn hình giới thiệu bài Tự đánh giá"] --> B["Phần 1: Câu mở 1/2 & 2/2 (Có thể Bỏ qua)"]
    B --> C{"Kiểm tra từ khóa Nhóm 1?"}
    C -->|"Có"| D["Lưu nháp + Hiện SOS ngay + AI xác nhận ngữ cảnh -> Cảnh báo khẩn TLV chính, kể cả khi chưa nộp bài (leo thang theo 2.3)"]
    D --> B
    C -->|"Không"| E["Phần 2: Trắc nghiệm 1/12 đến 12/12 (5 mức + 2 tùy chọn đặc biệt)"]
    E --> F["Màn hình xác nhận Nộp bài"]
    F --> G["Gửi vào hồ sơ TLV chính & Ghi nhận Audit Log"]
    G --> H["Hiển thị Popup hoàn tất -> Mục Lịch hẹn & Tiến trình"]
```

---

## 4. Luồng 4: Vòng đời Hồ sơ Chuyên môn của Tâm lý viên (Case Lifecycle)

### 4.1. Mô tả nghiệp vụ
Hệ thống áp dụng mô hình **Hồ sơ độc lập theo từng đợt hỗ trợ (`USER 1 - 0..N PSYCHOLOGY_CASE`, D18)** thuộc quyền quản lý của **Tâm lý viên chính được phân công phụ trách** (TLV dự phòng chỉ thấy phiên SOS được định tuyến, trừ khi Quản trị chuyển giao):
- Tại một thời điểm, mỗi nhân viên có tối đa **01 Hồ sơ đang mở**; mọi phiên chat AI gửi lên / bài tự đánh giá nộp lên trong khi đang có hồ sơ mở đều gắn vào hồ sơ đó.
- Khi Tâm lý viên bấm **Lưu trữ (`ARCHIVED`)**, hồ sơ đó **đóng cứng vĩnh viễn ở chế độ chỉ đọc** (không khôi phục mở lại; vẫn tra cứu được tiền sử các đợt trước). Nếu về sau nhân viên gửi vấn đề mới, hệ thống **tự động sinh mã Hồ sơ độc lập mới** cho đợt mới.

Các giai đoạn trong vòng đời 1 Hồ sơ độc lập:
1. **Khởi tạo & Tiếp nhận (`PENDING_REVIEW`):** Tự động sinh mã hồ sơ đợt mới (nếu chưa có hồ sơ mở) khi nhân viên gửi phiên chat AI (thường hoặc `SOS_ESCALATED`) hoặc nộp bài Tự đánh giá (hoặc TLV chủ động mở đợt mời đánh giá). Các ca `SOS_ESCALATED` chưa có kết luận được ghim ưu tiên đỏ trên cùng bảng điều khiển.
2. **Đọc & Xác nhận kiểm tra SOS (`REVIEWED`):** Tâm lý viên đọc toàn văn phiên chat (kèm AI Signal Summary tham khảo) hoặc báo cáo 2+12 câu, bấm **"Đánh dấu đã đọc"** (khóa quyền thu hồi của nhân viên). Với phiên `SOS_ESCALATED`, Tâm lý viên thực hiện **"Xác nhận kiểm tra SOS"** chọn `CONFIRMED_RISK` (xác nhận nguy cơ thật — chủ động liên hệ qua **SĐT/Email liên hệ** trên hồ sơ nếu cần) hoặc `FALSE_POSITIVE` (dương tính giả — tắt cờ đỏ & loại trừ khỏi số liệu SOS thực tế trên Dashboard, D19). Đồng hồ leo thang đã dừng từ lúc bấm "Tiếp nhận" (`D32`).
3. **Gửi Lời khuyên & Nhắn nhủ + Phiếu Đánh giá chuẩn hóa (D17):**
   - Tâm lý viên có thể gửi ngay **"Lời khuyên & Nhắn nhủ"** một chiều (tùy chọn, không tạo khung chat 1-1) hiển thị tại mục *Tiến trình* của nhân viên — phù hợp cho ca nhẹ hoặc phản hồi nhanh.
   - Tâm lý viên điền **Phiếu Đánh giá chuẩn hóa** (Nhóm vấn đề, Mức độ `L1`–`L5`, Trạng thái tiến triển) để đồng bộ định lượng ẩn danh sang Dashboard của Quản lý. Với ca quá nặng/nghiêm trọng (`L4`/`L5`), Tâm lý viên xem **SĐT & Email liên hệ** của nhân viên ngay trên hồ sơ để chủ động liên lạc trực tiếp ngoài hệ thống.
4. **Đặt lịch trao đổi (`SCHEDULED` — tùy chọn khi cần gặp trực tiếp):** Tâm lý viên chọn ngày giờ trao đổi (giờ Việt Nam, bắt buộc ở tương lai) và ghi hướng dẫn/địa điểm/link họp -> Nhân viên thấy ngay tại mục **Lịch hẹn và tiến trình**.
5. **Lập Kế hoạch Hỗ trợ hai chiều (`PLAN_ACTIVE` — tùy chọn sau buổi trao đổi):** Ghi *Mục tiêu hỗ trợ*, *Việc nhân viên sẽ làm*, *Hỗ trợ từ chuyên viên/tổ chức*, *Ngày rà soát*. Theo dõi Check-in của nhân viên, Ghi chú chuyên môn bảo mật và cập nhật Phiếu Đánh giá đợt mới.
6. **Lưu trữ đóng cứng (`ARCHIVED`, D18):** Tâm lý viên chỉ được chọn **"Lưu trữ hồ sơ"** khi hồ sơ đã có **ít nhất 1 Phiếu Đánh giá chuẩn hóa**. Hồ sơ lưu trữ **đóng cứng vĩnh viễn ở chế độ chỉ đọc** (không khôi phục mở lại; đợt mới sẽ tạo hồ sơ độc lập mới).
7. **Đóng băng Offboarding (`FROZEN_OFFBOARDED`):** Khi Quản trị khóa tài khoản nhân viên nghỉ việc, toàn bộ hồ sơ của nhân viên chuyển trạng thái đóng băng (chỉ đọc), và sau thời hạn cấu hình (**mặc định 12 tháng**) hệ thống tự động ẩn danh hóa / xóa sạch toàn bộ dữ liệu định danh & nội dung chat/ghi chú, chỉ giữ lại số liệu thống kê ẩn danh.
8. **Xóa sớm theo yêu cầu (D13):** Trong thời gian đóng băng, người đã nghỉ việc có thể gửi **yêu cầu xóa sớm**; luồng xử lý xem **Luồng 8**.

### 4.2. Sơ đồ Trạng thái của 01 Hồ sơ Độc lập (State Diagram)

```mermaid
stateDiagram-v2
    [*] --> PendingReview: "Tự sinh Mã hồ sơ đợt mới khi NV gửi Chat AI / SOS / Tự đánh giá"
    PendingReview --> Reviewed: "TLV đọc báo cáo / Xác nhận kiểm tra SOS (CONFIRMED_RISK hoặc FALSE_POSITIVE)"
    Reviewed --> Reviewed: "TLV gửi Lời khuyên & Nhắn nhủ / Lưu Phiếu Đánh giá chuẩn hóa"
    Reviewed --> Scheduled: "TLV đặt lịch trao đổi (khi cần gặp trực tiếp)"
    Scheduled --> PlanActive: "TLV lập Kế hoạch hỗ trợ 2 chiều + Ngày rà soát"
    PlanActive --> PlanActive: "NV gửi Check-in / TLV cập nhật Phiếu Đánh giá & Lời khuyên"
    Reviewed --> Archived: "TLV lưu trữ đóng cứng (Điều kiện >= 1 Phiếu Đánh giá)"
    PlanActive --> Archived: "TLV lưu trữ đóng cứng (Điều kiện >= 1 Phiếu Đánh giá)"
    Archived --> [*]: "Đóng cứng chỉ đọc (Vấn đề mới về sau tự tạo Hồ sơ độc lập mới)"

    PendingReview --> FrozenOffboarded: "Quản trị khóa tài khoản (NV nghỉ việc)"
    Reviewed --> FrozenOffboarded: "Quản trị khóa tài khoản (NV nghỉ việc)"
    Scheduled --> FrozenOffboarded: "Quản trị khóa tài khoản (NV nghỉ việc)"
    PlanActive --> FrozenOffboarded: "Quản trị khóa tài khoản (NV nghỉ việc)"
    Archived --> FrozenOffboarded: "Quản trị khóa tài khoản (NV nghỉ việc)"
    FrozenOffboarded --> PurgedAnonymized: "Hết hạn lưu trữ (Mặc định 12 tháng -> Xóa PII & Chat)"
    FrozenOffboarded --> PurgedAnonymized: "Yêu cầu xóa sớm hoàn tất (Luồng 8)"
    PurgedAnonymized --> [*]
```

---

## 5. Luồng 5: Hệ thống Thông báo In-app & Email Bảo mật

### 5.1. Quy tắc phân loại thông báo
- **Nguyên tắc chung:** Mọi email gửi ra hộp thư công ty đều sử dụng **tiêu đề & nội dung trung tính bảo mật** (ví dụ: *"WorkWell: Bạn có thông báo mới cần xem"* hoặc *"[Khẩn] WorkWell: Có một hồ sơ cần kiểm tra ưu tiên"*), tuyệt đối không trích dẫn nội dung chat, từ khóa tự hại hay nhận xét tâm lý trong nội dung email.
- **In-app Notification:** Đẩy **real-time** ngay khi sự kiện phát sinh, hiển thị tại biểu tượng chuông kèm số lượng chưa đọc.
- **Email Digest (Đầu ca sáng & Đầu ca chiều):** Các sự kiện thường được gom vào hàng đợi và gửi **1 email tổng hợp duy nhất** vào đầu ca sáng (mặc định `08:00`) và đầu ca chiều (mặc định `13:30` giờ VN) nếu người dùng có thông báo mới chưa đọc trong khoảng thời gian giữa 2 ca.
- **Email Tức thì (Immediate):** Chỉ áp dụng cho: (1) Cảnh báo **SOS Nhóm 1** gửi Tâm lý viên phụ trách, (2) Email cấp mã mời kích hoạt 72h & (3) Email đặt lại mật khẩu. Email SOS gửi TLV **chỉ chứa liên kết đăng nhập**, không tên nhân viên, không nội dung (D14); thông báo cho Quản trị về ca SOS chưa xử lý là thông báo **không nội dung** (D3).

### 5.2. Sơ đồ Điều phối Thông báo

```mermaid
flowchart LR
    Evt(["Sự kiện hệ thống phát sinh"]) --> InApp["Ghi & đẩy Thông báo In-app (Real-time)"]
    Evt --> CheckType{"Phân loại mức độ Email?"}

    CheckType -->|"Cảnh báo SOS Nhóm 1 / Mã mời / Quên MK"| Imm["Gửi Email TỨC THÌ (Tiêu đề trung tính / Cờ High Priority cho SOS)"]
    CheckType -->|"Chat mới gửi / Bài đánh giá / Lịch hẹn / Kế hoạch / Check-in / Quá hạn rà soát"| Queue["Đưa vào Hàng đợi Email Digest"]

    Queue --> Cron{"Đến lịch gửi đầu ca? (Mặc định 08:00 & 13:30 VN)"}
    Cron -->|"Có thông báo mới chưa gửi"| SendBatch["Gửi 01 Email tổng hợp nội dung trung tính"]
    Cron -->|"Không có mục mới"| Skip["Không gửi (Tránh spam)"]
```

---

## 6. Luồng 6: Tổng hợp & Ẩn danh hóa Dữ liệu Thống kê Dashboard Quản lý

### 6.1. Mô tả nghiệp vụ
1. Khi **Quản lý** mở Dashboard và chọn khoảng thời gian và tùy chọn lọc **Phòng ban / Khối** trong phạm vi được gán (`MANAGER_SCOPE`): toàn công ty (chỉ khi được gán `COMPANY`, `D34`) cho phép **Tuần / Tháng / Quý / Tùy chọn**; lọc Phòng ban/Khối **chỉ cho Tháng / Quý** (D6). Hệ thống truy vấn tầng tổng hợp định lượng (`Aggregation Layer`) — tầng này **tách biệt hoàn toàn** với bảng lưu nội dung chat và ghi chú chuyên môn.
2. Hệ thống tính song song:
   - **Số nhân viên duy nhất (`Unique Employees`)** và **% độ phủ** trên tổng nhân sự đang hoạt động.
   - **Tổng số lượt phiên (`Total Sessions`)** thực hiện tự vấn AI, số lượt gửi Tâm lý viên (tách lượt chủ động vs. cảnh báo SOS tự động) và số bài tự đánh giá nộp lên.
   - **Phân bổ Đánh giá của Tâm lý viên** (theo 9 Nhóm vấn đề, 5 Mức độ hỗ trợ `L1`–`L5`, và 5 Trạng thái tiến triển theo xu hướng kỳ).
3. **Cổng kiểm duyệt *k-Anonymity theo từng ô* (D6):** Với **mỗi ô** số liệu (phòng ban/Khối × nhóm vấn đề × mức độ × kỳ), nếu số nhân viên duy nhất $< k$ (mặc định 5) thì hiển thị "<5" hoặc gộp vào "Khác / Toàn công ty", kèm **ẩn bù** để không suy ra được bằng phép trừ. Chặn phép trừ chéo giữa các kỳ chồng lấn. **Không có chiều phân tích theo Tâm lý viên.** Khi ví dụ một Khối 8 người có 1 ca gửi TLV nhóm Burnout trong tháng: hiển thị "<5", không hiện "1".

```mermaid
sequenceDiagram
    autonumber
    actor MGR as "Quản lý"
    participant API as "Analytics API (Zero-PII Layer)"
    participant DB as "CSDL Tổng hợp Định lượng"

    MGR->>API: "Yêu cầu Dashboard (Kỳ: Tháng/Quý, Phòng ban/Khối: X trong MANAGER_SCOPE)"
    API->>API: "Kiểm tra vai trò MANAGER + phạm vi + kỳ hợp lệ (Chặn mọi truy cập bảng Chat/Notes, không có chiều TLV)"
    API->>DB: "Đếm Unique Employees & Total Sessions & Evaluation Counts"
    DB-->>API: "Trả về kết quả tổng hợp thô (chỉ gồm mã phân loại & số đếm)"
    alt "Ô số liệu có Unique Employees < k"
        API-->>MGR: "Hiển thị '<5' / gộp 'Khác' + ẩn bù (k-anonymity theo từng ô)"
    else "Các ô còn lại (>= k)"
        API-->>MGR: "Trả về JSON chỉ số định lượng & Biểu đồ xu hướng (Zero Free-text)"
    end
```

---

## 7. Luồng 7: Kiểm duyệt Tự động 100% trong Trò chơi *Khu vườn bí mật*

### 7.1. Mô tả nghiệp vụ
1. Khi Nhân viên bấm **"Trồng bông hoa"** hoặc **"Gửi lời đáp"** trong *Khu vườn bí mật*, nội dung được chuẩn hóa theo [04 §6.1](./04_SRS_Tro_Ly_AI_Va_An_Toan.md) (so khớp có phân biệt dấu, xử lý lách luật) và đi qua **Bộ lọc Từ cấm 5 nhóm + Regex thông tin liên hệ** (URL, email, số điện thoại $\ge 8$ chữ số):
   - **Dính Nhóm 1 (Tự hại):** Chặn lưu vào vườn, hiện popup dịu dàng *"Có vẻ bạn đang trải qua khoảng thời gian khó khăn. Hãy hít thở sâu và chia sẻ với người thân hoặc chuyên gia nhé!"* kèm nút mở màn hình **Hỗ trợ ngay (SOS)**. **Không định danh và không gửi cảnh báo từ trò chơi.**
   - **Dính Nhóm 2–5 hoặc Regex liên hệ:** Chặn lưu, hiện nhắc nhở nhẹ *"Lời nhắn có chứa từ ngữ chưa phù hợp, bạn điều chỉnh lại một chút nhé!"*.
   - **Hợp lệ:** Lưu bông hoa/lời đáp vào CSDL dưới dạng ẩn danh (chỉ lưu `author_user_id` ở backend để quản lý *Lịch sử hoa đã trồng*, *Hộp thư lời đáp* và chặn báo cáo trùng; **không bao giờ trả danh tính ra API hiển thị; không vai trò nào có chức năng tra ngược tác giả** — D9).
2. Mỗi bông hoa chỉ **một** nhân viên khác hái và đọc (bông đã hái rời rạn với mọi người — D51); lời đáp chỉ tác giả bông hoa đọc. Khi người đọc thấy nội dung không phù hợp (lách luật từ cấm), họ có thể bấm **"Báo cáo (Report)"**:
   - Hệ thống kiểm tra nhân viên này chưa từng báo cáo mục này trước đó (giới hạn **1 lượt báo cáo/nhân viên/mục**).
   - Tăng bộ đếm `report_count`. Vì chỉ một người đọc được, **một báo cáo là đủ**: hệ thống **tự động ẩn vĩnh viễn** bông hoa/lời đáp khỏi khu vườn chung (D48, D51) (không cần hàng đợi duyệt thủ công, không có khiếu nại — D12 rủi ro đã chấp nhận). **Tác giả vẫn thấy bài của mình ở trạng thái "Đã bị ẩn"** trong *Lịch sử hoa đã trồng* (không nêu ai báo cáo).
3. **Chống lạm dụng báo cáo (D15, D24):** Nếu một tài khoản chạm một trong hai ngưỡng mặc định (cấu hình được): **(a) gửi $\ge 3$ lượt báo cáo nhắm vào các mục của cùng một tác giả trong 24 giờ**, HOẶC **(b) gửi tổng $\ge 5$ lượt báo cáo bất kỳ trong 1 giờ**, hệ thống **tự động tạm khóa quyền Báo cáo của tài khoản đó 7 ngày** (cấu hình được), hiển thị *"Tính năng báo cáo tạm thời không khả dụng"*; các báo cáo hợp lệ trước khi khóa vẫn được tính; **không** gửi cờ cho bất kỳ vai trò nào, không tiết lộ tác giả bài.

```mermaid
flowchart TD
    Post(["NV trồng hoa / gửi lời đáp"]) --> Mod{"Bộ lọc 5 nhóm từ cấm + Regex SĐT/Link/Email"}
    Mod -->|"Dính Nhóm 1 (Tự hại)"| Pop1["Chặn đăng + Popup dịu dàng + Nút mở SOS (Giữ ẩn danh)"]
    Mod -->|"Dính Nhóm 2-5 / Liên hệ"| Pop2["Chặn đăng + Nhắc nhở nhẹ điều chỉnh nội dung"]
    Mod -->|"Hợp lệ"| Save["Lưu DB ẩn danh -> Xuất hiện trong Khu vườn chung"]

    Save --> Pick["Một nhân viên khác chọn bông trên rạn, hái & đọc lời nhắn (bông rời rạn với mọi người)"]
    Pick --> Act{"Hành động tương tác"}
    Act -->|"Thả tim / Viết lời đáp"| Interact["Cập nhật lượt tim / Lưu lời đáp vào Hộp thư tác giả"]
    Act -->|"Bấm Báo cáo (Report)"| Lock{"Quyền Báo cáo đang bị tạm khóa?"}
    Lock -->|"Có"| Blocked["Hiện: Tính năng báo cáo tạm thời không khả dụng"]
    Lock -->|"Không"| Dup{"NV này đã báo cáo mục này chưa?"}
    Dup -->|"Rồi"| Ignore["Thông báo đã ghi nhận báo cáo trước đó"]
    Dup -->|"Chưa"| Inc["Ghi nhận báo cáo & tăng report_count (+1)"]
    Inc --> Hide["Tự động ẨN VĨNH VIỄN khỏi Khu vườn chung (tác giả vẫn thấy bài bị ẩn)"]
    Inc --> Abuse{"Mẫu báo cáo bất thường?"}
    Abuse -->|"Có"| AutoLock["Tự khóa quyền Báo cáo 7 ngày (không báo vai trò nào)"]
```

---

## 8. Luồng 8: Yêu cầu Xóa sớm của Người đã Nghỉ việc (D13)

### 8.1. Mô tả nghiệp vụ
1. Người đã nghỉ việc (tài khoản `DEACTIVATED`, hồ sơ `FROZEN_OFFBOARDED`) gửi **yêu cầu xóa dữ liệu** qua kênh được công bố (email trung tính tới đầu mối dữ liệu/HR).
2. **Quản trị** tiếp nhận, tạo `ERASURE_REQUEST` (`RECEIVED`) — **không xem nội dung hồ sơ** — và chuyển cho Tâm lý viên phụ trách (nếu TLV vắng: TLV dự phòng sau khi Quản trị chuyển giao quyền).
3. **Tâm lý viên** xóa/ẩn danh **toàn bộ dữ liệu định danh tâm lý** (chat, bài đánh giá, ghi chú chuyên môn, lời khuyên, phiếu đánh giá, lịch hẹn, kế hoạch), đồng thời bảo toàn `ANONYMIZED_STAT_EVENT`.
4. **Ngoại lệ giữ lại bắt buộc cho ca SOS (`D25`, `erasure_legal_retention_months = 24`):** Nếu hồ sơ có phát sinh ca SOS (`SOS_ESCALATION`), hệ thống **xóa sạch nội dung chat** nhưng **bắt buộc giữ lại tối thiểu metadata & biên bản xác nhận xử lý ca SOS (`SOS_ESCALATION` + `review_outcome` + mốc thời gian xử lý/liên hệ)** trong **24 tháng** để bảo vệ trách nhiệm pháp lý của Tâm lý viên và công ty -> đóng yêu cầu với trạng thái `PARTIALLY_RETAINED` (nếu không có ca SOS -> xóa sạch 100% và đóng `COMPLETED`).
5. Mọi bước ghi Audit Log (không ghi nội dung). Người yêu cầu nhận email xác nhận trung tính khi hoàn tất.

```mermaid
stateDiagram-v2
    [*] --> Received: "Người nghỉ việc gửi yêu cầu -> Quản trị tạo ERASURE_REQUEST"
    Received --> InProgress: "Quản trị chuyển TLV thực hiện"
    InProgress --> Completed: "TLV xóa/ẩn danh toàn bộ dữ liệu định danh"
    InProgress --> PartiallyRetained: "Pháp chế xác nhận ngoại lệ giữ lại theo luật"
    Completed --> [*]
    PartiallyRetained --> [*]
```
