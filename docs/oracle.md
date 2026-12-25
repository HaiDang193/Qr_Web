# QR Care trên Oracle Cloud

> **Tài liệu cũ** cho bản PostgreSQL/Docker trên nhánh `main` trước khi chuyển. Bản hiện tại: [cloudflare.md](cloudflare.md).

Kế hoạch Oracle đã tạm dừng. Hướng dẫn dưới đây dành cho lần diễn tập trên một VM Ubuntu riêng trong tương lai, dùng dữ liệu thử và truy cập qua SSH. Bản demo hiện dùng laptop và tên miền riêng. [Vận hành trên Windows](../README.md)

## Tạo VM

1. Đăng nhập [Oracle Cloud Console](https://cloud.oracle.com/). Chọn **Home Region → Compute → Instances → Create instance**. Đặt tên `qrcare`.
2. Chọn **Canonical Ubuntu 24.04 LTS ARM64** và **VM.Standard.A1.Flex** có nhãn **Always Free**. Đề xuất **2 OCPU, 12 GB RAM, boot volume 50 GB** nếu tài khoản còn đủ hạn mức. Oracle hiện công bố 1.500 OCPU-giờ, 9.000 GB RAM-giờ mỗi tháng và tổng 200 GB boot/block volume trong home region. Kiểm tra cả các tài nguyên đã dùng. Dừng ở màn hình xem lại nếu có phí chưa giải thích được, thiếu sức chứa A1 hoặc có yêu cầu nâng gói. Oracle có thể thu hồi VM miễn phí ít hoạt động. [Hạn mức Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
3. Dùng IPv4 công khai để SSH. Trong security list và network security group áp dụng, giới hạn TCP 22 vào IP quản trị với CIDR `/32`. Kiểm tra cả quy tắc mặc định trước khi tạo. Giữ cổng web và database đóng. Nếu VCN dùng chung, tránh sửa quy tắc đang phục vụ máy khác.
4. Tại **Add SSH keys → Upload public key**, chọn tệp có đuôi `.pub` trên laptop. Khi VM báo **Running**, lấy **Public IPv4** ở trang chi tiết. Tên người dùng của image Ubuntu là `ubuntu`. Đối chiếu SSH host-key fingerprint qua kênh Oracle tin cậy trước kết nối đầu tiên. [Hướng dẫn tạo instance](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/launchinginstance.htm)

## Đưa ứng dụng lên VM trống

Chạy [công cụ đóng gói trên Windows](../deploy/oracle/package-source.ps1). Công cụ đóng gói mã build và cấu hình triển khai theo danh sách cho phép, kiểm tra danh sách tệp trong tar và in SHA-256. Chuyển gói bằng SCP qua SSH đã xác minh. Giữ bản sao dữ liệu khách và các tệp môi trường ngoài gói.

Trên VM, đối chiếu `sha256sum` với giá trị ở laptop. Với lần cài đầu trên một VM dành riêng cho QR Care, dùng một thư mục mới. Thay đường dẫn archive bên dưới bằng vị trí vừa tải lên. Dừng nếu thư mục đã tồn tại để kiểm tra bản cài hiện có.

```bash
sudo mkdir -m 0755 /opt/qrcare-private &&
sudo sh -c 'umask 022; tar --no-same-owner --no-same-permissions -xzf "$1" -C /opt/qrcare-private' sh "$HOME/qrcare-source.tar.gz" &&
cd /opt/qrcare-private &&
sudo bash deploy/oracle/bootstrap.sh &&
sudo bash deploy/oracle/stage.sh
```

`bootstrap.sh` cài Docker Engine và plugin Compose từ kho chính thức trên Ubuntu. `stage.sh` tạo secret mới dưới `/etc/qrcare-private/`, cấp chứng chỉ thử cho localhost và khởi tạo lược đồ trên database thử trống. Lưu trữ dùng hai volume `qrcare-oci-private_db` và `qrcare-oci-private_storage`. Các lần chạy sau tái sử dụng secret và volume. [Cài Docker trên Ubuntu](https://docs.docker.com/engine/install/ubuntu/)

## Kiểm thử riêng trước khi mở web

- Chạy `sudo bash deploy/oracle/stage.sh status`. Kiểm tra container app và DB healthy, frontend `/login` trả HTML và `/api/health` báo `database: up`. Dùng `ss -lnt` và kiểm tra quy tắc OCI để xác nhận web chỉ nghe tại loopback, PostgreSQL không xuất cổng lên máy chủ.
- Mở đường hầm từ laptop bằng `ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:8443:127.0.0.1:8443 ubuntu@VM_IP` với khóa hoặc SSH alias đã thiết lập. Địa chỉ thử là `https://localhost:8443`. Lấy **chứng chỉ công khai** `/etc/qrcare-private/tls/localhost.crt` qua cùng phiên SSH đã xác thực. Dùng `curl --cacert localhost.crt https://localhost:8443/api/health` để kiểm chứng HTTPS. Địa chỉ này dành cho thiết bị có đường hầm; QR dùng để in áo cần đợi hostname chính thức.
- Trên dữ liệu giả, tạo admin bằng CLI seed trong container app, đăng nhập, đổi mật khẩu, tạo khách thử, tải/đọc QR, đăng nhập khách, sửa hồ sơ và kiểm tra QR sau khi thu hồi. Chỉ dùng email và thông tin giả cho những lượt thử này. Kiểm tra xử lý ảnh để xác minh Sharp và đăng nhập để xác minh Argon2 trên ARM64.
- Ghi kết quả trước và sau một lần reboot VM đã được phép. Đối chiếu lại health, hồ sơ thử và ảnh để xác minh restart policy cùng dữ liệu bền vững.

## Sao lưu và diễn tập khôi phục

Lịch systemd trên VM chạy lúc **02:15 theo giờ của VM**. Xem bằng `systemctl list-timers qrcare-private-backup.timer`. Có thể chạy ngay bằng `sudo bash deploy/oracle/stage.sh backup`. Kiểm tra `journalctl -u qrcare-private-backup.service` và cặp tệp cùng dấu thời gian trong `/var/backups/qrcare-oci-private`. Cấu hình OCI giữ các bản đã hoàn thành cho tới khi chủ dự án chọn chính sách lưu giữ. Theo dõi dung lượng vì database, ảnh và bản sao cùng dùng ổ đĩa của VM.

1. Khi được phép diễn tập bằng dữ liệu khách, dùng **database mới trống và volume ảnh mới** trên môi trường riêng. Kiểm tra checksum hai tệp và danh sách archive. Một bản sao trên cùng VM không bảo vệ được khi mất VM; chọn nơi lưu riêng, mã hóa và xác nhận chi phí trước khi chuyển ra ngoài.
2. Dùng PostgreSQL 17, chạy `pg_restore --exit-on-error --no-owner -U qrcare -d RESTORE_DB` với custom dump qua stdin. Giải nén `storage-*.tar.gz` với đích thư mục cha của volume thử, để dữ liệu vào đúng `/data/storage` và giữ quyền đọc của user `node`.
3. Kiểm tra số tài khoản, hồ sơ, QR hiệu lực, số ảnh, và thử một hồ sơ có ảnh. Giữ nguyên bộ nguồn và bản sao cho đến khi nghiệm thu. Để chốt một cặp dump/ảnh nhất quán, xin duyệt cửa sổ tạm dừng ghi trước bản sao cuối cùng.

## Dữ liệu và thời điểm kết nối tên miền

PostgreSQL lưu tài khoản và mật khẩu đã băm, hồ sơ, sự đồng ý công khai, mã QR, phiên, OTP đã băm, nhật ký và bảng nội dung y tế. Volume ảnh lưu các tệp mà hồ sơ tham chiếu. Trình duyệt còn có thể giữ ánh xạ bệnh lý trong `localStorage`; bản dump chỉ chứa phần đã ghi được vào PostgreSQL. Giữ các token QR hiện tại khi chuyển dữ liệu.

Chỉ quản trị viên có quyền đọc bảng gán bệnh lý cũ. Trang QR lấy lựa chọn chia sẻ từ hồ sơ có token hợp lệ. Khi diễn tập khôi phục, kiểm tra cả hai quyền này. Trước khi dùng nginx mẫu, cấu hình nhật ký để loại bỏ URL chứa token và thông tin cá nhân. [Route API](../backend/src/routes/index.ts) · [Lớp lưu nội dung](../backend/src/services/medical-content.service.ts) · [Trang quét QR](../frontend/src/pages/public/PublicQrPage.tsx)

Sau khi chủ dự án xác nhận chuyển dữ liệu và mở web, đặt `APP_ORIGIN` và `PUBLIC_QR_BASE_URL` thành cùng địa chỉ HTTPS đã sở hữu, cấp chứng chỉ phù hợp và cập nhật reverse proxy. Tái tạo container app để nhận biến môi trường mới. Volume PostgreSQL và ảnh được giữ nguyên. QR đã in theo URL cũ vẫn cần địa chỉ cũ hoạt động hoặc phải in lại. Hai kênh OTP của bản thử đang tắt; bật email khi có thông tin SMTP chính thức.
