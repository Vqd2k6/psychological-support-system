#!/bin/sh
# Bộ mô phỏng: tạo chủ CSDL giống user mặc định của Render (CREATEROLE, không superuser).
set -eu
psql -v ON_ERROR_STOP=1 --username postgres -v pw="$RENDER_OWNER_PASSWORD" <<'SQL'
CREATE ROLE render_owner LOGIN CREATEROLE PASSWORD :'pw';
CREATE DATABASE workwell OWNER render_owner;
SQL
