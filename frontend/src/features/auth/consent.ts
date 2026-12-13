/**
 * Điều khoản "Bảo mật và sử dụng thông tin" hiện ở bước kích hoạt (FR-AUTH-02, docs/03).
 *
 * Backend lưu nguyên `CONSENT_VERSION` vào `users.consent_version` và ghi audit, không kiểm giá trị.
 * Sửa nội dung dưới đây thì PHẢI tăng phiên bản, để biết mỗi người đã đồng ý với bản nào.
 */
export const CONSENT_VERSION = 'v1'

export const CONSENT_ITEMS: readonly string[] = [
  'Mã mời gắn duy nhất với email của bạn và chỉ dùng được 1 lần.',
  'Phiên trò chuyện với trợ lý AI được lưu nội bộ: chỉ bạn xem được và bạn có quyền xóa vĩnh viễn. Tâm lý viên phụ trách chỉ nhận cuộc trò chuyện khi bạn chủ động bấm Gửi, và chỉ nhận bài tự đánh giá khi bạn bấm Nộp bài, trừ ngoại lệ an toàn khẩn cấp ở mục 3 (áp dụng cả cho câu trả lời mở của bài tự đánh giá, kể cả khi bạn chưa nộp bài).',
  'Ngoại lệ an toàn khẩn cấp: nếu nội dung trò chuyện hoặc câu trả lời mở của bài tự đánh giá có từ ngữ về nguy cơ tự hại hoặc mất an toàn nghiêm trọng, hệ thống tạm dừng và hiển thị ngay đường dây hỗ trợ khẩn cấp. Hệ thống nhận diện bằng từ khóa nên có thể bỏ sót cách nói gián tiếp, vì vậy hãy gọi 115 hoặc Đường dây nóng Ngày Mai nếu bạn đang gặp nguy hiểm. Khi trợ lý AI xác nhận ngữ cảnh có rủi ro cao, hệ thống tự động chuyển toàn bộ đoạn chat của phiên đó kèm cảnh báo tới Tâm lý viên phụ trách (và Tâm lý viên dự phòng nếu người chính chưa mở). Việc này không thể thu hồi. Hệ thống không theo dõi 24/7: nếu xảy ra ngoài giờ làm việc, Tâm lý viên sẽ phản hồi vào giờ làm việc kế tiếp.',
  'Bạn có một Tâm lý viên chính và một Tâm lý viên dự phòng (được hiển thị tên). Tâm lý viên dự phòng chỉ thấy phiên khẩn cấp được chuyển tới mình, trừ khi công ty chính thức chuyển giao.',
  'Quản trị và Quản lý tuyệt đối không xem được nội dung trò chuyện hay danh tính cá nhân. Quản trị chỉ nhận thông báo không kèm nội dung khi có ca khẩn chưa được xử lý. Mọi dữ liệu tâm lý không được dùng làm căn cứ đánh giá hay kỷ luật nhân sự.',
  'Trợ lý AI dùng dịch vụ mô hình ngôn ngữ bên ngoài, với cam kết không lưu và không dùng nội dung hội thoại để huấn luyện.',
  'Khu vườn bí mật: nhân viên khác và mọi vai trò quản trị không thấy tác giả; hệ thống không có chức năng tra ngược tác giả. Chỉ cơ quan có thẩm quyền mới có thể yêu cầu truy xuất ngoài hệ thống theo quy trình pháp lý.',
  'Trò chơi Dear Little Me có đồng thuận riêng, tách khỏi bước này: ảnh chỉ được gửi tới nhà cung cấp AI bên ngoài khi bạn bấm đồng ý trên màn hình trò chơi. Nếu từ chối, bạn vẫn chơi được bằng cách tự tải 2 ảnh lên.',
]

export const CONSENT_LABEL = 'Tôi đã đọc và đồng ý với cách xử lý thông tin ở trên'
