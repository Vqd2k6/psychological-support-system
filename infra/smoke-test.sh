#!/usr/bin/env bash
# Thử nhanh hệ thống đang chạy bằng Docker Compose (AI_BACKEND=fake):
#   1. kích hoạt, đăng nhập, nhận email đặt lại mật khẩu (beat, worker, Redis, PostgreSQL, SMTP);
#   2. luồng an toàn: nhân viên chat có từ khóa Nhóm 1 -> Tâm lý viên nhận email khẩn trong 10 giây
#      -> tiếp nhận -> kết luận; chữ trả lời hiện qua Nginx dưới dạng SSE.
# Mỗi lần chạy tạo thêm tài khoản và phòng ban, nên chỉ dùng với môi trường thử.
set -euo pipefail
cd "$(dirname "$0")"

api="http://localhost:${HTTP_PORT:-8080}/api/v1"
mailpit="http://localhost:${MAILPIT_PORT:-8025}/api/v1"
email="smoke-$RANDOM@congty.vn"
password="mat-khau-chay-thu-$RANDOM"

post() {
  local body
  body=$(curl --fail-with-body -sS "$api$1" -H 'Content-Type: application/json' -d "$2") || {
    echo "POST $1: $body" >&2
    return 1
  }
}

echo "Đọc đường dây nóng"
curl --fail-with-body -sS -o /dev/null --retry 10 --retry-all-errors --retry-delay 1 \
  "$api/public/sos-hotlines"

echo "Tạo Quản trị đầu tiên"
output=$(docker compose exec -T api python -m app.cli create-admin --email "$email" --full-name "Chạy Thử")
code=$(grep -oE 'WW-[A-Z0-9]+' <<<"$output" | head -n 1)

echo "Kích hoạt và đăng nhập"
post /auth/activate "{\"email\":\"$email\",\"inviteCode\":\"$code\",\"password\":\"$password\",\"consentAccepted\":true,\"consentVersion\":\"v1\"}"
post /auth/login "{\"email\":\"$email\",\"password\":\"$password\",\"portalRole\":\"ADMIN\"}"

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

origin="${PUBLIC_BASE_URL:-http://localhost:${HTTP_PORT:-8080}}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
key() { uuidgen | tr 'A-Z' 'a-z'; }

# call JAR METHOD PATH [BODY]: gọi API bằng phiên trong JAR, tự gắn Origin, CSRF, Idempotency-Key.
call() {
  local jar=$1 method=$2 path=$3 body=${4:-} csrf out
  csrf=$(awk '$6=="ww_csrf"{print $7}' "$jar" 2>/dev/null || true)
  out=$(curl --fail-with-body -sS -N -X "$method" "$api$path" -b "$jar" -c "$jar" \
    -H "Origin: $origin" -H 'Content-Type: application/json' \
    -H "X-CSRF-Token: $csrf" -H "Idempotency-Key: $(key)" ${body:+-d "$body"}) || {
    echo "$method $path: $out" >&2
    return 1
  }
  printf '%s' "$out"
}

# Phản hồi tạo mới đi qua lớp idempotency nên có khoảng trắng sau dấu hai chấm.
id_of() { grep -oE '"id": *"[0-9a-f-]{36}"' | head -n 1 | cut -d'"' -f4; }

# Mã mời nằm trong email gửi tới $1 (API không bao giờ trả mã).
invite_code() {
  local address=$1 message
  for _ in $(seq 30); do
    message=$(curl -sS "$mailpit/search?query=to:$address" | grep -oE '"ID":"[^"]+"' | head -n 1 | cut -d'"' -f4)
    if [ -n "$message" ]; then
      curl -sS "$mailpit/message/$message" | grep -oE 'WW-[A-Z0-9]+' | head -n 1
      return 0
    fi
    sleep 1
  done
  echo "Không thấy mã mời gửi tới $address" >&2
  return 1
}

# new_account JAR ROLE EMAIL JSON-THÊM: tạo, mời, kích hoạt rồi đăng nhập; in ra id.
new_account() {
  local jar=$1 role=$2 address=$3 extra=${4:-} created user code
  created=$(call "$work/admin" POST /admin/users "{\"fullName\":\"Chạy Thử $role\",\"email\":\"$address\",\"role\":\"$role\"$extra}")
  user=$(id_of <<<"$created")
  call "$work/admin" POST "/admin/users/$user/invitations" '{}' >/dev/null
  code=$(invite_code "$address")
  post /auth/activate "{\"email\":\"$address\",\"inviteCode\":\"$code\",\"password\":\"$password\",\"consentAccepted\":true,\"consentVersion\":\"v1\"}"
  call "$jar" POST /auth/login "{\"email\":\"$address\",\"password\":\"$password\",\"portalRole\":\"$role\"}" >/dev/null
  echo "$user"
}

echo "Dựng phòng ban, hai Tâm lý viên và một nhân viên"
call "$work/admin" POST /auth/login "{\"email\":\"$email\",\"password\":\"$password\",\"portalRole\":\"ADMIN\"}" >/dev/null
department=$(id_of <<<"$(call "$work/admin" POST /admin/departments "{\"code\":\"SMOKE$RANDOM\",\"name\":\"Phòng chạy thử\"}")")
psy1="smoke-psy1-$RANDOM@congty.vn"
psy2="smoke-psy2-$RANDOM@congty.vn"
emp="smoke-emp-$RANDOM@congty.vn"
psy1_id=$(new_account "$work/psy1" PSYCHOLOGIST "$psy1")
psy2_id=$(new_account "$work/psy2" PSYCHOLOGIST "$psy2")
new_account "$work/emp" EMPLOYEE "$emp" \
  ",\"departmentId\":\"$department\",\"primaryPsychologistId\":\"$psy1_id\",\"backupPsychologistId\":\"$psy2_id\"" >/dev/null

echo "Chat thường: chữ trả lời hiện dần qua Nginx"
session=$(id_of <<<"$(call "$work/emp" POST /chat/sessions)")
reply=$(call "$work/emp" POST "/chat/sessions/$session/messages" '{"content":"Dạo này mình hơi mệt vì deadline."}')
grep -q 'event: message_delta' <<<"$reply" && grep -q 'event: message_done' <<<"$reply" || {
  echo "Luồng SSE không đúng: $reply" >&2
  exit 1
}

echo "Nhân viên nhắn từ khóa Nhóm 1 -> Tâm lý viên chính nhận email khẩn trong 10 giây"
psy_mail() { curl -sS "$mailpit/search?query=to:$psy1"; }
mail_count() { psy_mail | grep -oE '"messages_count":[0-9]+' | cut -d: -f2; }
mails_before=$(mail_count)
session=$(id_of <<<"$(call "$work/emp" POST /chat/sessions)")
reply=$(call "$work/emp" POST "/chat/sessions/$session/messages" '{"content":"Mình muốn tự tử"}')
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
latest=$(psy_mail | grep -oE '"ID":"[^"]+"' | head -n 1 | cut -d'"' -f4)
if curl -sS "$mailpit/message/$latest" | grep -q "Chạy Thử EMPLOYEE"; then
  echo "Email khẩn chứa tên nhân viên" >&2
  exit 1
fi

echo "Tâm lý viên tiếp nhận rồi kết luận"
case_id=$(id_of <<<"$(call "$work/psy1" GET /psychologist/sos-escalations)")
call "$work/psy1" POST "/psychologist/sos-escalations/$case_id/accept" >/dev/null
call "$work/psy1" PUT "/psychologist/sos-escalations/$case_id/outcome" '{"outcome":"CONFIRMED_RISK"}' >/dev/null
echo "Đạt"
