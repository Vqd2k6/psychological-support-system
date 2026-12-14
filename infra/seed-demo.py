#!/usr/bin/env python3
"""Tạo phòng ban và tài khoản demo từ một file CSV, qua API như Quản trị. Chạy lại được.

    python3 infra/seed-demo.py --base-url https://workwell-web-xxxx.onrender.com \
        --admin-email ban@gmail.com danh-sach.local.csv

Mỗi tài khoản mới nhận thư mời thật và tự kích hoạt. Email đã có thì bỏ qua (thêm
--resend để gửi lại thư mời cho người chưa kích hoạt). Mẫu file: infra/render/demo-users.example.csv

Cột của file (dòng đầu là tên cột):
  ho_ten     Họ tên
  email      Email thật của người test
  vai_tro    EMPLOYEE, PSYCHOLOGIST hoặc MANAGER
  phong_ban  Tên phòng ban. Bắt buộc với EMPLOYEE; với MANAGER để trống là xem toàn công ty
  tlv_chinh  Email Tâm lý viên chính (EMPLOYEE), phải có dòng PSYCHOLOGIST trong file
  tlv_phu    Email Tâm lý viên phụ (EMPLOYEE), khác Tâm lý viên chính

Chỉ dùng thư viện chuẩn của Python 3.9 trở lên.
"""

from __future__ import annotations

import argparse
import csv
import getpass
import hashlib
import http.cookiejar
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any

ROLES = ("PSYCHOLOGIST", "MANAGER", "EMPLOYEE")
COLUMNS = ("ho_ten", "email", "vai_tro", "phong_ban", "tlv_chinh", "tlv_phu")


class ApiError(Exception):
    pass


class Admin:
    def __init__(self, base_url: str) -> None:
        self.base = base_url.rstrip("/")
        self.cookies = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cookies))

    def request(self, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
        headers = {"Origin": self.base, "Accept": "application/json"}
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        if method != "GET":
            headers["Idempotency-Key"] = str(uuid.uuid4())
            csrf = next((c.value for c in self.cookies if c.name == "ww_csrf"), None)
            if csrf:
                headers["X-CSRF-Token"] = csrf
        url = f"{self.base}/api/v1{path}"
        request = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with self.opener.open(request, timeout=30) as response:
                raw = response.read()
        except urllib.error.HTTPError as error:
            raise ApiError(_message(error)) from None
        except urllib.error.URLError as error:
            raise ApiError(f"Không kết nối được {self.base}: {error.reason}") from None
        return json.loads(raw) if raw else None

    def login(self, email: str, password: str) -> None:
        self.request("POST", "/auth/login", {"email": email, "password": password, "portalRole": "ADMIN"})

    def find_user(self, email: str) -> dict[str, Any] | None:
        found = self.request("GET", "/admin/users?" + urllib.parse.urlencode({"q": email, "limit": 20}))
        return next((u for u in found["data"] if u["email"].lower() == email.lower()), None)

    def department(self, name: str) -> str:
        query = urllib.parse.urlencode({"q": name, "limit": 50})
        found = self.request("GET", f"/admin/departments?{query}")
        for item in found["data"]:
            if item["name"].strip().lower() == name.strip().lower():
                return str(item["id"])
        # Mã cố định theo tên để chạy lại không tạo trùng.
        code = "DEMO-" + hashlib.sha1(name.strip().lower().encode()).hexdigest()[:8].upper()
        created = self.request("POST", "/admin/departments", {"code": code, "name": name.strip()})
        return str(created["data"]["id"])


def _message(error: urllib.error.HTTPError) -> str:
    try:
        body = json.loads(error.read())["error"]
        details = "; ".join(f"{d.get('field')}: {d.get('message')}" for d in body.get("details", []))
        return f"{body['code']} {body['message']}" + (f" ({details})" if details else "")
    except (ValueError, KeyError, TypeError):
        return f"HTTP {error.code}"


def read_rows(path: str) -> list[dict[str, str]]:
    with open(path, newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        missing = [c for c in COLUMNS if c not in (reader.fieldnames or [])]
        if missing:
            sys.exit(f"File thiếu cột: {', '.join(missing)}")
        rows = [{k: (v or "").strip() for k, v in row.items() if k} for row in reader]
    problems = []
    for number, row in enumerate(rows, start=2):
        row["vai_tro"] = row["vai_tro"].upper()
        if not row["ho_ten"] or "@" not in row["email"]:
            problems.append(f"dòng {number}: thiếu họ tên hoặc email")
        if row["vai_tro"] not in ROLES:
            problems.append(f"dòng {number}: vai_tro phải là {', '.join(ROLES)}")
        if row["vai_tro"] == "EMPLOYEE":
            if not (row["phong_ban"] and row["tlv_chinh"] and row["tlv_phu"]):
                problems.append(f"dòng {number}: nhân viên cần phong_ban, tlv_chinh, tlv_phu")
            elif row["tlv_chinh"].lower() == row["tlv_phu"].lower():
                problems.append(f"dòng {number}: tlv_chinh và tlv_phu phải khác nhau")
    if problems:
        sys.exit("File chưa đúng:\n  " + "\n  ".join(problems))
    return sorted(rows, key=lambda r: ROLES.index(r["vai_tro"]))


def body_for(admin: Admin, row: dict[str, str], ids: dict[str, str]) -> dict[str, Any]:
    body: dict[str, Any] = {"fullName": row["ho_ten"], "email": row["email"], "role": row["vai_tro"]}
    if row["vai_tro"] == "EMPLOYEE":
        primary, backup = (ids.get(row[k].lower()) for k in ("tlv_chinh", "tlv_phu"))
        if not primary or not backup:
            raise ApiError("chưa có Tâm lý viên chính hoặc phụ (cần dòng PSYCHOLOGIST trong file)")
        body |= {
            "departmentId": admin.department(row["phong_ban"]),
            "primaryPsychologistId": primary,
            "backupPsychologistId": backup,
        }
    if row["vai_tro"] == "MANAGER":
        scope = (
            {"scopeType": "DEPARTMENT", "departmentId": admin.department(row["phong_ban"])}
            if row["phong_ban"]
            else {"scopeType": "COMPANY"}
        )
        body["managerScopes"] = [scope]
    return body


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("file", help="file CSV danh sách người test (không đưa vào Git)")
    parser.add_argument("--base-url", required=True, help="địa chỉ web, ví dụ https://workwell-web-xxxx.onrender.com")
    parser.add_argument("--admin-email", required=True, help="email Quản trị đã kích hoạt")
    parser.add_argument("--resend", action="store_true", help="gửi lại thư mời cho người chưa kích hoạt")
    args = parser.parse_args()

    rows = read_rows(args.file)
    admin = Admin(args.base_url)
    try:
        admin.login(args.admin_email, getpass.getpass(f"Mật khẩu Quản trị {args.admin_email}: "))
    except ApiError as error:
        sys.exit(f"Không đăng nhập được: {error}")

    ids: dict[str, str] = {}
    results: list[tuple[str, str, str]] = []
    for row in rows:
        email, role = row["email"], row["vai_tro"]
        try:
            existing = admin.find_user(email)
            if existing:
                ids[email.lower()] = str(existing["id"])
                status = f"đã có ({existing['status']})"
                if existing["role"] != role:
                    status += f", vai trò hiện tại {existing['role']}"
                if args.resend and existing["status"] == "PENDING":
                    admin.request("POST", f"/admin/users/{existing['id']}/invitations", {})
                    status += ", đã gửi lại thư mời"
            else:
                created = admin.request("POST", "/admin/users", body_for(admin, row, ids))
                ids[email.lower()] = str(created["data"]["id"])
                status = "đã tạo, đã gửi thư mời"
        except ApiError as error:
            status = f"LỖI: {error}"
        results.append((email, role, status))

    width = max(len(e) for e, _, _ in results)
    for email, role, status in results:
        print(f"{email.ljust(width)}  {role.ljust(12)}  {status}")
    if any(s.startswith("LỖI") for _, _, s in results):
        sys.exit(1)


if __name__ == "__main__":
    main()
