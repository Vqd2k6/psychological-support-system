#!/usr/bin/env bash
# Thử hỏng giữa lúc có ca SOS trên Docker Compose. Chạy tay, không chạy trong CI, mất khoảng 5 phút.
# Cần stack chạy với AI giả xác nhận chậm hơn hạn 10 giây:
#   AI_BACKEND=fake FAKE_AI_DELAY=60 docker compose up -d --build
#   1. tắt worker: email khẩn nằm chờ trong outbox; bật lại thì được gửi;
#   2. tắt Redis: API trả 503 nhanh, không treo; đường dây nóng công khai vẫn đọc được;
#      bật lại thì phiên đăng nhập cũ dùng tiếp;
#   3. kill API khi AI đang xác nhận: tác vụ quét mỗi phút chốt ca sau 30 giây và gửi đi.
# Mỗi lần chạy tạo thêm tài khoản và phòng ban, nên chỉ dùng với môi trường thử.
set -euo pipefail
cd "$(dirname "$0")"
source ./test-helpers.sh

fail() {
  echo "LỖI: $*" >&2
  exit 1
}

sql() { docker compose exec -T postgres psql -U postgres -d workwell -tAc "$1"; }

# wait_for GIÂY LỆNH...: chạy lệnh mỗi giây tới khi thành công; hết giờ thì trả lỗi.
wait_for() {
  local seconds=$1
  shift
  for _ in $(seq "$seconds"); do
    "$@" >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

api_up() { curl -sf -o /dev/null "$api/public/sos-hotlines"; }
mail_arrived() { [ "$(mail_count)" -gt "$1" ]; }

# Nhân viên của nhóm TÊN mở phiên mới (sos_session TÊN), rồi nhắn từ khóa Nhóm 1 (sos_message TÊN PHIÊN).
sos_session() { id_of <<<"$(call "$work/$1-emp" POST /chat/sessions)"; }
sos_message() { call "$work/$1-emp" POST "/chat/sessions/$2/messages" '{"content":"Mình muốn tự tử"}'; }
state_of() { sql "SELECT state || ' ' || coalesce(ai_risk_level, '-') FROM sos_escalations WHERE session_id = '$1'"; }

echo "Chuẩn bị: Quản trị đầu tiên"
wait_for 60 api_up || fail "API chưa chạy"
create_admin

echo
echo "1. Tắt worker giữa lúc có ca"
new_team worker
before=$(mail_count)
docker compose stop worker
session=$(sos_session worker)
sos_message worker "$session" >/dev/null
echo "   Ca: $(state_of "$session")"
sleep 15
mail_arrived "$before" && fail "email gửi đi khi worker đang tắt"
pending=$(sql "SELECT count(*) FROM email_outbox WHERE status = 'PENDING' AND priority > 0")
[ "$pending" -gt 0 ] || fail "không có email khẩn chờ trong outbox"
echo "   Worker tắt: không gửi, $pending email khẩn chờ trong outbox"
docker compose start worker
started=$SECONDS
wait_for 120 mail_arrived "$before" || fail "bật worker 2 phút vẫn chưa gửi email khẩn"
echo "   Bật lại: email khẩn tới sau $((SECONDS - started)) giây"

echo
echo "2. Tắt Redis"
new_team redis
docker compose stop redis
for path in /chat/sessions /me; do
  status=$(curl -s -o /dev/null -w '%{http_code} %{time_total}' -m 30 "$api$path" \
    -b "$work/redis-emp" -H "Origin: $origin")
  echo "   GET $path khi Redis tắt: HTTP ${status% *}, ${status#* } giây"
  [ "${status% *}" = 503 ] || fail "mong đợi 503"
  awk -v t="${status#* }" 'BEGIN { exit !(t < 10) }' || fail "phản hồi quá 10 giây"
done
hotlines=$(curl -s -o /dev/null -w '%{http_code}' -m 30 "$api/public/sos-hotlines")
echo "   GET /public/sos-hotlines khi Redis tắt: HTTP $hotlines"
[ "$hotlines" = 200 ] || fail "đường dây nóng công khai phải đọc được khi Redis tắt"
docker compose start redis
wait_for 60 curl -sf -o /dev/null "$api/chat/sessions" -b "$work/redis-emp" -H "Origin: $origin" \
  || fail "bật Redis 1 phút mà phiên đăng nhập cũ vẫn chưa dùng được"
echo "   Bật lại: phiên đăng nhập cũ dùng tiếp"

echo
echo "3. Kill API khi AI đang xác nhận (AI giả chờ ${FAKE_AI_DELAY:-?} giây)"
new_team kill
before=$(mail_count)
session=$(sos_session kill)
(sos_message kill "$session" >/dev/null 2>&1 || true) &
sleep 3
docker compose kill api
wait || true
state=$(state_of "$session")
echo "   Sau khi kill: $state"
[ "${state%% *}" = PENDING_AI_CONFIRM ] || fail "ca phải còn chờ AI xác nhận (hãy đặt FAKE_AI_DELAY=60)"
docker compose start api
started=$SECONDS
wait_for 60 api_up || fail "API không lên lại"
wait_for 150 mail_arrived "$before" || fail "2 phút rưỡi sau khi kill API vẫn chưa có email khẩn"
echo "   Email khẩn tới sau $((SECONDS - started)) giây; ca: $(state_of "$session")"

echo
echo "Đạt"
