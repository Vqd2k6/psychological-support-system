#!/usr/bin/env bash
# Mô phỏng Render trên máy để thử render.yaml trước khi triển khai (xem sim.compose.yml).
#   infra/render/sim.sh up        dựng và chạy (https://localhost:8082, Mailpit http://localhost:8027)
#   infra/render/sim.sh env       in biến môi trường để chạy smoke-test.sh với bộ mô phỏng
#   infra/render/sim.sh staging   kiểm cấu hình APP_ENV=staging khởi động được với khóa đã sinh
#   infra/render/sim.sh down      dừng, xóa dữ liệu và khóa đã sinh
# Khóa, mật khẩu và chứng chỉ tự ký nằm trong $SIM_DIR (mặc định thư mục tạm), không vào Git.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
export SIM_DIR=${SIM_DIR:-${TMPDIR:-/tmp}/wwrender}
SIM_DIR=${SIM_DIR%/}
port=${SIM_PORT:-8082}
base="https://localhost:$port"

compose() { docker compose -p wwrender -f "$here/sim.compose.yml" "$@"; }
rand() { openssl rand -base64 24 | tr -d '\n'; }

secrets() {
  [ -f "$SIM_DIR/app.env" ] && return
  # Mật khẩu kiểu generateValue của Render: base64, có "/", "+", "=".
  local app migrator retention smtp owner
  app=$(rand) migrator=$(rand) retention=$(rand) smtp=$(rand) owner=$(rand)
  cat >"$SIM_DIR/app.env" <<EOF
APP_ENV=development
LOG_LEVEL=INFO
DB_HOST=postgres
DB_PORT=5432
DB_NAME=workwell
WW_MIGRATOR_PASSWORD=$migrator
WW_APP_PASSWORD=$app
WW_RETENTION_PASSWORD=$retention
REDIS_URL=redis://redis:6379
APP_MASTER_KEYS=1:$(openssl rand -base64 32)
TOKEN_HASH_SECRET=$(openssl rand -hex 32)
STAT_HMAC_SECRET=$(openssl rand -hex 32)
PUBLIC_BASE_URL=$base
COOKIE_SECURE=true
SMTP_HOST=mailpit
SMTP_PORT=1025
SMTP_STARTTLS=true
SMTP_USERNAME=sim
SMTP_PASSWORD=$smtp
SMTP_FROM=WorkWell Demo <sim@example.com>
SSL_CERT_FILE=/certs/ca.crt
AI_BACKEND=fake
EOF
  printf 'DB_ADMIN_USER=render_owner\nDB_ADMIN_PASSWORD=%s\n' "$owner" >"$SIM_DIR/admin.env"
  printf 'POSTGRES_PASSWORD=%s\nRENDER_OWNER_PASSWORD=%s\n' "$(rand)" "$owner" >"$SIM_DIR/postgres.env"
  cat >"$SIM_DIR/mailpit.env" <<EOF
MP_SMTP_TLS_CERT=/certs/mailpit.crt
MP_SMTP_TLS_KEY=/certs/mailpit.key
MP_SMTP_REQUIRE_STARTTLS=true
MP_SMTP_AUTH=sim:$smtp
EOF
}

# Một CA tự ký, cấp chứng chỉ cho localhost (edge) và mailpit (SMTP STARTTLS).
certs() {
  local dir="$SIM_DIR/certs" name
  [ -f "$dir/ca.crt" ] && return
  mkdir -p "$dir"
  openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=WorkWell sim CA" \
    -keyout "$dir/ca.key" -out "$dir/ca.crt" 2>/dev/null
  for name in localhost mailpit; do
    openssl req -newkey rsa:2048 -nodes -subj "/CN=$name" \
      -keyout "$dir/$name.key" -out "$dir/$name.csr" 2>/dev/null
    printf 'subjectAltName=DNS:%s%s\nextendedKeyUsage=serverAuth\n' "$name" \
      "$([ "$name" = localhost ] && echo ',IP:127.0.0.1')" >"$dir/$name.ext"
    openssl x509 -req -in "$dir/$name.csr" -CA "$dir/ca.crt" -CAkey "$dir/ca.key" \
      -CAcreateserial -days 30 -extfile "$dir/$name.ext" -out "$dir/$name.crt" 2>/dev/null
  done
  # Container chạy bằng user khác; khóa chỉ dùng cho bộ mô phỏng.
  chmod 644 "$dir"/*.key
}

print_env() {
  cat <<EOF
export BASE_URL=$base PUBLIC_BASE_URL=$base CURL_CA_BUNDLE=$SIM_DIR/certs/ca.crt
export MAILPIT_PORT=${SIM_MAILPIT_PORT:-8027} SIM_DIR=$SIM_DIR
export COMPOSE_FILE=$here/sim.compose.yml COMPOSE_PROJECT_NAME=wwrender
EOF
}

case ${1:-up} in
  up)
    mkdir -p "$SIM_DIR"
    chmod 700 "$SIM_DIR"
    secrets
    certs
    compose up -d --build
    echo "Chờ $base trả lời..."
    curl -sSf -o /dev/null --cacert "$SIM_DIR/certs/ca.crt" --retry 60 --retry-delay 2 \
      --retry-all-errors "$base/api/v1/public/sos-hotlines"
    echo "Bộ mô phỏng đã chạy: $base (Mailpit: http://localhost:${SIM_MAILPIT_PORT:-8027})"
    echo "Chạy smoke test:  eval \"\$($0 env)\" && infra/smoke-test.sh"
    ;;
  env) print_env ;;
  staging)
    # Như Render: staging với khóa thật, Vertex, STARTTLS, https. Chỉ kiểm khởi động, không gọi AI.
    compose run --rm --no-deps -e APP_ENV=staging -e AI_BACKEND=vertex \
      -e GOOGLE_CLOUD_PROJECT=sim-project -e GOOGLE_CLOUD_LOCATION=asia-southeast1 \
      -e AI_ZERO_RETENTION_VERIFIED=false api \
      python -c "from app.core.config import get_settings; print('APP_ENV =', get_settings().app_env)"
    ;;
  down)
    compose down -v --remove-orphans
    # Chỉ xóa hai image của bộ mô phỏng; image postgres, redis, nginx, mailpit dùng chung với
    # Docker Compose chính nên giữ lại.
    docker image rm wwrender-backend wwrender-web >/dev/null 2>&1 || true
    rm -rf "$SIM_DIR"
    ;;
  *) sed -n 2,7p "$0" >&2; exit 2 ;;
esac
