# WorkWell

Hệ thống web đánh giá và hỗ trợ chăm sóc sức khỏe tâm lý cho nhân viên doanh nghiệp.

## Tiến độ tới bản demo đầu tiên

Cập nhật: 2026-12-14

Bản demo đầu tiên là bản chạy trên máy chủ staging để mọi người vào dùng thử. Bản này có đăng nhập, chat AI và SOS, tự đánh giá, cổng Tâm lý viên, trang Quản trị và dashboard Quản lý, nhưng chưa có trò chơi. Chưa có ngày dự kiến.

```
Tổng        ██████████████░░░░░░   70%
Backend     ████████████████████  100%
Giao diện   ██████████████░░░░░░   71%
Triển khai  ░░░░░░░░░░░░░░░░░░░░    0%
```

Mỗi việc được tính theo cỡ: S = 1 điểm, M = 2, L = 3. Hiện xong 19/27 điểm.

**Backend** (9/9)

- [x] M1: xác thực, phân quyền, nhân sự, phòng ban, cấu hình, nhật ký (L)
- [x] M2: chat AI, tự đánh giá, SOS (L)
- [x] M3: cổng Tâm lý viên, dashboard, thông báo, xóa dữ liệu (L)

**Giao diện web** (10/14)

- [x] Khung Vite + React, client sinh từ openapi, đăng nhập và đồng thuận (M)
- [x] Chat AI và khối SOS (L)
- [x] Tự đánh giá (M)
- [x] Cổng Tâm lý viên và ca SOS (L)
- [ ] Trang Quản trị (M)
- [ ] Tiến trình nhân viên, dashboard Quản lý, thông báo (M)

**Triển khai demo** (0/4)

- [ ] Máy chủ staging, tên miền, TLS (M)
- [ ] Dữ liệu mẫu và tài khoản thử cho từng vai trò (S)
- [ ] Chạy smoke test trên staging, viết hướng dẫn cho người test (S)

### Sau demo: Milestone 4 (thư giãn và 6 trò chơi)

```
M4          ███░░░░░░░░░░░░░░░░░   14%
```

- [x] Hợp đồng API (S)
- [ ] Code backend (L)
- [ ] Giao diện (L)

## Tài liệu và chạy thử

- Đặc tả nghiệp vụ và thiết kế: [docs/README.md](docs/README.md)
- Chạy backend và test trên máy: [backend/README.md](backend/README.md)
- Chạy giao diện và quy ước frontend: [frontend/README.md](frontend/README.md)

## Cập nhật thanh tiến độ

Khi xong một việc:

1. Đổi `- [ ]` thành `- [x]` và sửa số điểm của phần đó.
2. Tính lại %: điểm đã xong chia tổng điểm, nhân 100, làm tròn. Mỗi thanh có 20 ô, mỗi ô 5%: số ô `█` bằng % chia 5, làm tròn; còn lại là `░`.
3. Đổi ngày cập nhật.
