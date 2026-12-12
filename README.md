# QR Care

[![CI](https://github.com/HaiDang193/Qr_Web/actions/workflows/ci.yml/badge.svg)](https://github.com/HaiDang193/Qr_Web/actions/workflows/ci.yml)

Hệ thống thông tin cá nhân qua mã QR gắn trên áo. Mỗi áo có một mã QR riêng; ai quét mã đều xem được thông tin hỗ trợ (được phép công khai) của người mặc mà không cần đăng nhập.

> Bản demo chạy trên laptop Windows qua Cloudflare Named Tunnel tại [https://qranmove.com](https://qranmove.com). Kế hoạch thuê VPS đã tạm dừng.
> Kiến trúc: [docs/architecture.md](docs/architecture.md) · API: [docs/api.md](docs/api.md) · Kiểm thử: [docs/testing.md](docs/testing.md) · Triển khai: [docs/deployment.md](docs/deployment.md) · Vận hành: [docs/operations.md](docs/operations.md).

## Vận hành website trên laptop

Bật laptop, đăng nhập **tài khoản Windows đã thiết lập QR Care** và giữ máy thức, có Internet. Task Scheduler tự chạy `start.ps1` sau khi đăng nhập. Bạn có thể khóa màn hình, đóng VS Code và đóng PowerShell. Khi máy ngủ, tắt, mất mạng hoặc đăng xuất, website có thể gián đoạn. Nếu cần gập nắp, kiểm tra tùy chọn nguồn khi cắm sạc của Windows.

Mở PowerShell trong thư mục dự án. Mỗi dòng dưới đây là **một thao tác riêng**.

| Việc cần làm                                                    | Lệnh                                                                                      |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Bật website                                                     | `powershell -NoProfile -ExecutionPolicy Bypass -File .\start.ps1`                         |
| Kiểm tra Docker, ứng dụng cục bộ, tunnel, HTTPS và tự khởi động | `powershell -NoProfile -ExecutionPolicy Bypass -File .\status.ps1`                        |
| Xem log gần nhất                                                | `powershell -NoProfile -ExecutionPolicy Bypass -File .\logs.ps1`                          |
| Xem 30 dòng log của connector                                   | `powershell -NoProfile -ExecutionPolicy Bypass -File .\logs.ps1 -Service tunnel -Tail 30` |
| Dừng tunnel, ứng dụng và database, giữ volume                   | `powershell -NoProfile -ExecutionPolicy Bypass -File .\stop.ps1`                          |
| Build và chạy lại sau khi sửa mã nguồn                          | `powershell -NoProfile -ExecutionPolicy Bypass -File .\start.ps1 -Build`                  |

`start.ps1` chờ cả trang đăng nhập lẫn API trả kết quả qua tên miền. Tại [điểm kiểm tra sức khỏe](https://qranmove.com/api/health), `status: ok` và `database: up` cho biết Express truy vấn được PostgreSQL. Nếu lỗi, dùng `status.ps1` để phân biệt lỗi cục bộ với lỗi đường truyền, sau đó xem `logs.ps1 -Service app`, `db` hoặc `tunnel`. Để khởi động riêng ứng dụng khi chẩn đoán, thêm `-LocalOnly` vào lệnh bật. Tùy chọn này giữ nguyên trạng thái connector đang có.

### Tên miền, cổng và dữ liệu

- iNET ủy quyền DNS cho `addyson.ns.cloudflare.com` và `patrick.ns.cloudflare.com`. Bản ghi gốc tại Cloudflare trỏ tới Named Tunnel `qrcare-qranmove`. Connector trên laptop chỉ chuyển hostname `qranmove.com` đến `http://127.0.0.1:4800`. Cloudflare phục vụ HTTPS, các yêu cầu HTTP công khai được chuyển sang HTTPS. Không cần chuyển tiếp cổng trên router.
- Container Express phục vụ cả giao diện đã build và API cùng nguồn `/api`. Trong `deploy/production.env`, giữ `NODE_ENV=production`, `APP_ORIGIN=https://qranmove.com`, `PUBLIC_QR_BASE_URL=https://qranmove.com`, `COOKIE_SECURE=true`, `TRUST_PROXY=1` và `APP_PORT=4800`. Giữ nguyên các secret hiện có. `backend/.env` dành cho phát triển.
- Compose dùng project `qrcare-prod`, volume `qrcare-prod_db` và `qrcare-prod_storage`. PostgreSQL chỉ nghe trong mạng Docker của dự án. Dòng `5432/tcp` trong trạng thái Docker là cổng **trong container**. Không xuất cổng database hoặc dùng `docker compose down -v` khi vận hành.
- Mã QR tải từ bản demo dùng `https://qranmove.com/qr/<token>`. Với mã đã in bằng địa chỉ Quick Tunnel cũ, tải lại ảnh QR của mã đang hoạt động và in lại. Không cần tạo token mới. Phần bệnh lý trên hồ sơ cũ chỉ xuất hiện khi chủ hồ sơ hoặc quản trị viên chọn chia sẻ cho hồ sơ đó. Bảng gán cũ vẫn có thể được quản trị viên đối chiếu.
- Bản demo dùng các tài khoản hiện có. Khôi phục mật khẩu qua email/SMS đang tắt vì chưa cấu hình dịch vụ gửi. Quản trị viên có thể cấp lại mật khẩu khách hàng từ trang chi tiết.

### Khôi phục cấu hình vận hành

Connector chạy dưới tác vụ Windows riêng `QR Care - qranmove.com tunnel`. Tác vụ `QR Care - qranmove.com startup` gọi script ở đường dẫn hiện tại sau khi đăng nhập. Để bỏ tự khởi động, chạy `powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\laptop\autostart.ps1 -Remove`. Chạy lại lệnh bỏ `-Remove` để bật. Nếu chuyển thư mục dự án, gỡ tác vụ khởi động ở vị trí cũ rồi cài lại từ vị trí mới.

Config của connector ở `%LOCALAPPDATA%\QR-Care\tunnel\config.yml`. Chứng chỉ quản lý và tệp JSON dành riêng cho tunnel ở `%USERPROFILE%\.cloudflared\`. Giữ chúng và `deploy/production.env` trong bản sao riêng có bảo vệ. Khi cần khôi phục config, dùng tài khoản đã cấp quyền cho zone này và chạy `powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\laptop\setup-tunnel.ps1`. Nếu thiếu chứng chỉ, dùng `cloudflared tunnel login`. Nếu tunnel có sẵn, khôi phục đúng tệp JSON theo UUID của tunnel. [Hướng dẫn của Cloudflare](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/create-local-tunnel/)

Để sao lưu trên laptop, chạy `stop.ps1`, sau đó `powershell -NoProfile -ExecutionPolicy Bypass -File .\deploy\oracle\backup-offline.ps1` và bật lại bằng `start.ps1`. Công cụ lưu database và ảnh tại `%LOCALAPPDATA%\QrCareOracleBackups` và kiểm tra lại archive. Bản sao được bảo vệ bằng Windows DPAPI của tài khoản hiện tại. Khi chuyển máy, xuất logical dump và giải mã bản ảnh trên máy nguồn khi còn đăng nhập được tài khoản này.

## Công nghệ

| Phần     | Công nghệ                                              |
| -------- | ------------------------------------------------------ |
| Backend  | Node.js 22.12+ (khuyến nghị 24), TypeScript, Express 5 |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS 4             |
| Database | PostgreSQL (Drizzle ORM)                               |
| Test     | Vitest, Supertest, Testing Library                     |

## Cấu trúc thư mục

```text
├── backend/    API Express (src/, tests/)
├── frontend/   React SPA (src/, tests/)
├── shared/     Enum + schema validate dùng chung cho backend và frontend
├── e2e/        Test end-to-end (Playwright)
├── deploy/     Docker Compose production, mẫu nginx, script sao lưu
└── docs/       Tài liệu kiến trúc, API, kiểm thử, triển khai, vận hành
```

## Chạy ở máy local

### Yêu cầu

- Node.js ≥ 22.12 (khuyến nghị 24 LTS) và npm ≥ 10
- PostgreSQL 15+ — dùng **Docker Desktop** (khuyến nghị) hoặc cài trực tiếp trên Windows

### Các bước

```bash
# 1. Cài dependencies cho mọi workspace
npm install

# 2. Tạo file cấu hình backend (giá trị mặc định khớp với docker-compose.yml),
#    rồi thay JWT_ACCESS_SECRET bằng chuỗi ngẫu nhiên sinh từ lệnh:
#    node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
cp backend/.env.example backend/.env

# 3. Khởi động PostgreSQL (tạo sẵn 2 database: qrcare và qrcare_test)
docker compose up -d

# 4. Tạo bảng
npm run db:migrate -w backend

# 5. Tạo tài khoản admin đầu tiên — mật khẩu tạm được in ra MỘT lần
npm run db:seed-admin -w backend -- admin@example.com

# 6. Chạy cả backend (http://127.0.0.1:4000) và frontend (http://localhost:5173)
npm run dev
```

Mở http://localhost:5173 và đăng nhập bằng email admin cùng mật khẩu tạm ở bước 5. Lần đăng nhập đầu, hệ thống bắt buộc đổi mật khẩu.

**Thử khôi phục mật khẩu ở máy dev:** với `EMAIL_PROVIDER=console` / `SMS_PROVIDER=console`, mã OTP không được gửi thật mà in ra log của server (dòng `[DEV EMAIL]` / `[DEV SMS]`) trong cửa sổ `npm run dev`.

### Không dùng Docker? Cài PostgreSQL trực tiếp

1. Cài PostgreSQL 17 cho Windows từ https://www.postgresql.org/download/windows/.
2. Mở `psql` bằng user `postgres` và chạy:
   ```sql
   CREATE USER qrcare WITH PASSWORD 'mat-khau-cua-ban';
   CREATE DATABASE qrcare OWNER qrcare;
   CREATE DATABASE qrcare_test OWNER qrcare;
   ```
3. Sửa `DATABASE_URL` và `TEST_DATABASE_URL` trong `backend/.env` cho khớp mật khẩu, rồi làm tiếp từ bước 4.

## Database

| Lệnh (chạy với `-w backend`)               | Tác dụng                                                       |
| ------------------------------------------ | -------------------------------------------------------------- |
| `npm run db:migrate`                       | Áp dụng các migration chưa chạy                                |
| `npm run db:generate -- --name <ten>`      | Sinh migration SQL mới sau khi sửa `backend/src/db/schema.ts`  |
| `npm run db:seed-admin -- <email>`         | Tạo admin (mật khẩu tạm in ra một lần, phải đổi khi đăng nhập) |
| `npm run db:seed-admin -- <email> --reset` | Reset mật khẩu admin (khi admin quên mật khẩu)                 |
| `npm run db:studio`                        | Mở Drizzle Studio để xem dữ liệu                               |

- Muốn tự đặt mật khẩu admin thay vì sinh ngẫu nhiên: đặt biến `ADMIN_PASSWORD` (≥ 12 ký tự) trước khi chạy lệnh seed.
- Test tự động dùng database `qrcare_test` (`TEST_DATABASE_URL`) và **xóa toàn bộ dữ liệu** trong đó; bộ test từ chối chạy nếu tên database không kết thúc bằng `_test`.
- Production: container tự chạy migration khi khởi động (xem [docs/deployment.md](docs/deployment.md)).

## Scripts

| Lệnh                    | Tác dụng                                                                       |
| ----------------------- | ------------------------------------------------------------------------------ |
| `npm run dev`           | Chạy shared (watch), backend và frontend cùng lúc                              |
| `npm run build`         | Build production cho cả 3 workspace                                            |
| `npm run typecheck`     | Kiểm tra kiểu TypeScript                                                       |
| `npm run lint`          | ESLint (có type-aware rules)                                                   |
| `npm run format`        | Định dạng code bằng Prettier                                                   |
| `npm test`              | Chạy toàn bộ test backend + frontend                                           |
| `npm run test:coverage` | Test kèm báo cáo độ bao phủ                                                    |
| `npm run test:e2e`      | Test end-to-end bằng trình duyệt thật (xem [docs/testing.md](docs/testing.md)) |

## Khi chuyển sang VPS

Phương án VPS được giữ cho lần chuyển sau. Có thể dùng lại Dockerfile, Compose, quy trình sao lưu và cấu hình nginx. Khi đã quyết định chuyển, diễn tập khôi phục dump PostgreSQL và bộ ảnh vào các volume mới trên VPS. Kiểm tra đăng nhập, số hồ sơ và mã QR hiện có bằng một origin thử trước khi chuyển lưu lượng.

```bash
# On a new VPS, create the file only if it does not already exist.
cp -n deploy/production.env.example deploy/production.env
# Configure the domain and credentials before starting the stack.
docker compose --env-file deploy/production.env -f deploy/compose.yml up -d --build
```

Hướng dẫn đầy đủ (máy chủ, HTTPS, admin đầu tiên, cập nhật, biến môi trường): [docs/deployment.md](docs/deployment.md). Sao lưu, khôi phục, giám sát, xử lý sự cố: [docs/operations.md](docs/operations.md).

Khi chuyển chính thức, lên lịch dừng ghi trên laptop, lấy bản sao cuối rồi khôi phục và kiểm tra trên VPS. Giữ nguyên domain, token QR, dữ liệu và secret thích hợp. Chỉ chuyển DNS hoặc connector sau khi VPS đã sẵn sàng. Giữ lại bản sao và laptop để có thể quay về nếu cần. Hai connector cùng một tunnel chỉ nên dùng đồng thời khi hai origin phục vụ cùng dữ liệu. [Kịch bản Oracle lưu cho tương lai](docs/oracle.md)

## Bảo mật

- Trên laptop demo, sao lưu volume ảnh `qrcare-prod_storage` cùng database `qrcare-prod_db`. Bản phát triển chạy bằng npm dùng thư mục `backend/storage/`.
- Không bao giờ commit file `.env` hay `deploy/production.env`. Chỉ các file `*.example` (giá trị giả) được đưa lên Git.
- Xem thêm các biện pháp bảo mật trong [docs/architecture.md](docs/architecture.md) và bảng đối chiếu [docs/security-checklist.md](docs/security-checklist.md).
