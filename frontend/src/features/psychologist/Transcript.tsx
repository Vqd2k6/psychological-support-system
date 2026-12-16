import { questionsOf } from '@/features/assessment/questions'
import { MessageBubble } from '@/features/chat/MessageBubble'
import type { components } from '@/lib/api/schema'

type Message = components['schemas']['SosChatMessage']
type OpenAnswer = components['schemas']['SosOpenAnswer']
type QuestionSetId = components['schemas']['QuestionSet']

/** Toàn văn phiên chat, chỉ đọc. Tin dính từ khóa Nhóm 1 có viền đỏ. */
export function ChatTranscript({ messages }: { messages: Message[] }) {
  if (messages.length === 0) return <p className="text-muted-foreground">Phiên chưa có tin nhắn.</p>
  return (
    <div
      role="region"
      aria-label="Toàn văn phiên chat"
      tabIndex={0}
      className="grid max-h-[70dvh] gap-3 overflow-y-auto rounded-xl border bg-muted/30 p-4"
    >
      {messages.map((message) => (
        <MessageBubble
          key={message.id}
          mine={message.sender === 'EMPLOYEE'}
          author={message.sender === 'EMPLOYEE' ? 'Nhân viên' : 'Trợ lý AI'}
          flagged={message.triggeredSos}
        >
          {message.content}
        </MessageBubble>
      ))}
    </div>
  )
}

/** Câu mở của bài tự đánh giá kèm câu hỏi; câu bỏ qua không có trong dữ liệu. */
export function OpenAnswers({ answers, questionSet }: { answers: OpenAnswer[]; questionSet: QuestionSetId }) {
  return (
    <ol className="grid gap-3">
      {questionsOf(questionSet).open.map((question, index) => {
        const position = index + 1
        const answer = answers.find((item) => item.position === position)
        return (
          <li key={position} className="grid gap-1">
            <span className="font-semibold">
              {position === 3 ? 'Chia sẻ bổ sung' : `Câu mở ${position}`}. {question}
            </span>
            {answer ? (
              <MessageBubble mine={false} author="Nhân viên" flagged={answer.triggeredSos}>
                {answer.answer}
              </MessageBubble>
            ) : (
              <span className="text-muted-foreground">Nhân viên bỏ qua câu này.</span>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/** Tóm tắt tín hiệu của AI luôn kèm câu miễn trừ (FR-PSY-02). */
export function AiSummary({ summary }: { summary: string | null }) {
  return (
    <section aria-labelledby="ai-summary-title" className="grid gap-1 rounded-xl border bg-card p-4">
      <h2 id="ai-summary-title" className="font-semibold">
        AI Signal Summary
      </h2>
      <p className="whitespace-pre-wrap">{summary ?? 'Chưa có tóm tắt (AI chưa sinh xong hoặc gặp lỗi).'}</p>
      <p className="text-sm text-muted-foreground">Chỉ mang tính tham khảo, không phải kết luận chuyên môn.</p>
    </section>
  )
}
