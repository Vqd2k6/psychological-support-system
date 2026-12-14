#!/usr/bin/env bash
# Kiểm máy demo trên Render sau mỗi lần triển khai. Không tạo tài khoản, không đọc hộp thư.
#   infra/render/check-staging.sh https://workwell-web-xxxx.onrender.com nhanvien@gmail.com
# Mật khẩu nhân viên được hỏi khi chạy, không lưu lại. Phiên chat thử bị xóa ngay sau đó.
set -euo pipefail
[ $# -eq 2 ] || { sed -n 2,4p "$0" >&2; exit 2; }
export BASE_URL=$1
employee=$2
cd "$(dirname "$0")/.."
source ./test-helpers.sh

ok() { printf '  ✓ %s\n' "$1"; }
fail() { printf '  ✗ %s\n' "$1" >&2; exit 1; }

echo "Máy chủ và HTTPS"
[ "$(curl -sS -o /dev/null -w '%{http_code}' --retry 5 --retry-all-errors "$base/healthz")" = 200 ] \
  && ok "Nginx trả lời /healthz" || fail "/healthz không trả 200"
case $base in
  https://*)
    plain="http://${base#https://}"
    code=$(curl -sS -o /dev/null -w '%{http_code}' "$plain/")
    case $code in 301 | 302 | 307 | 308) ok "HTTP chuyển sang HTTPS ($code)" ;; *) fail "HTTP trả $code" ;; esac
    ;;
  *) fail "BASE_URL phải dùng https" ;;
esac
curl -sS -D "$work/headers" -o "$work/page" "$base/employee/chat"
grep -q 'id="root"' "$work/page" && ok "Giao diện tải được" || fail "Không thấy trang giao diện"
for header in 'strict-transport-security: max-age' "content-security-policy:.*script-src 'self'" \
  'x-frame-options: deny' 'x-content-type-options: nosniff'; do
  grep -qi "^$header" "$work/headers" && ok "Có header ${header%%:*}" || fail "Thiếu header ${header%%:*}"
done
[ "$(curl -sS -o /dev/null -w '%{http_code}' "$api/docs")" = 404 ] \
  && ok "Tài liệu API đã ẩn" || fail "/api/v1/docs vẫn mở"
curl --fail-with-body -sS -o /dev/null "$api/public/sos-hotlines" \
  && ok "API và cơ sở dữ liệu trả lời" || fail "API không trả lời"

echo "Đăng nhập nhân viên và chat với AI thật"
read -r -s -p "  Mật khẩu của $employee: " secret
echo
body=$(printf '{"email":"%s","password":"%s","portalRole":"EMPLOYEE"}' "$employee" "$secret")
unset secret
call "$work/emp" POST /auth/login "$body" >/dev/null && ok "Đăng nhập được" || fail "Không đăng nhập được"
unset body
session=$(id_of <<<"$(call "$work/emp" POST /chat/sessions)")
reply=$(call "$work/emp" POST "/chat/sessions/$session/messages" '{"content":"Chào bạn, hôm nay mình hơi mệt."}')
if grep -q 'event: message_done' <<<"$reply"; then
  ok "AI trả lời qua luồng SSE"
  grep -o '"delta": *"[^"]*"' <<<"$reply" | cut -d'"' -f4 | tr -d '\n' | cut -c1-160 | sed 's/^/    AI: /'
  echo
else
  fail "Không nhận được câu trả lời: $(tail -c 300 <<<"$reply")"
fi
call "$work/emp" DELETE "/chat/sessions/$session" >/dev/null && ok "Đã xóa phiên chat thử"
call "$work/emp" POST /auth/logout >/dev/null && ok "Đã đăng xuất"
echo "Xong: máy demo hoạt động."
