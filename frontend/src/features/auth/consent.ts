/**
 * Điều khoản "Bảo mật và sử dụng thông tin" hiện ở bước kích hoạt (FR-AUTH-02, docs/03).
 *
 * Backend lưu nguyên `CONSENT_VERSION` vào `users.consent_version` và ghi audit, không kiểm giá trị.
 * Sửa nội dung dưới đây thì PHẢI tăng phiên bản, để biết mỗi người đã đồng ý với bản nào.
 */
export const CONSENT_VERSION = 'v2'

export const CONSENT_ITEMS: readonly string[] = [
  'Mã mời gắn duy nhất với email của bạn và chỉ dùng được 1 lần.',
  'Mục Trò chuyện gồm một số câu hỏi về trải nghiệm công việc. Tâm lý viên phụ trách chỉ nhận câu trả lời khi bạn xác nhận gửi, trừ ngoại lệ an toàn khẩn cấp ở mục 3 (áp dụng cho phần bạn tự viết, kể cả khi chưa gửi). Phiên chat với trợ lý AI, nếu có, được lưu nội bộ: chỉ bạn xem được, bạn có quyền xóa vĩnh viễn, và Tâm lý viên chỉ nhận khi bạn chủ động gửi, trừ cùng ngoại lệ đó.',
  'Ngoại lệ an toàn khẩn cấp: nếu phần bạn tự viết ở mục Trò chuyện, hoặc tin nhắn với trợ lý AI, có từ ngữ về nguy cơ tự hại hoặc mất an toàn nghiêm trọng, hệ thống tạm dừng và hiển thị ngay đường dây hỗ trợ khẩn cấp. Hệ thống nhận diện bằng từ khóa nên có thể bỏ sót cách nói gián tiếp, vì vậy hãy gọi 115 hoặc Đường dây nóng Ngày Mai nếu bạn đang gặp nguy hiểm. Khi đó AI đọc phần bạn viết để xác nhận ngữ cảnh; nếu rủi ro cao, hoặc AI không chắc chắn hay gặp lỗi, hệ thống tự động chuyển toàn bộ nội dung đó kèm cảnh báo tới Tâm lý viên phụ trách (và Tâm lý viên dự phòng nếu người chính chưa mở). Việc này không thể thu hồi. Hệ thống không theo dõi 24/7: nếu xảy ra ngoài giờ làm việc, Tâm lý viên sẽ phản hồi vào giờ làm việc kế tiếp.',
  'Bạn có một Tâm lý viên chính và một Tâm lý viên dự phòng (được hiển thị tên). Tâm lý viên dự phòng chỉ thấy phiên khẩn cấp được chuyển tới mình, trừ khi công ty chính thức chuyển giao.',
  'Quản trị và Quản lý tuyệt đối không xem được nội dung trò chuyện hay danh tính cá nhân. Quản trị chỉ nhận thông báo không kèm nội dung khi có ca khẩn chưa được xử lý. Mọi dữ liệu tâm lý không được dùng làm căn cứ đánh giá hay kỷ luật nhân sự.',
  'AI dùng để xác nhận tín hiệu nguy hiểm (mục 3) và để trả lời chat là dịch vụ mô hình ngôn ngữ bên ngoài, với cam kết không lưu và không dùng nội dung của bạn để huấn luyện.',
  'Khu vườn bí mật: nhân viên khác và mọi vai trò quản trị không thấy tác giả; hệ thống không có chức năng tra ngược tác giả. Chỉ cơ quan có thẩm quyền mới có thể yêu cầu truy xuất ngoài hệ thống theo quy trình pháp lý.',
  'Trò chơi Dear Little Me có đồng thuận riêng, tách khỏi bước này: ảnh chỉ được gửi tới nhà cung cấp AI bên ngoài khi bạn bấm đồng ý trên màn hình trò chơi. Nếu từ chối, bạn vẫn chơi được bằng cách tự tải 2 ảnh lên.',
]

export const CONSENT_LABEL = 'Tôi đã đọc và đồng ý với cách xử lý thông tin ở trên'
