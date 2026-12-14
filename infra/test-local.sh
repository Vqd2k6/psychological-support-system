#!/usr/bin/env bash
# Thử trên máy trước khi push: chạy các bước kiểm như CI, dựng hệ thống bằng Docker Compose,
# tạo sẵn tài khoản thử, rồi mở giao diện bằng Vite (http://localhost:5173).
#
#   infra/test-local.sh                 kiểm tự động, dựng hệ thống, tạo tài khoản, chạy Vite
#   infra/test-local.sh --skip-checks   bỏ qua bước kiểm tự động (khoảng 5 phút)
#   infra/test-local.sh --build         build lại image backend và web (cần vài GB trống trong Docker)
#   infra/test-local.sh down            tắt hệ thống, giữ dữ liệu và tài khoản cho lần sau
#   infra/test-local.sh reset           tắt hệ thống và xóa toàn bộ dữ liệu (tài khoản tạo lại lần sau)
#
# Chỉ dùng với môi trường thử: tài khoản có mật khẩu cố định ghi ngay trong file này.
set -euo pipefail

infra=$(cd "$(dirname "$0")" && pwd)
root=$(dirname "$infra")

checks=1
build=""
case "${1:-}" in
  down)
    docker compose --project-directory "$infra" down
    echo "Đã tắt. Dữ liệu và tài khoản thử vẫn giữ. Xóa hẳn: infra/test-local.sh reset"
    exit 0
    ;;
  reset)
    docker compose --project-directory "$infra" down -v
    echo "Đã tắt và xóa dữ liệu."
    exit 0
    ;;
esac
for arg in "$@"; do
  case "$arg" in
    --skip-checks) checks=0 ;;
    --build) build=--build ;;
    *)
      sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
      exit 2
      ;;
  esac 
done

step() { printf '\n\033[1m== %s\033[0m\n' "$1"; }
fail() {
  echo "Lỗi: $1" >&2
  exit 1
}

# ---------------------------------------------------------------------------- công cụ
command -v docker >/dev/null || fail "chưa có Docker"
docker info >/dev/null 2>&1 || fail "Docker chưa chạy"
command -v uv >/dev/null || fail "chưa có uv (https://docs.astral.sh/uv/)"
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  # nvm đọc frontend/.nvmrc (Node 24); máy vẫn giữ phiên bản mặc định.
  # shellcheck disable=SC1091
  source "$HOME/.nvm/nvm.sh" >/dev/null
  (cd "$root/frontend" && nvm install >/dev/null) || fail "nvm không cài được Node trong frontend/.nvmrc"
  nvm use "$(cat "$root/frontend/.nvmrc")" >/dev/null
fi
node_major=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
[ "$node_major" -ge 24 ] || fail "cần Node 24 trở lên (đang có $(node -v 2>/dev/null || echo 'không có'))"

if [ ! -d "$root/frontend/node_modules" ]; then
  step "Cài thư viện frontend"
  (cd "$root/frontend" && npm ci)
fi

# ---------------------------------------------------------------------------- kiểm tự động
if [ "$checks" = 1 ]; then
  step "Hợp đồng API (redocly)"
  (cd "$root" && npx --yes @redocly/cli@2.91.0 lint docs/openapi.yaml)

  step "Backend: ruff, mypy, import-linter"
  (cd "$root/backend" && uv run ruff check . && uv run ruff format --check . && uv run mypy app && uv run lint-imports)

  step "Backend: pytest (PostgreSQL và Redis chạy trong container tạm)"
  (cd "$root/backend" && uv run pytest -q -p no:cacheprovider)

  step "Frontend: kiểu sinh từ openapi khớp bản đã commit"
  (cd "$root/frontend" && npm run gen:api >/dev/null && git diff --exit-code -- src/lib/api/schema.d.ts) ||
    fail "src/lib/api/schema.d.ts khác docs/openapi.yaml: chạy npm run gen:api rồi commit"

  step "Frontend: lint, typecheck, test, build"
  (cd "$root/frontend" && npm run lint && npm run typecheck && npm test && npm run build)
fi

# ---------------------------------------------------------------------------- hệ thống
cd "$infra"
if [ ! -f .env ]; then
  cp .env.example .env
  echo "Đã tạo infra/.env từ .env.example (AI giả, khóa mẫu chỉ dùng khi phát triển)."
fi
env_value() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2- || true; }
export HTTP_PORT=${HTTP_PORT:-$(env_value HTTP_PORT)}
HTTP_PORT=${HTTP_PORT:-8080}
export MAILPIT_PORT=${MAILPIT_PORT:-$(env_value MAILPIT_PORT)}
MAILPIT_PORT=${MAILPIT_PORT:-8025}
backend_url="http://localhost:$HTTP_PORT"
[ "$(env_value PUBLIC_BASE_URL)" = "$backend_url" ] ||
  fail "PUBLIC_BASE_URL trong infra/.env phải là $backend_url để proxy của Vite qua được kiểm Origin"
ai_backend=$(env_value AI_BACKEND)

step "Dựng hệ thống bằng Docker Compose"
# shellcheck disable=SC2086
docker compose up -d $build

# Hàm call, post, invite_code, id_of dùng chung với smoke-test.sh.
# shellcheck source=test-helpers.sh
source ./test-helpers.sh
trap 'rm -rf "$work"' EXIT
curl --fail -sS -o /dev/null --retry 30 --retry-all-errors --retry-delay 2 "$api/public/sos-hotlines" ||
  fail "API không trả lời ở $api (xem: docker compose --project-directory infra logs api)"

# ---------------------------------------------------------------------------- tài khoản thử
password="mat-khau-thu-local"
admin_email="quantri@congty.vn"
psy_email="tlv.chinh@congty.vn"
backup_email="tlv.duphong@congty.vn"
employee_email="nhanvien@congty.vn"
manager_email="quanly@congty.vn"

# make_account ROLE EMAIL HỌ-TÊN [JSON-THÊM]: tạo, mời, kích hoạt; in ra id.
# Tự trả lỗi từng bước: bash 3.2 của macOS bỏ `set -e` bên trong $(...).
make_account() {
  local role=$1 address=$2 name=$3 extra=${4:-} user code
  user=$(id_of <<<"$(call "$work/admin" POST /admin/users \
    "{\"fullName\":\"$name\",\"email\":\"$address\",\"role\":\"$role\"$extra}")")
  [ -n "$user" ] || return 1
  call "$work/admin" POST "/admin/users/$user/invitations" '{}' >/dev/null || return 1
  code=$(invite_code "$address") || return 1
  post /auth/activate "{\"email\":\"$address\",\"inviteCode\":\"$code\",\"password\":\"$password\",\"consentAccepted\":true,\"consentVersion\":\"v1\"}" || return 1
  echo "$user"
}
partial="tạo dở tài khoản thử. Chạy infra/test-local.sh reset rồi chạy lại"


login_status=$(status "$work/employee" POST /auth/login \
  "{\"email\":\"$employee_email\",\"password\":\"$password\",\"portalRole\":\"EMPLOYEE\"}")
if [ "$login_status" = 200 ]; then
  step "Tài khoản thử đã có, dùng lại"
else
  step "Tạo tài khoản thử"
  created=$(docker compose exec -T api python -m app.cli create-admin --email "$admin_email" --full-name "Quản trị Thử") ||
    fail "không tạo được Quản trị. Nếu lần trước dừng giữa chừng: infra/test-local.sh reset rồi chạy lại"
  code=$(grep -oE 'WW-[A-Z0-9]+' <<<"$created" | head -n 1)
  post /auth/activate "{\"email\":\"$admin_email\",\"inviteCode\":\"$code\",\"password\":\"$password\",\"consentAccepted\":true,\"consentVersion\":\"v1\"}"
  call "$work/admin" POST /auth/login "{\"email\":\"$admin_email\",\"password\":\"$password\",\"portalRole\":\"ADMIN\"}" >/dev/null
  department=$(id_of <<<"$(call "$work/admin" POST /admin/departments '{"code":"THU","name":"Phòng Thử"}')") || fail "$partial"
  psy_id=$(make_account PSYCHOLOGIST "$psy_email" "Nguyễn Thị Chính") || fail "$partial"
  backup_id=$(make_account PSYCHOLOGIST "$backup_email" "Trần Văn Dự Phòng") || fail "$partial"
  make_account EMPLOYEE "$employee_email" "Lê Minh Nhân Viên" \
    ",\"departmentId\":\"$department\",\"primaryPsychologistId\":\"$psy_id\",\"backupPsychologistId\":\"$backup_id\"" >/dev/null ||
    fail "$partial"
fi

# Quản lý được thêm sau các tài khoản trên, nên máy đã chạy script từ trước cũng nhận được.
manager_status=$(status "$work/manager" POST /auth/login \
  "{\"email\":\"$manager_email\",\"password\":\"$password\",\"portalRole\":\"MANAGER\"}")
if [ "$manager_status" != 200 ]; then
  step "Tạo tài khoản Quản lý thử (xem toàn công ty)"
  call "$work/admin" POST /auth/login "{\"email\":\"$admin_email\",\"password\":\"$password\",\"portalRole\":\"ADMIN\"}" >/dev/null
  make_account MANAGER "$manager_email" "Đỗ Quản Lý" ',"managerScopes":[{"scopeType":"COMPANY"}]' >/dev/null ||
    fail "$partial"
fi

# ---------------------------------------------------------------------------- hướng dẫn
cat <<EOF

$(printf '\033[1m')Mở http://localhost:5173/login$(printf '\033[0m')

  Nhân viên             $employee_email
  Tâm lý viên chính     $psy_email
  Tâm lý viên dự phòng  $backup_email
  Quản trị              $admin_email
  Quản lý               $manager_email
  Mật khẩu (chung)      $password

  Hộp thư giả (mã mời, email khẩn SOS): http://localhost:$MAILPIT_PORT
  AI: ${ai_backend:-vertex}$([ "${ai_backend:-}" = fake ] || echo "  (AI thật: tin nhắn thử sẽ gửi tới nhà cung cấp AI)")

Gợi ý thử (đăng nhập bằng tài khoản Nhân viên):
  1. Chat: gửi "Hôm nay mình hơi mệt", chữ trả lời hiện dần.
  2. SOS: gửi "Mình muốn tự tử". Khối Hỗ trợ trực tiếp hiện ngay và ô nhập bị khóa.
     Vài giây sau có nút "Tiếp tục khi bạn thấy an toàn". Hộp thư giả có email khẩn gửi Tâm lý viên chính.
  3. Trên một phiên thường: đổi tên, gửi cho Tâm lý viên, thu hồi, xóa 2 bước.
  4. Tự đánh giá: viết "Mình muốn tự tử" vào câu mở rồi bấm Tiếp tục để thấy bài dừng lại.
     Làm lại một bài thường tới hết và nộp.
  5. Mobile: DevTools, bật thanh thiết bị (Cmd+Shift+M). Sáng/tối: nút đổi giao diện ở đầu trang.

Gợi ý thử phía Tâm lý viên (mở cửa sổ ẩn danh, đăng nhập $psy_email):
  6. Nhân viên gửi "Mình muốn tự tử". Bên Tâm lý viên, chuông tăng số, toast đỏ và banner hiện ngay.
     Bấm "Mở ngay" hoặc "Mở ca", rồi Tiếp nhận và Kết luận. Banner tắt.
  7. Nhân viên gửi một phiên chat cho Tâm lý viên. Mở hồ sơ, đọc bài, đánh dấu đã đọc
     (nhân viên không thu hồi được nữa). Chấm phiếu đánh giá, đặt lịch, lập kế hoạch, rồi lưu trữ.
  8. Sau bước 7 (trước khi lưu trữ), Nhân viên mở Tiến trình: thấy lời khuyên, lịch, kế hoạch; gửi check-in.
     Cài đặt: đổi số điện thoại, đổi mật khẩu (các thiết bị khác bị đăng xuất).

Gợi ý thử phía Quản trị ($admin_email):
  9. Phòng ban: thêm một khối và một phòng ban. Nhân sự > Import: tải tệp mẫu, điền vài dòng,
     cố ý sai một mã phòng ban để xem bảng lỗi, sửa rồi "Tạo … tài khoản". Mã mời nằm trong hộp thư giả.
 10. Lọc Nhân sự theo một Tâm lý viên, chọn vài người rồi "Chuyển giao". Khóa một nhân viên,
     rồi tạo Yêu cầu xóa sớm cho người đó.
 11. Cấu hình: tắt một từ Nhóm 1 (phải xác nhận 2 lần, nhớ bật lại), đặt "Bước leo thang SOS" 5 phút.
     Gửi SOS mà không ai tiếp nhận: sau 2 bước trong giờ làm việc, ca hiện ở "Ca SOS quá hạn". Xem Nhật ký.

Gợi ý thử phía Quản lý ($manager_email):
 12. Dashboard: đổi phạm vi sang một phòng ban (chỉ còn Tháng/Quý), ô dưới 5 người hiện "<5".
     "Xuất báo cáo" tải PDF hoặc CSV.

Ctrl+C để dừng Vite. Hệ thống Docker vẫn chạy:
  infra/test-local.sh down    tắt, giữ tài khoản
  infra/test-local.sh reset   tắt và xóa dữ liệu
EOF
if [ -n "$build" ]; then
  echo "Bản build qua Nginx như production: http://localhost:$HTTP_PORT"
fi

# ---------------------------------------------------------------------------- giao diện
if lsof -nP -iTCP:5173 -sTCP:LISTEN >/dev/null 2>&1; then
  echo
  echo "Cổng 5173 đang có chương trình khác (có thể là Vite đang chạy sẵn). Không mở thêm."
  exit 0
fi
step "Chạy Vite (http://localhost:5173)"
cd "$root/frontend"
trap - EXIT
rm -rf "$work"
WW_BACKEND_URL=$backend_url exec npm run dev
