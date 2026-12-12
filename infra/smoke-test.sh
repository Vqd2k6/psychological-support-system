#!/usr/bin/env bash
# Thử nhanh hệ thống đang chạy bằng Docker Compose: kích hoạt, đăng nhập, và nhận được email.
# Email chỉ tới khi beat, worker, Redis, PostgreSQL và SMTP cùng hoạt động.
# Mỗi lần chạy tạo thêm một tài khoản Quản trị, nên chỉ dùng với môi trường thử.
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
    echo "Đạt"
    exit 0
  fi
  sleep 2
done
echo "Không nhận được email sau 2 phút" >&2
exit 1
