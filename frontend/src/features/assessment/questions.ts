/**
 * Câu hỏi của mục Trò chuyện (bài tự đánh giá), theo docs/04 mục 4.2.
 * Backend chỉ lưu số bộ câu hỏi (`questionSet`) và chỉ số phương án (`quizChoices`, 0..6), không lưu chữ,
 * nên màn hình Tâm lý viên đọc bài cũng dùng file này. Đổi câu, thứ tự hay phương án là đổi nghĩa của dữ liệu
 * đã lưu: phải thêm bộ mới, KHÔNG sửa bộ đã có người trả lời (D53).
 */
export interface QuestionSet {
  open: readonly string[]
  quiz: readonly { topic: string; statement: string }[]
  /** 7 phương án. Chỉ số 5 (chưa đủ thông tin) và 6 (chưa sẵn sàng) giữ cùng nghĩa ở mọi bộ. */
  choices: readonly string[]
}

/** Bộ 1: bài nộp trước ngày 2026-12-17. Chỉ còn dùng để đọc lại. */
const LEGACY: QuestionSet = {
  open: [
    'Nếu nhìn lại vài tuần gần đây, bạn thấy điều gì đã thay đổi trong cách mình làm việc?',
    'Nếu được thay đổi một điều để công việc dễ xoay xở hơn, bạn muốn bắt đầu từ đâu?',
  ],
  quiz: [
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
  ],
  choices: [
    'Rất không đồng ý',
    'Không đồng ý',
    'Phân vân',
    'Đồng ý',
    'Rất đồng ý',
    'Chưa đủ thông tin hoặc không áp dụng',
    'Chưa sẵn sàng trả lời',
  ],
}

/** Bộ 2: chép đúng prototype khách hàng gửi tháng 12/2026. Câu mở thứ 3 hỏi sau phần trắc nghiệm. */
const CONVERSATION: QuestionSet = {
  open: [
    'Trước tiên, bạn có thể kể một chút về công việc hiện tại của mình không?',
    'Nhìn lại khoảng thời gian gần đây, bạn cảm thấy công việc của mình đang diễn ra như thế nào?',
    'Ngoài những điều vừa chia sẻ, có điều gì về trải nghiệm công việc gần đây mà những câu hỏi vừa rồi chưa đề cập đến nhưng bạn muốn chia sẻ thêm không?',
  ],
  quiz: [
    {
      topic: 'Khối lượng và áp lực công việc',
      statement: 'Tôi có nhiều công việc cần hoàn thành trong cùng một khoảng thời gian.',
    },
    {
      topic: 'Khối lượng và áp lực công việc',
      statement: 'Tôi không có đủ thời gian để hoàn thành tất cả nhiệm vụ được giao.',
    },
    {
      topic: 'Sự rõ ràng về yêu cầu công việc',
      statement: 'Tôi hiểu rõ kết quả cần đạt được đối với những công việc được giao.',
    },
    {
      topic: 'Quyền chủ động và sự tham gia',
      statement: 'Tôi có thể lựa chọn cách thực hiện công việc trong phạm vi trách nhiệm của mình.',
    },
    {
      topic: 'Quyền chủ động và sự tham gia',
      statement: 'Tôi có cơ hội đóng góp ý kiến vào những quyết định liên quan trực tiếp đến công việc của mình.',
    },
    {
      topic: 'Điều kiện và nguồn lực thực hiện công việc',
      statement:
        'Tôi có thể tiếp cận đầy đủ những nguồn lực cần thiết để thực hiện công việc, chẳng hạn như thiết bị, phần mềm và tài liệu.',
    },
    {
      topic: 'Ghi nhận và hỗ trợ',
      statement: 'Tôi nhận được hướng dẫn hoặc hỗ trợ chuyên môn khi gặp khó khăn trong quá trình làm việc.',
    },
    { topic: 'Ghi nhận và hỗ trợ', statement: 'Những nỗ lực và đóng góp của tôi được ghi nhận.' },
    {
      topic: 'Khả năng trao đổi và hỗ trợ xã hội',
      statement: 'Tôi có thể trao đổi với đồng nghiệp hoặc quản lý về những khó khăn liên quan đến công việc.',
    },
    { topic: 'Năng lượng trong công việc', statement: 'Tôi cảm thấy có đủ năng lượng khi bắt đầu ngày làm việc.' },
    {
      topic: 'Năng lượng trong công việc',
      statement: 'Tôi duy trì được năng lượng trong phần lớn thời gian làm việc.',
    },
    { topic: 'Ý nghĩa công việc', statement: 'Tôi cảm nhận được ý nghĩa trong những công việc mình đang làm.' },
  ],
  choices: [
    'Hoàn toàn không đồng ý',
    'Không đồng ý',
    'Trung lập',
    'Đồng ý',
    'Hoàn toàn đồng ý',
    'Không biết / Chưa đủ thông tin',
    'Tôi chưa sẵn sàng trả lời',
  ],
}

const QUESTION_SETS = { 1: LEGACY, 2: CONVERSATION } as const

/** Bộ đang hỏi nhân viên; backend chỉ nhận đúng số này. */
export const CURRENT_SET = 2

export const CURRENT = QUESTION_SETS[CURRENT_SET]

/** Bộ câu hỏi của một bài đã nộp. Chỉ phiên chat có `null`, và phiên chat không hiện câu hỏi. */
export function questionsOf(id: keyof typeof QUESTION_SETS | null): QuestionSet {
  return QUESTION_SETS[id ?? CURRENT_SET]
}

/** Giới hạn của backend cho mỗi câu mở. */
export const MAX_OPEN_ANSWER_LENGTH = 2000
