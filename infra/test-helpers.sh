# Hàm dùng chung cho smoke-test.sh, chaos-test.sh và render/check-staging.sh. Nạp bằng `source`.
# Mỗi lần chạy tạo thêm tài khoản và phòng ban, nên chỉ dùng với môi trường thử.
# BASE_URL đổi máy cần thử (mặc định Docker Compose trên máy này).

base="${BASE_URL:-http://localhost:${HTTP_PORT:-8080}}"
base="${base%/}"
api="$base/api/v1"
mailpit="http://localhost:${MAILPIT_PORT:-8025}/api/v1"
email="test-$RANDOM@congty.vn"
password="mat-khau-chay-thu-$RANDOM"

post() {
  local body
  body=$(curl --fail-with-body -sS "$api$1" -H 'Content-Type: application/json' -d "$2") || {
    echo "POST $1: $body" >&2
    return 1
  }
}

origin="${PUBLIC_BASE_URL:-$base}"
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

# status JAR METHOD PATH [BODY]: chỉ in mã HTTP, dùng khi mong đợi bị từ chối.
status() {
  local jar=$1 method=$2 path=$3 body=${4:-} csrf
  csrf=$(awk '$6=="ww_csrf"{print $7}' "$jar" 2>/dev/null || true)
  curl -sS -o /dev/null -w '%{http_code}' -X "$method" "$api$path" -b "$jar" -c "$jar" \
    -H "Origin: $origin" -H 'Content-Type: application/json' \
    -H "X-CSRF-Token: $csrf" -H "Idempotency-Key: $(key)" ${body:+-d "$body"}
}

# day N: ngày cách hôm nay N ngày (N có dấu, ví dụ +2), chạy được với cả date của GNU và BSD.
day() { date -u -d "$1 days" +%F 2>/dev/null || date -u -v"$1d" +%F; }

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

# Tạo Quản trị đầu tiên, kích hoạt, rồi đăng nhập vào phiên $work/admin.
create_admin() {
  local output code
  output=$(docker compose exec -T api python -m app.cli create-admin --email "$email" --full-name "Chạy Thử")
  code=$(grep -oE 'WW-[A-Z0-9]+' <<<"$output" | head -n 1)
  post /auth/activate "{\"email\":\"$email\",\"inviteCode\":\"$code\",\"password\":\"$password\",\"consentAccepted\":true,\"consentVersion\":\"v1\"}"
  call "$work/admin" POST /auth/login "{\"email\":\"$email\",\"password\":\"$password\",\"portalRole\":\"ADMIN\"}" >/dev/null
}

# new_team TÊN: một phòng ban, hai Tâm lý viên, một nhân viên. Phiên nằm ở $work/TÊN-psy1,
# $work/TÊN-psy2, $work/TÊN-emp; địa chỉ Tâm lý viên chính ở biến psy1, id ở psy1_id và emp_id.
new_team() {
  local name=$1 department psy2_id
  department=$(id_of <<<"$(call "$work/admin" POST /admin/departments "{\"code\":\"T$RANDOM$RANDOM\",\"name\":\"Phòng chạy thử $name\"}")")
  psy1="$name-psy1-$RANDOM@congty.vn"
  psy1_id=$(new_account "$work/$name-psy1" PSYCHOLOGIST "$psy1")
  psy2_id=$(new_account "$work/$name-psy2" PSYCHOLOGIST "$name-psy2-$RANDOM@congty.vn")
  emp_id=$(new_account "$work/$name-emp" EMPLOYEE "$name-emp-$RANDOM@congty.vn" \
    ",\"departmentId\":\"$department\",\"primaryPsychologistId\":\"$psy1_id\",\"backupPsychologistId\":\"$psy2_id\"")
}

# Số email đã gửi tới Tâm lý viên chính của nhóm vừa tạo.
mail_count() { curl -sS "$mailpit/search?query=to:$psy1" | grep -oE '"messages_count":[0-9]+' | cut -d: -f2; }
