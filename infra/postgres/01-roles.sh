#!/bin/sh
# Chạy một lần khi khởi tạo cơ sở dữ liệu. Tạo ba role tách quyền (docs/08 mục 7).
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    -v db="$POSTGRES_DB" \
    -v migrator_password="$WW_MIGRATOR_PASSWORD" \
    -v app_password="$WW_APP_PASSWORD" \
    -v retention_password="$WW_RETENTION_PASSWORD" <<'SQL'
CREATE ROLE ww_migrator LOGIN PASSWORD :'migrator_password';
CREATE ROLE ww_app LOGIN PASSWORD :'app_password';
CREATE ROLE ww_retention LOGIN PASSWORD :'retention_password';

ALTER DATABASE :"db" OWNER TO ww_migrator;
ALTER SCHEMA public OWNER TO ww_migrator;
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO ww_app, ww_retention;
GRANT USAGE ON SCHEMA public TO ww_app, ww_retention;

ALTER ROLE ww_app SET lock_timeout = '10s';
ALTER ROLE ww_app SET statement_timeout = '30s';
ALTER ROLE ww_app SET idle_in_transaction_session_timeout = '60s';
SQL
