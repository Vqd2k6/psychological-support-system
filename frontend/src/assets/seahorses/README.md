# Tài sản giao diện Seahorses

Mọi ảnh trong thư mục này lấy từ prototype của khách hàng (`Seahorses-prototype_final.html`, bản 2026-12-16).
Tệp prototype không nằm trong repo. Ảnh trong đó được nhúng dạng base64 (JPEG/PNG). Ở đây ta đã tách ra
và chuyển sang WebP.

## Cách tối ưu

- **Ảnh cảnh:** `cwebp -q 78 -m 6 -resize <rộng> 0`. Bản 768 px dùng cho điện thoại; bản lớn dùng cho màn
  rộng, giữ đúng độ rộng gốc và không phóng to.
- **Ảnh nền chứng chỉ:** `cwebp -q 80 -resize 1200 0`, tỷ lệ 4:3, khớp canvas 1200×900.
- **Icon (`icons/`):** tấm 12 icon (4×3) được cắt thành từng tệp.
  - Tấm gốc có nhiễu: nhiều điểm ảnh alpha < 24 mang màu ngẫu nhiên. Các điểm này được đưa về trong suốt.
  - Trong mỗi ô chỉ giữ các mảng liền có kích thước từ 5% mảng lớn nhất trở lên, để bỏ phần lấn từ ô bên
    cạnh.
  - Mỗi icon được căn giữa vào hình vuông 256 px, rồi xuất bằng `cwebp -q 82 -alpha_q 100`.

## Chỗ dùng

| Tệp                    | Dùng ở                                                    |
| ---------------------- | --------------------------------------------------------- |
| `scene-welcome-*`      | Trang chủ Nhân viên, trang đăng nhập                      |
| `scene-activation-*`   | Kích hoạt, quên và đặt lại mật khẩu                       |
| `scene-conversation-*` | Trò chuyện, Tự đánh giá                                   |
| `scene-support-768`    | Tiến trình                                                |
| `scene-games-768`      | Trang Trò chơi                                            |
| `scene-breath-*`       | Bài hít thở                                               |
| `art-shell-800`        | Màn đã nộp bài tự đánh giá                                |
| `cert-water-1200`      | Nền chứng chỉ bài Uống nước                               |
| `cert-breath-1200`     | Nền chứng chỉ bài Hít thở (và fallback chứng chỉ cũ)      |
| `cert-move-1200`       | Nền chứng chỉ bài Vận động nhẹ                            |
| `icons/*.webp`         | Thanh điều hướng của Nhân viên, thẻ khu vực, thẻ trò chơi |

**Chế độ tối:** ảnh cảnh được làm tối bằng CSS (lớp `.scene` trong `styles/index.css`), không có tệp riêng.

**Lưu ý trước khi phát hành:** ảnh do khách hàng cung cấp. Cần khách xác nhận quyền sử dụng trước khi đưa
lên kho mã công khai.
