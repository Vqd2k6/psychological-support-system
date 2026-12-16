#!/usr/bin/env bash
# Thử nhanh hệ thống đang chạy bằng Docker Compose (AI_BACKEND=fake):
#   0. Nginx phục vụ giao diện (SPA) và giữ header bảo mật;
#   1. kích hoạt, đăng nhập, nhận email đặt lại mật khẩu (beat, worker, Redis, PostgreSQL, SMTP);
#   2. luồng an toàn: nhân viên chat có từ khóa Nhóm 1 -> Tâm lý viên nhận email khẩn trong 10 giây
#      -> tiếp nhận -> kết luận; chữ trả lời hiện qua Nginx dưới dạng SSE;
#   3. hồ sơ: gửi phiên -> đọc (khóa thu hồi) -> lịch hẹn, kế hoạch, check-in, đánh giá, lưu trữ;
#      Quản lý xem dashboard đã ẩn ô; email gom; thông báo SSE; khu vườn bí mật;
#      Dear Little Me (đồng thuận, tạo ảnh, tải, xóa, không còn khóa trong Redis); xóa sớm.
# Mỗi lần chạy tạo thêm tài khoản và phòng ban, nên chỉ dùng với môi trường thử.
set -euo pipefail
cd "$(dirname "$0")"
source ./test-helpers.sh

echo "Đọc đường dây nóng"
curl --fail-with-body -sS -o /dev/null --retry 10 --retry-all-errors --retry-delay 1 \
  "$api/public/sos-hotlines"

echo "Giao diện: đường dẫn của SPA trả index.html, có CSP, file build cache lâu"
web="$base"
page=$(curl --fail-with-body -sS -D "$work/page.headers" "$web/employee/chat")
grep -q 'id="root"' <<<"$page" || { echo "Không thấy trang giao diện" >&2; exit 1; }
grep -qi "^content-security-policy:.*script-src 'self'" "$work/page.headers" || {
  echo "Trang thiếu CSP" >&2
  exit 1
}
grep -qi '^cache-control: no-cache' "$work/page.headers" || { echo "index.html bị cache" >&2; exit 1; }
asset=$(grep -oE '/assets/[^"]+\.js' <<<"$page" | head -n 1)
curl --fail-with-body -sS -o /dev/null -D "$work/asset.headers" "$web$asset"
grep -qi '^cache-control:.*immutable' "$work/asset.headers" || { echo "File build không cache" >&2; exit 1; }
grep -qi '^x-content-type-options: nosniff' "$work/asset.headers" || {
  echo "File build mất header bảo mật" >&2
  exit 1
}
code=$(curl -sS -o "$work/missing.json" -w '%{http_code}' "$api/khong-co")
if [ "$code" != 404 ] || ! grep -q '"error"' "$work/missing.json"; then
  echo "Đường dẫn API sai phải trả JSON 404, nhận $code" >&2
  exit 1
fi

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

# ---- Hồ sơ tâm lý ----

echo "Nhân viên gửi phiên, Tâm lý viên đọc, rồi thu hồi bị chặn"
new_team care
doctor="$work/care-psy1" worker="$work/care-emp"
session=$(id_of <<<"$(call "$worker" POST /chat/sessions)")
call "$worker" POST "/chat/sessions/$session/messages" '{"content":"Dạo này mình ngủ không ngon."}' >/dev/null
call "$worker" POST "/chat/sessions/$session/submit" '{"consentConfirmed":true}' >/dev/null
case_id=$(id_of <<<"$(call "$doctor" GET /psychologist/cases)")
call "$doctor" GET "/psychologist/cases/$case_id/submissions/$session" >/dev/null
call "$doctor" POST "/psychologist/cases/$case_id/submissions/$session/read" >/dev/null
[ "$(status "$worker" POST "/chat/sessions/$session/retract")" = 409 ] || {
  echo "Thu hồi phiên đã đọc phải bị chặn" >&2
  exit 1
}
call "$doctor" GET '/psychologist/submissions?status=READ' | grep -q "\"id\": *\"$session\"" || {
  echo "Tab Báo cáo & Phiên chat không có phiên vừa đọc" >&2
  exit 1
}

echo "Đặt lịch, lập kế hoạch, check-in, đánh giá rồi lưu trữ"
call "$doctor" PUT "/psychologist/cases/$case_id/appointment" \
  "{\"scheduledAt\":\"$(day +2)T03:00:00Z\",\"details\":\"Phòng 302\"}" >/dev/null
plan=$(id_of <<<"$(call "$doctor" PUT "/psychologist/cases/$case_id/plan" \
  "{\"goal\":\"Ngủ đủ giấc\",\"employeeActions\":\"Đi bộ\",\"specialistSupport\":\"Gặp hằng tuần\",\"reviewDate\":\"$(day +7)\"}")")
call "$worker" POST "/employee/plans/$plan/checkins" '{"progressNote":"Đã đi bộ."}' >/dev/null
progress=$(call "$worker" GET /employee/progress)
grep -q 'privateNotes\|evaluations' <<<"$progress" && {
  echo "Nhân viên thấy dữ liệu chỉ dành cho Tâm lý viên" >&2
  exit 1
}
call "$doctor" POST "/psychologist/cases/$case_id/evaluations" \
  '{"issueCategoryCodes":["WORKLOAD"],"severityLevel":"L2_MILD","progressStatus":"IMPROVING"}' >/dev/null

echo "Email gom đầu ca tới Tâm lý viên"
docker compose exec -T api python -m app.cli run-digest --now >/dev/null
curl -sS "$mailpit/search?query=to:$psy1" | grep -q 'cập nhật mới' || {
  echo "Không thấy email gom gửi tới Tâm lý viên" >&2
  exit 1
}
call "$doctor" POST "/psychologist/cases/$case_id/archive" >/dev/null

echo "Thông báo tức thời qua Nginx"
# Luồng không tự kết thúc: curl cắt sau 3 giây là bình thường.
stream=$(curl -s -N --max-time 3 -b "$doctor" "$api/notifications/stream" || true)
grep -q 'event: unread_count' <<<"$stream" || {
  echo "Luồng thông báo không đúng: $stream" >&2
  exit 1
}

echo "Quản lý xem dashboard: ô ít người được ẩn"
new_account "$work/manager" MANAGER "manager-$RANDOM@congty.vn" \
  ',"managerScopes":[{"scopeType":"COMPANY"}]' >/dev/null
today=$(TZ=Asia/Ho_Chi_Minh date +%F)
from="${today%-*}-01"
to=$(date -d "$from +1 month -1 day" +%F 2>/dev/null || date -j -v+1m -v-1d -f %F "$from" +%F)
filters="periodType=MONTH&from=$from&to=$to&scopeType=COMPANY"
call "$work/manager" GET "/manager/dashboard/overview?$filters" | grep -q '"<5"' || {
  echo "Dashboard không ẩn ô dưới ngưỡng k" >&2
  exit 1
}
for format in CSV PDF; do
  call "$work/manager" POST /manager/dashboard-exports \
    "{\"format\":\"$format\",\"periodType\":\"MONTH\",\"from\":\"$from\",\"to\":\"$to\",\"scopeType\":\"COMPANY\"}" >/dev/null
done
# Kỳ tùy chọn chồng lấn được, nên chỉ có số sử dụng (D49).
custom=$(call "$work/manager" GET "/manager/dashboard/overview?periodType=CUSTOM&from=$from&to=$today&scopeType=COMPANY")
grep -q '"sensitiveRestricted": *true' <<<"$custom" && grep -q '"submittedChatSessions": *null' <<<"$custom" || {
  echo "Kỳ tùy chọn của Công ty vẫn trả số liệu hỗ trợ tâm lý" >&2
  exit 1
}

echo "Thư giãn và trò chơi: chứng chỉ, lượt chơi, câu luận quẻ"
call "$work/smoke-emp" POST /relax/certificates '{"activityType":"BREATH"}' | grep -q '"activityType": *"BREATH"' || {
  echo "Không cấp được chứng chỉ" >&2
  exit 1
}
call "$work/smoke-emp" POST /games/plays '{"game":"FORTUNE"}' >/dev/null
call "$work/smoke-emp" GET /games/fortune/quotes | grep -q '"groupNumber"' || {
  echo "Chưa nạp câu luận quẻ (python -m app.cli seed)" >&2
  exit 1
}

echo "Khu vườn bí mật: trồng, hái, thả tim, đáp, báo cáo; câu Nhóm 1 bị chặn"
garden=/games/secret-garden
flower=$(id_of <<<"$(call "$work/smoke-emp" POST "$garden/flowers" '{"flowerType":"DAISY","content":"Chúc cả nhà một tuần nhẹ nhàng.","x":0.3,"y":0.5}')")
call "$worker" GET "$garden/reef" | grep -q "\"id\": *\"$flower\"" || {
  echo "Hoa vừa trồng không có trên rạn" >&2
  exit 1
}
call "$worker" POST "$garden/flowers/$flower/pick" | grep -q 'Chúc cả nhà một tuần nhẹ nhàng' || {
  echo "Không hái được hoa" >&2
  exit 1
}
if call "$worker" GET "$garden/reef" | grep -q "\"id\": *\"$flower\""; then
  echo "Hoa đã hái vẫn còn trên rạn (D51)" >&2
  exit 1
fi
call "$worker" PUT "$garden/flowers/$flower/heart" | grep -q '"likedByMe": *true' || {
  echo "Không thả tim được" >&2
  exit 1
}
reply=$(id_of <<<"$(call "$worker" POST "$garden/flowers/$flower/replies" '{"content":"Cảm ơn bạn, chúc bạn cũng vậy."}')")
call "$work/smoke-emp" GET "$garden/my-inbox" | grep -q "\"id\": *\"$reply\"" || {
  echo "Hộp thư không có lời đáp" >&2
  exit 1
}
call "$work/smoke-emp" POST "$garden/reports" "{\"targetType\":\"REPLY\",\"targetId\":\"$reply\",\"reason\":\"HARASSMENT\"}" >/dev/null
if call "$work/smoke-emp" GET "$garden/my-inbox" | grep -q "\"id\": *\"$reply\""; then
  echo "Lời đáp bị báo cáo vẫn hiện (D48)" >&2
  exit 1
fi
[ "$(status "$worker" POST "$garden/flowers" '{"flowerType":"TULIP","content":"Mình muốn tự tử","x":0.6,"y":0.5}')" = 422 ] || {
  echo "Câu Nhóm 1 phải bị chặn ở khu vườn" >&2
  exit 1
}
[ "$(status "$worker" POST "$garden/flowers" '{"flowerType":"TULIP","content":"cc","x":0.6,"y":0.5}')" = 422 ] || {
  echo "Từ thô tục phải bị chặn ở khu vườn" >&2
  exit 1
}

echo "Dear Little Me: đồng ý, tạo ảnh (AI giả), tải về, xóa; ảnh không ở lại Redis"
dlm=/games/dear-little-me
# Ảnh PNG 1x1: AI giả không xem nội dung, máy chủ chỉ xét byte đầu tệp.
printf '%s' 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' |
  base64 -d >"$work/face.png"
# upload JAR: gửi ảnh dạng multipart, in thân response và mã HTTP ở dòng cuối.
upload() {
  local csrf
  csrf=$(awk '$6=="ww_csrf"{print $7}' "$1")
  curl -sS -w '\n%{http_code}' -X POST "$api$dlm/images" -b "$1" -c "$1" -H "Origin: $origin" \
    -H "X-CSRF-Token: $csrf" -H "Idempotency-Key: $(key)" -F "image=@$work/face.png;type=image/png"
}
call "$worker" GET "$dlm/quota" | grep -q '"consentRequired": *true' || {
  echo "Chưa đồng ý mà quota không đòi đồng thuận" >&2
  exit 1
}
[ "$(upload "$worker" | tail -n 1)" = 403 ] || {
  echo "Chưa đồng ý mà vẫn nhận ảnh" >&2
  exit 1
}
call "$worker" PUT "$dlm/consent" '{"version":"v1"}' >/dev/null
made=$(upload "$worker")
[ "$(tail -n 1 <<<"$made")" = 201 ] || { echo "Không tạo được ảnh: $made" >&2; exit 1; }
image=$(grep -oE '"imageId": *"[0-9a-f-]{36}"' <<<"$made" | cut -d'"' -f4)
url=$(grep -oE '"imageUrl": *"[^"]+"' <<<"$made" | cut -d'"' -f4)
grep -q '"remainingQuota": *2' <<<"$made" || { echo "Không trừ lượt: $made" >&2; exit 1; }
ttl=$(docker compose exec -T redis redis-cli -n 2 TTL "dlm:$image" | tr -d '\r')
[ "$ttl" -gt 0 ] && [ "$ttl" -le 900 ] || { echo "Ảnh trong Redis không có hạn (TTL $ttl)" >&2; exit 1; }
curl --fail-with-body -sS -o "$work/child.png" -D "$work/child.headers" -b "$worker" "$base$url"
grep -qi '^content-type: image/png' "$work/child.headers" && grep -qi '^cache-control: no-store' "$work/child.headers" || {
  echo "Ảnh tải về sai header" >&2
  exit 1
}
[ "$(head -c 4 "$work/child.png" | od -An -tx1 | tr -d ' \n')" = 89504e47 ] || { echo "Ảnh tải về không phải PNG" >&2; exit 1; }
[ "$(curl -sS -o /dev/null -w '%{http_code}' "$base$url")" = 401 ] || { echo "Ảnh mở được khi không đăng nhập" >&2; exit 1; }
[ "$(status "$worker" DELETE "$dlm/images/$image")" = 204 ] || { echo "Không xóa được ảnh" >&2; exit 1; }
[ "$(curl -sS -o /dev/null -w '%{http_code}' -b "$worker" "$base$url")" = 404 ] || { echo "Ảnh đã xóa vẫn tải được" >&2; exit 1; }
[ "$(docker compose exec -T redis redis-cli -n 2 EXISTS "dlm:$image" | tr -d '\r')" = 0 ] || {
  echo "Ảnh đã xóa vẫn còn trong Redis" >&2
  exit 1
}
[ "$(status "$worker" DELETE "$dlm/consent")" = 204 ] || { echo "Không rút được đồng thuận" >&2; exit 1; }

echo "Người nghỉ việc yêu cầu xóa sớm"
call "$work/admin" POST "/admin/users/$emp_id/deactivate" >/dev/null
request=$(id_of <<<"$(call "$work/admin" POST /admin/erasure-requests \
  "{\"userId\":\"$emp_id\",\"assignedPsychologistId\":\"$psy1_id\"}")")
call "$doctor" POST "/psychologist/erasure-requests/$request/execute" | grep -q '"status": *"COMPLETED"' || {
  echo "Xóa sớm không hoàn tất" >&2
  exit 1
}
echo "Đạt"
