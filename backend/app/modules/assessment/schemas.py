from typing import Annotated, Literal
from uuid import UUID

from pydantic import BeforeValidator, Field
from pydantic.json_schema import SkipJsonSchema

from app.core.schemas import RequestModel, ResponseModel, UtcDatetime
from app.modules.safety.public import SosBlock


def _strip(value: object) -> object:
    return value.strip() if isinstance(value, str) else value


def _blank_to_none(value: object) -> object:
    value = _strip(value)
    return None if value == "" else value


MAX_ANSWER = 2000
Answer = Annotated[str, BeforeValidator(_strip), Field(min_length=1, max_length=MAX_ANSWER)]
# Câu mở có thể bỏ qua (BR-02): null hoặc chuỗi trống là không trả lời.
OptionalAnswer = Annotated[
    Annotated[str, Field(max_length=MAX_ANSWER)] | None, BeforeValidator(_blank_to_none)
]
# 0-4: năm mức Likert, 5: chưa đủ thông tin hoặc không áp dụng, 6: chưa sẵn sàng trả lời.
NOT_READY = 6
Choice = Annotated[int, Field(ge=0, le=6)]


# Bộ câu hỏi đang dùng (D53). Đổi câu, thứ tự hay phương án thì tăng số, không sửa bộ cũ.
QUESTION_SET = 2
# 2 câu mở đầu bài và câu chia sẻ bổ sung ở cuối.
OPEN_QUESTIONS = 3


class OpenAnswerRequest(RequestModel):
    answer: Answer


class OpenAnswerResult(ResponseModel):
    sos_triggered: bool
    sos: SosBlock | SkipJsonSchema[None] = None


class SubmitAssessment(RequestModel):
    # Bắt buộc, để tab mở từ bản cũ không nộp nhầm câu trả lời của bộ câu cũ.
    question_set: Literal[2]
    open_answers: Annotated[
        list[OptionalAnswer], Field(min_length=OPEN_QUESTIONS, max_length=OPEN_QUESTIONS)
    ]
    quiz_choices: Annotated[list[Choice], Field(min_length=12, max_length=12)]


class AssessmentCreated(ResponseModel):
    id: UUID
    case_id: UUID
    submitted_at: UtcDatetime
    sos_triggered: bool
