# 09. Hợp đồng OpenAPI & Đặc tả Dữ liệu Khởi tạo (OpenAPI & Seed Data Specification)

> **Mã tài liệu:** `WW-DATA-09` | **Phiên bản:** `1.6` *(Design-Locked Baseline · D1–D46)* | **Liên kết:** [← 08. Kiến trúc & CSDL](./08_Thiet_Ke_Kien_Truc_Va_CSDL.md) · [Hợp đồng OpenAPI YAML](./openapi.yaml) · [Mục lục](./README.md)

Tài liệu này cung cấp hướng dẫn sử dụng **hợp đồng OpenAPI 3.1** và **toàn bộ bộ dữ liệu khởi tạo (Seed Data)** được trích xuất đầy đủ từ kho tài liệu Google Drive gốc để nạp trực tiếp vào PostgreSQL khi khởi chạy hệ thống.

---

## 1. Hợp đồng OpenAPI 3.1 ([docs/openapi.yaml](./openapi.yaml))

- **Đường dẫn tệp đặc tả chuẩn máy đọc (Machine-Readable):** [openapi.yaml](./openapi.yaml).
- **Cách sử dụng đề xuất cho đội phát triển:**
  - **Backend (`FastAPI`):** Tự động sinh OpenAPI schema tại runtime (`/api/v1/openapi.json` — tắt công khai trên Production) và viết automated contract test đối chiếu với `docs/openapi.yaml` (so khớp path/method/status code/schema các endpoint đã có schema; endpoint dùng `Generic*Response` chỉ kiểm tra khung `{ "data": ... }` cho tới khi được chi tiết hóa).
  - **Frontend (Vite + React + TypeScript, `D47`):** Sinh TypeScript types tự động qua `openapi-typescript docs/openapi.yaml -o frontend/src/lib/api-types.ts`, gọi API bằng `openapi-fetch` (middleware gắn `X-CSRF-Token`, `Idempotency-Key`) và cache bằng TanStack Query. Các response dùng `GenericObjectResponse`/`GenericListResponse` sẽ có kiểu rộng (`Record<string, unknown>`); chi tiết hóa schema trước khi Frontend phụ thuộc vào các trường cụ thể.
  - **Quy ước SSE Stream:** Hai endpoint `POST /api/v1/chat/sessions/{id}/messages` và `GET /api/v1/notifications/stream` trả `text/event-stream` qua Nginx Same-Origin với `X-Accel-Buffering: no`. Vì endpoint chat là `POST`, Frontend đọc stream bằng `fetch` + `ReadableStream` (không dùng `EventSource`). Payload từng sự kiện: `SseMessageDelta`, `SseMessageDone`, `SseSosTriggered`, `SseSosConfirmationResult` trong `components/schemas`.
  - **CSRF:** `security` toàn cục chỉ yêu cầu cookie `ww_session`; mọi operation `POST/PUT/PATCH/DELETE` (trừ nhóm công khai) khai báo thêm `X-CSRF-Token`.
  - **Phiên bản 1.6 (`D39`–`D46`):** thêm schema và mã lỗi đầy đủ cho các endpoint Milestone 2 (chat, tự đánh giá kể cả `PUT /assessments/open-answers/{position}`, ca SOS cho Tâm lý viên và Quản trị, từ cấm, câu hỏi mẫu, thông báo); thêm sự kiện SSE `reply_failed`; bỏ `maximum: 50` ở `messageCount`; bỏ `DISMISSED` và `LOW_RISK` khỏi các enum lưu trữ.
  - **Phiên bản 1.5 (`D38`):** đổi đường dẫn theo 8 nguyên tắc ([10 §2](./10_Kien_Truc_Backend_Va_Quy_Uoc_API.md)); thêm `Idempotency-Key`, phân trang, mã lỗi chung; phần Milestone 1 có schema đầy đủ, không còn schema chung.
  - **Phiên bản 1.4:** bổ sung schema request/response cốt lõi cho Auth, Chat, Assessment, Case, Dashboard, Games; bổ sung `PATCH /admin/departments` và `/admin/department-groups`; ảnh *Dear Little Me* trả URL ký HMAC (Redis TTL 900s, `D29`) thay cho Signed URL MinIO.

---

## 2. Đặc tả Dữ liệu Khởi tạo Bắt buộc (`Seed Data`)

### 2.1. Seed 1 — Bảng Cấu hình Hệ thống (`system_configs`)

Giá trị mặc định và giới hạn của từng tham số nằm ở `backend/app/modules/configuration/registry.py`. Lệnh `python -m app.cli seed` chỉ nạp dòng còn thiếu, không ghi đè giá trị Quản trị đã sửa.

| `config_key` | `config_value` (JSON mặc định) | Tham chiếu quyết định |
|---|---|---|
| `working_hours` | `{"timezone": "Asia/Ho_Chi_Minh", "days": [1,2,3,4,5], "shifts": [["08:00","12:00"],["13:30","17:30"]], "holidays": ["2026-01-01","2026-04-30","2026-05-01","2026-09-02","2027-01-01","2027-04-30","2027-05-01","2027-09-02"]}` — chỉ nạp ngày lễ cố định dương lịch; Tết Nguyên đán, Giỗ Tổ và ngày nghỉ bù do Quản trị nhập theo thông báo chính thức (08 §4.2) | `D23` |
| `sos_escalation_step_minutes` | `30` | `D3`, `D23` |
| `sos_ai_confirm_timeout_action` | `"SEND_TO_PSYCHOLOGIST"`. Quản trị không sửa được qua API | `D2`, `D23` |
| `email_digest_times` | `["08:00", "13:30"]` | Nhánh 3 |
| `k_anonymity_threshold` | `5` | `D6` (tối thiểu `>= 5`) |
| `offboarding_retention_months` | `12` | Nhánh 4 |
| `erasure_legal_retention_months` | `24` | `D25` (giữ metadata `SOS_ESCALATION`) |
| `erasure_due_hours` | `72` | Hạn xử lý yêu cầu xóa sớm (`FR-ADM-02`); pháp chế xác nhận trước go-live |
| `max_chat_turns_per_session` | `50` | `D17` |
| `dear_little_me_daily_quota` | `3` | `D21` |
| `dear_little_me_image_ttl_seconds` | `900` | TTL tối đa 15 phút |
| `secret_garden_daily_flower_limit` | `3` | `D21` |
| `secret_garden_daily_reply_limit` | `10` | `D21` |
| `secret_garden_auto_hide_reports` | `3` | `D12` |
| `secret_garden_abuse_same_author_24h` | `3` | `D24` |
| `secret_garden_abuse_total_1h` | `5` | `D24` |
| `secret_garden_abuse_lock_days` | `7` | `D15`, `D24` |

> **Cấu hình AI không nằm ở bảng này (`D46`):** `AI_BACKEND`, `GEMINI_API_KEY`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `AI_ZERO_RETENTION_VERIFIED`, `LLM_CHAT_MODEL`, `LLM_SOS_MODEL`, `LLM_SUMMARY_MODEL` và `STAT_HMAC_SECRET` là biến môi trường (xem `infra/.env.example`). Khóa `ai_backend` trước đây trong `system_configs` đã bị bỏ vì trùng với biến môi trường và có thể mâu thuẫn.

### 2.2. Seed 2 — Đường dây nóng Khẩn cấp (`sos_hotlines`)

| `label` | `phone` | `hours_note` | `info_url` |
|---|---|---|---|
| `Gọi cấp cứu y tế 115` | `115` | `24/7` | `null` |
| `Đường dây nóng Ngày Mai` | `+84963061414` | `13:00–20:30, Thứ Tư đến Chủ Nhật` | `https://duongdaynongngaymai.vn/` |

### 2.3. Seed 3 — Bộ Tự đánh giá Cấu trúc (2 Câu mở + 12 Câu trắc nghiệm)
- **2 Câu hỏi mở:**
  1. `"Nếu nhìn lại vài tuần gần đây, bạn thấy điều gì đã thay đổi trong cách mình làm việc?"`
  2. `"Nếu được thay đổi một điều để công việc dễ xoay xở hơn, bạn muốn bắt đầu từ đâu?"`
- **7 Phương án chọn đơn (index `0..6`):**
  `["Rất không đồng ý", "Không đồng ý", "Phân vân", "Đồng ý", "Rất đồng ý", "Chưa đủ thông tin hoặc không áp dụng", "Chưa sẵn sàng trả lời"]`
- **12 Câu trắc nghiệm (`questions`):** xem bảng đầy đủ tại [04_SRS_Tro_Ly_AI_Va_An_Toan.md (Mục 4.2)](./04_SRS_Tro_Ly_AI_Va_An_Toan.md#42-bộ-tự-đánh-giá-cấu-trúc-2-câu-mở--12-câu-trắc-nghiệm).

### 2.4. Seed 4 — Câu hỏi Gợi mở Nhanh Khung Chat AI (`quick_prompts`)

| `topic_code` | `prompt_text` | `sort_order` |
|---|---|---|
| `WORKLOAD` | `Gần đây khối lượng công việc và deadline khiến mình thấy khá áp lực.` | `1` |
| `FATIGUE_HEALTH` | `Mình thường xuyên cảm thấy mệt mỏi, khó tập trung hoặc thiếu ngủ.` | `2` |
| `MOTIVATION` | `Dạo này mình thấy giảm hứng thú và chưa tìm lại được động lực làm việc.` | `3` |
| `ROLE_AUTONOMY` | `Mình đang bị chồng chéo đầu việc hoặc chưa rõ mức độ ưu tiên cần làm trước.` | `4` |
| `RELATIONSHIP_ENV` | `Mình gặp khó khăn khi trao đổi hoặc tìm sự hỗ trợ từ nhóm/quản lý.` | `5` |

### 2.5. Seed 5 — Toàn bộ 46 Câu Luận quẻ Trò chơi *Gieo Quẻ Thầy Mèo* (`fortune_quotes`)
Trích nguyên văn 100% từ tài liệu gốc `NGÂN HÀNG CÂU LUẬN QUẺ.pdf` để nạp trực tiếp vào bảng `fortune_quotes`:

#### Nhóm 1 (`group_number = 1`): Đại Cát (12 câu — Độ may mắn `80%–99%`)
1. Hôm nay con bước chân trái ra cửa thì gặp may, bước chân phải thì gặp... quán trà sữa đang giảm giá. Nói chung là nên bước cả hai chân.
2. Vũ trụ gửi tín hiệu rằng hôm nay con cực kỳ xinh đẹp/đẹp trai. Ai không thấy vậy là do mắt họ có vấn đề, không phải lỗi của con.
3. Hôm nay con sẽ nhặt được một khoản tiền bất ngờ. Nếu không nhặt được ngoài đường thì khả năng cao là tìm thấy trong túi quần cũ giặt tuần trước.
4. Thầy bấm đốt ngón chân thấy hôm nay con làm gì cũng suôn sẻ, ngoại trừ việc cố gắng đi ngủ sớm trước 11 giờ đêm.
5. Vận khí hôm nay sáng chói như cái trán của thầy. Cứ tự tin lên, mọi chuyện khó đã có... người khác lo giùm.
6. Hôm nay con có quý nhân phù trợ. Quý nhân này thường xuất hiện dưới dạng một người bạn rủ đi ăn và bao luôn chầu đó.
7. Năng lượng hôm nay dồi dào, con có thể giải quyết gọn gàng mọi việc, miễn là đừng mở TikTok lên “lướt sương sương 5 phút”.
8. Chúc mừng con, hôm nay là ngày hoàn hảo để bắt đầu một kế hoạch lớn. Ví dụ như kế hoạch... chiều nay ăn món gì.
9. Hôm nay nhân phẩm của con bùng nổ, ra đường gặp đèn xanh liên tiếp, đặt đồ ăn thì được quán tặng thêm topping miễn phí.
10. Sao chiếu mệnh hôm nay báo hiệu con sắp nhận được một tin vui. Có thể là tin báo đơn hàng của con đã giao tới bưu cục gần nhà.
11. Thầy gieo ba đồng xu thì cả ba đồng đều đứng thẳng. Ý trời bảo hôm nay con cứ làm tới đi, sai thì... mình làm lại!
12. Hôm nay con tỏa ra hào quang rực rỡ khiến ai nhìn cũng thấy dễ mến, trừ con muỗi đang nhắm vào chân con tối nay.

#### Nhóm 2 (`group_number = 2`): Trung Cát / Cát (14 câu — Độ may mắn `50%–79%`)
1. Hôm nay con sẽ nảy ra một ý tưởng rất hay, rồi quên mất ngay lập tức khi vừa mở ứng dụng ghi chú lên.
2. Thầy phán hôm nay con không nên đưa ra quyết định quan trọng khi đang đói, vì khả năng cao con sẽ đặt đồ ăn hết sạch tiền trong ví.
3. Hôm nay mọi thứ diễn ra bình yên đến mức lạ thường. Nếu thấy hơi buồn ngủ thì cứ ngủ đi, vũ trụ cho phép con lười một bữa.
4. Con đường phía trước đang rất rộng mở, nhưng nhớ nhìn đường kẻo vấp phải cục đá hoặc dẫm trúng đuôi con mèo hàng xóm.
5. Hôm nay con sẽ nhận được một tin nhắn rất quan trọng. Nội dung đại loại là thông báo cước điện thoại hoặc mã giảm giá sắp hết hạn.
6. Thầy thấy hôm nay con có duyên với nước. Nhớ uống đủ 2 lít nước lọc, đừng lấy trà sữa thay nước nữa nha con.
7. Hôm nay thời tiết rất đẹp để làm việc năng suất, nhưng nằm cuộn tròn trong chăn bấm điện thoại thì vẫn hợp lý hơn một chút.
8. Mọi rắc rối hôm nay đều có cách giải quyết. Nếu giải quyết không được thì mình tạm thời... đi ăn một bữa thật ngon rồi tính tiếp.
9. Hôm nay trí nhớ của con hoạt động hơi chập chờn. Cầm điện thoại lên định làm gì thì nhớ nghĩ kỹ lại, đừng chỉ nhìn màn hình rồi khóa máy.
10. Hôm nay con sẽ gặp một người rất thú vị. Người đó chính là con ở trong gương lúc vừa mới ngủ dậy.
11. Vận trình hôm nay êm đềm như mặt hồ mùa thu. Con nên tận hưởng sự bình yên này bằng cách... bớt suy nghĩ lung tung trước khi ngủ.
12. Hôm nay con có cơ hội khám phá một chân trời mới, ví dụ như phát hiện ra một quán ăn vặt ngon bất ngờ ngay đầu ngõ.
13. Thầy thấy hôm nay con hơi thiếu vitamin “vui vẻ”. Giải pháp đơn giản nhất là tự thưởng cho mình một món đồ nhỏ xinh.
14. Hôm nay là ngày thích hợp để dọn dẹp lại căn phòng, hoặc ít nhất là dọn dẹp đống quần áo chất trên chiếc ghế thần thánh.

#### Nhóm 3 (`group_number = 3`): Tình Duyên & Crush (10 câu — Ưu tiên khi chọn nỗi lo `Crush chưa rep`)
1. Crush chưa rep tin nhắn không phải vì không thích con, mà vì đang bận suy nghĩ xem trả lời sao cho ngầu. Đợi thêm... vài tháng nữa xem sao.
2. Hôm nay đào hoa nở rộ, ra đường dễ chạm mặt người thương. Nhớ chải tóc gọn gàng trước khi đi đổ rác hoặc xuống lấy hàng shipper.
3. Tình duyên của con hôm nay giống như wifi quán cà phê: cột sóng thì căng đét nhưng bấm vào thì mãi không kết nối được.
4. Người ấy đang thầm thương trộm nhớ con đấy. Thầy đoán vậy thôi chứ đúng hay không thì con tự đi mà hỏi người ta.
5. Hôm nay con rất dễ rung động trước người khác giới, đặc biệt là những người mang đồ ăn tới tận cửa cho con.
6. Đường tình duyên tuy hơi gập ghềnh nhưng bù lại đường ăn uống của con hôm nay cực kỳ thênh thang và bằng phẳng.
7. Tín hiệu vũ trụ gửi tới người ấy đang bị nghẽn mạng. Con thử chủ động thả một chiếc icon đáng yêu xem có thông sóng không nhé.
8. Hôm nay con có duyên gặp gỡ người hợp gu. Hai người có thể nói chuyện hợp nhau từ sáng tới tối, chủ yếu là bàn xem trưa nay ăn gì.
9. Đừng vội buồn vì chưa có người yêu, thầy thấy duyên của con đang trên đường tới rồi, chắc tại kẹt xe nên hơi trễ một chút thôi.
10. Hôm nay sức hút của con tăng nhẹ 15%. Nếu crush vẫn chưa đổ thì chắc chắn là do người đó... thiếu tinh tế.

#### Nhóm 4 (`group_number = 4`): Công Việc, Học Tập & Ví Tiền (10 câu — Ưu tiên khi chọn `Deadline` hoặc `Ví tiền`)
1. Deadline dí tới nơi rồi nhưng phong thái của con vẫn rất ung dung. Thầy nể sự bình tĩnh này, nhưng khuyên con nên mở file lên làm đi.
2. Tài lộc hôm nay đang trên đường chạy tới nhà con, nhưng giữa đường lỡ rẽ ngang qua mấy sàn thương mại điện tử mất rồi.
3. Ví tiền của con hôm nay có dấu hiệu giảm cân thành công. Hãy khen ngợi sự nỗ lực này của nó bằng một ly cà phê.
4. Hôm nay não bộ của con tiếp thu kiến thức rất nhanh, ngoại trừ những kiến thức có trong sách vở và tài liệu công việc.
5. Thầy thấy trong tương lai gần con sẽ rất giàu. Còn “gần” là bao lâu thì thầy chưa kịp hỏi tổ tiên.
6. Công việc hôm nay tuy hơi nhiều nhưng chỉ cần con bắt tay vào làm, con sẽ nhận ra... nó nhiều thật sự. Cố lên nha con!
7. Hôm nay thần tài gõ cửa nhà con, nhưng thấy con đang bận ngủ nướng nên thần tài đành quay xe đi nhà khác mất rồi.
8. Mọi áp lực hiện tại chỉ là thử thách tạm thời. Vượt qua được đợt này con sẽ thấy mình mạnh mẽ hơn... và thèm được đi du lịch hơn.
9. Hôm nay con có khả năng hoàn thành công việc với tốc độ ánh sáng, đặc biệt là vào khoảng 30 phút cuối cùng trước giờ nộp bài.
10. Tài khoản ngân hàng của con hôm nay tuy hơi yên ắng nhưng bù lại tinh thần của con vẫn rất giàu có và lạc quan.

### 2.6. Seed 6 — Hoa Mầm Hệ thống *Khu vườn bí mật* & Mẫu File CSV Import Nhân sự
- **3 Hoa mầm mặc định (`WorkWell-prototype-cap-nhat.html`):**
  Tên hiển thị của mã loài theo giao diện Seahorses: `DAISY` Hoa cát vàng, `TULIP` San hô hồng, `SUNFLOWER` Sao biển (xem [05](./05_SRS_Thu_Gian_Va_Tro_Choi.md)).
  1. `DAISY`: *"Hôm nay, nếu mọi thứ hơi nhiều, bạn có thể làm từng việc một."* (Lời đáp mẫu: *"Cảm ơn bạn đã ghé vườn 🌿"*)
  2. `TULIP`: *"Một khoảng nghỉ ngắn cũng có chỗ trong lịch của bạn."* (Lời đáp mẫu: *"Chúc bạn có một khoảng nghỉ dễ chịu."*)
  3. `SUNFLOWER`: *"Mình vừa nhớ ra là đã lâu chưa đi bộ chỉ để ngắm cây."* (Lời đáp mẫu: *"Cảm ơn bạn đã để lại một lời nhắn."*)
- **Danh sách Từ cấm 5 nhóm (`banned_keywords`):** Giữ nguyên dấu; Nhóm 1 gán kênh `AI_CHAT`, `ASSESSMENT`, `SECRET_GARDEN`, Nhóm 2–5 chỉ gán `SECRET_GARDEN`; cột `match_undiacritized` theo [08 §4.3](./08_Thiet_Ke_Kien_Truc_Va_CSDL.md). Lệnh `seed` nạp đủ 5 nhóm và 5 câu hỏi mẫu ở mục 2.4 (chỉ thêm dòng còn thiếu, không ghi đè thay đổi của Quản trị). Toàn bộ từ khóa Nhóm 1–5 tại [04_SRS_Tro_Ly_AI_Va_An_Toan.md (Mục 6.2)](./04_SRS_Tro_Ly_AI_Va_An_Toan.md#62-bảng-5-nhóm-từ-cấm-nạp-mặc-định-từ-danh-sách-từ-cấmpdf).
- **Mẫu CSV Import Nhân sự (`users_import_template.csv`):**
  ```csv
  full_name,email,phone_number,personal_email,department_code,role,primary_psychologist_email,backup_psychologist_email,manager_scope_codes
  Nguyễn Văn An,an.nv@company.vn,0901234567,an.private@gmail.com,TECH-FE,EMPLOYEE,tamly1@company.vn,tamly2@company.vn,
  Trần Thị Bình,binh.tt@company.vn,0907654321,,,MANAGER,,,GRP-TECH;HR
  Lê Minh Châu,chau.lm@company.vn,,,,MANAGER,,,COMPANY
  ```
