#!/usr/bin/env bash
# Thử nhanh hệ thống đang chạy bằng Docker Compose (AI_BACKEND=fake):
#   1. kích hoạt, đăng nhập, nhận email đặt lại mật khẩu (beat, worker, Redis, PostgreSQL, SMTP);
#   2. luồng an toàn: nhân viên chat có từ khóa Nhóm 1 -> Tâm lý viên nhận email khẩn trong 10 giây
#      -> tiếp nhận -> kết luận; chữ trả lời hiện qua Nginx dưới dạng SSE.
# Mỗi lần chạy tạo thêm tài khoản và phòng ban, nên chỉ dùng với môi trường thử.
set -euo pipefail
cd "$(dirname "$0")"
source ./test-helpers.sh

echo "Đọc đường dây nóng"
curl --fail-with-body -sS -o /dev/null --retry 10 --retry-all-errors --retry-delay 1 \
  "$api/public/sos-hotlines"

echo "Tạo Quản trị đầu tiên, kích hoạt và đăng nhập"
create_admin

echo "Chờ email đặt lại mật khẩu (worker gửi mỗi phút)"
post /auth/forgot-password "{\"email\":\"$email\"}"
for _ in $(seq 60); do
  if curl -sS "$mailpit/messages" | grep -q "$email"; then
    break
  fi
  sleep 2
done
curl -sS "$mailpit/messages" | grep -q "$email" || {
  echo "Không nhận được email sau 2 phút" >&2
  exit 1
}

# ---- Luồng an toàn ----

echo "Dựng phòng ban, hai Tâm lý viên và một nhân viên"
new_team smoke

echo "Chat thường: chữ trả lời hiện dần qua Nginx"
session=$(id_of <<<"$(call "$work/smoke-emp" POST /chat/sessions)")
reply=$(call "$work/smoke-emp" POST "/chat/sessions/$session/messages" '{"content":"Dạo này mình hơi mệt vì deadline."}')
grep -q 'event: message_delta' <<<"$reply" && grep -q 'event: message_done' <<<"$reply" || {
  echo "Luồng SSE không đúng: $reply" >&2
  exit 1
}

echo "Nhân viên nhắn từ khóa Nhóm 1 -> Tâm lý viên chính nhận email khẩn trong 10 giây"
mails_before=$(mail_count)
session=$(id_of <<<"$(call "$work/smoke-emp" POST /chat/sessions)")
reply=$(call "$work/smoke-emp" POST "/chat/sessions/$session/messages" '{"content":"Mình muốn tự tử"}')
grep -q 'event: sos_triggered' <<<"$reply" && grep -q '"state": *"SOS_ESCALATED"' <<<"$reply" || {
  echo "Không thấy sos_triggered và sos_confirmation_result: $reply" >&2
  exit 1
}
for _ in $(seq 10); do
  [ "$(mail_count)" -gt "$mails_before" ] && break
  sleep 1
done
[ "$(mail_count)" -gt "$mails_before" ] || {
  echo "Không có email khẩn tới Tâm lý viên sau 10 giây" >&2
  exit 1
}
# Hộp thư công ty có thể bị người khác xem: email khẩn không được nêu tên nhân viên.
latest=$(curl -sS "$mailpit/search?query=to:$psy1" | grep -oE '"ID":"[^"]+"' | head -n 1 | cut -d'"' -f4)
if curl -sS "$mailpit/message/$latest" | grep -q "Chạy Thử EMPLOYEE"; then
  echo "Email khẩn chứa tên nhân viên" >&2
  exit 1
fi

echo "Tâm lý viên tiếp nhận rồi kết luận"
case_id=$(id_of <<<"$(call "$work/smoke-psy1" GET /psychologist/sos-escalations)")
call "$work/smoke-psy1" POST "/psychologist/sos-escalations/$case_id/accept" >/dev/null
call "$work/smoke-psy1" PUT "/psychologist/sos-escalations/$case_id/outcome" '{"outcome":"CONFIRMED_RISK"}' >/dev/null
echo "Đạt"
