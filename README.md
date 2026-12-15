# Seahorses (tên mã WorkWell)

Hệ thống web đánh giá và hỗ trợ chăm sóc sức khỏe tâm lý cho nhân viên doanh nghiệp.

## Tiến độ tới bản demo đầu tiên

Cập nhật: 2026-12-15

Bản demo đầu tiên là bản chạy trên máy chủ staging để mọi người vào dùng thử. Bản này có đăng nhập, chat AI và SOS, tự đánh giá, cổng Tâm lý viên, trang Quản trị và dashboard Quản lý, nhưng chưa có trò chơi. Máy demo đã chạy trên Render từ ngày 2026-12-14.

```
Tổng        ████████████████████  100%
Backend     ████████████████████  100%
Giao diện   ████████████████████  100%
Triển khai  ████████████████████  100%
```

Mỗi việc được tính theo cỡ: S = 1 điểm, M = 2, L = 3. Hiện xong 27/27 điểm.

**Backend** (9/9)

- [x] M1: xác thực, phân quyền, nhân sự, phòng ban, cấu hình, nhật ký (L)
- [x] M2: chat AI, tự đánh giá, SOS (L)
- [x] M3: cổng Tâm lý viên, dashboard, thông báo, xóa dữ liệu (L)

**Giao diện web** (14/14)

- [x] Khung Vite + React, client sinh từ openapi, đăng nhập và đồng thuận (M)
- [x] Chat AI và khối SOS (L)
- [x] Tự đánh giá (M)
- [x] Cổng Tâm lý viên và ca SOS (L)
- [x] Trang Quản trị (M)
- [x] Tiến trình nhân viên, dashboard Quản lý, thông báo (M)

**Triển khai demo** (4/4)

- [x] Máy chủ staging, tên miền, TLS (M)
- [x] Dữ liệu mẫu và tài khoản thử cho từng vai trò (S)
- [x] Chạy smoke test trên staging, viết hướng dẫn cho người test (S)

### Sau demo: Milestone 4 (thư giãn và 6 trò chơi)

```
M4          ███████████████░░░░░   77%
```

- [x] Hợp đồng API (S)
- [x] Nền móng, 3 bài thư giãn, chứng chỉ, lượt chơi (M)
- [x] Sinh tố cảm xúc, Bản đồ năng lượng, Khu vườn nhỏ (M)
- [x] Gieo quẻ Thầy Mèo và ngân hàng câu luận quẻ (M)
- [x] Khu vườn bí mật và kiểm duyệt (L)
- [ ] Dear Little Me, chờ Vertex và đánh giá tác động dữ liệu (L)

## Tài liệu và chạy thử

- Đặc tả nghiệp vụ và thiết kế: [docs/README.md](docs/README.md)
- Chạy backend và test trên máy: [backend/README.md](backend/README.md)
- Chạy giao diện và quy ước frontend: [frontend/README.md](frontend/README.md)

## Cập nhật thanh tiến độ

Khi xong một việc:

1. Đổi `- [ ]` thành `- [x]` và sửa số điểm của phần đó.
2. Tính lại %: điểm đã xong chia tổng điểm, nhân 100, làm tròn. Mỗi thanh có 20 ô, mỗi ô 5%: số ô `█` bằng % chia 5, làm tròn; còn lại là `░`.
3. Đổi ngày cập nhật.
