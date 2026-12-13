/**
 * Bộ Tự đánh giá cấu trúc: chép đúng docs/04 mục 4.2 và docs/09 mục 2.3.
 * Backend chỉ lưu chỉ số phương án (`quizChoices`, 0..6), không lưu chữ, nên màn hình
 * Tâm lý viên đọc bài cũng dùng file này. Đổi thứ tự câu hay phương án là đổi nghĩa của dữ liệu đã lưu.
 */

export const OPEN_QUESTIONS = [
  'Nếu nhìn lại vài tuần gần đây, bạn thấy điều gì đã thay đổi trong cách mình làm việc?',
  'Nếu được thay đổi một điều để công việc dễ xoay xở hơn, bạn muốn bắt đầu từ đâu?',
] as const

/** Lời dẫn trước mỗi câu mở, theo prototype. */
export const OPEN_INTROS = [
  'Mình sẽ hỏi hai câu ngắn để hiểu công việc gần đây của bạn. Bạn cứ trả lời theo cách thấy thoải mái.',
  'Cảm ơn bạn đã dành thời gian nhìn lại. Mình muốn nghe thêm về một thay đổi có thể giúp bạn trong thời gian tới.',
] as const

export const QUIZ_QUESTIONS: readonly { topic: string; statement: string }[] = [
  { topic: 'Động lực', statement: 'Tôi vẫn thấy hứng thú với ít nhất một phần công việc của mình.' },
  { topic: 'Động lực', statement: 'Tôi thấy công việc mình làm có ý nghĩa.' },
  { topic: 'Khối lượng công việc', statement: 'Tôi có đủ thời gian để làm những việc được ưu tiên.' },
  { topic: 'Khối lượng công việc', statement: 'Khi có nhiều việc gấp cùng lúc, tôi biết việc nào cần làm trước.' },
  { topic: 'Quyền chủ động', statement: 'Tôi có thể chủ động chọn cách thực hiện những việc được giao.' },
  { topic: 'Nguồn lực', statement: 'Tôi có đủ hướng dẫn và công cụ để làm tốt công việc của mình.' },
  { topic: 'Kỳ vọng và ghi nhận', statement: 'Tôi hiểu thế nào là hoàn thành tốt một việc được giao.' },
  { topic: 'Kỳ vọng và ghi nhận', statement: 'Tôi nhận được phản hồi giúp mình biết phần nào đã làm tốt.' },
  { topic: 'Môi trường làm việc', statement: 'Khi gặp vướng mắc, tôi có người để hỏi hoặc nhờ hỗ trợ.' },
  {
    topic: 'Môi trường làm việc',
    statement: 'Tôi thấy thoải mái khi nói với nhóm rằng mình đang gặp khó khăn trong công việc.',
  },
  { topic: 'Hiệu suất tự cảm nhận', statement: 'Tôi thường hoàn thành đúng hạn những việc đã thống nhất.' },
  { topic: 'Hiệu suất tự cảm nhận', statement: 'Tôi thường giữ được chất lượng công việc như mình mong muốn.' },
]

/** 7 phương án, chỉ số 0..6 là giá trị gửi lên (`quizChoices`). */
export const CHOICES = [
  'Rất không đồng ý',
  'Không đồng ý',
  'Phân vân',
  'Đồng ý',
  'Rất đồng ý',
  'Chưa đủ thông tin hoặc không áp dụng',
  'Chưa sẵn sàng trả lời',
] as const

export const NOT_READY_CHOICE = 6

/** Giới hạn của backend cho mỗi câu mở. */
export const MAX_OPEN_ANSWER_LENGTH = 2000
