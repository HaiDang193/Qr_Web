# QR Care trên Cloudflare

Toàn bộ website, API và database chạy trên Cloudflare. Không cần bật laptop, không cần VPS.

```text
Điện thoại / trình duyệt ── HTTPS ──▶ Worker "qrcare"
                                       ├── giao diện (frontend/dist)
                                       └── /api/* ──▶ Durable Object "QrCareApi"
                                                      API Express + database SQLite + ảnh đại diện
```

- **Một Durable Object duy nhất** giữ API và database. Mọi request thấy dữ liệu mới nhất, transaction không chồng lên nhau.
- **Ảnh đại diện** được Cloudflare Images mã hóa lại (xóa vị trí GPS) rồi lưu trong cùng database.
- **Dọn dẹp** phiên đăng nhập, OTP và lịch sử quét cũ chạy mỗi 6 giờ.
- **Migration** database tự chạy khi bản mới khởi động.

Cấu hình nằm ở `wrangler.jsonc`. Không đổi tên hoặc xóa class `QrCareApi`: dữ liệu nằm trong đó.

## Chuyển từ laptop sang Cloudflare (làm một lần)

Chạy trong thư mục dự án, trên laptop đang giữ dữ liệu. Làm lần lượt từng bước.

| Bước | Lệnh                                                                         | Kết quả                                                         |
| ---- | ---------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1    | `npm install`                                                                | Cài công cụ                                                     |
| 2    | `npx wrangler login`                                                         | Trình duyệt mở ra, bấm **Allow**                                |
| 3    | `npm run deploy`                                                             | In ra địa chỉ dạng `https://qrcare.<tên>.workers.dev`           |
| 4    | `npm run setup -- secrets`                                                   | Tạo và tải khóa bí mật lên Cloudflare                           |
| 5    | `powershell -NoProfile -ExecutionPolicy Bypass -File .\start.ps1 -LocalOnly` | Bật bản cũ trên laptop để đọc dữ liệu (không thêm `-Build`)     |
| 6    | `npm run setup -- export`                                                    | Lưu dữ liệu vào `cloudflare-data/export.json`                   |
| 7    | `npm run setup -- import https://qrcare.<tên>.workers.dev`                   | Nạp dữ liệu, in ra số lượng từng loại. So với số in ra ở bước 6 |

Kiểm tra trước khi đổi tên miền: mở `https://qrcare.<tên>.workers.dev/api/health` (phải thấy `"database":"up"`), rồi lấy một mã QR đã in và mở `https://qrcare.<tên>.workers.dev/qr/<mã>`. Đăng nhập chưa dùng được ở địa chỉ này, vì hệ thống chỉ nhận đăng nhập từ `qranmove.com`.

**Đổi tên miền:**

1. Cloudflare → `qranmove.com` → **DNS → Records**: chụp màn hình, rồi xóa bản ghi `qranmove.com` đang trỏ tới tunnel (`...cfargotunnel.com`).
2. **Workers & Pages → qrcare → Settings → Domains & Routes → Add → Custom domain** → nhập `qranmove.com`.
3. Mở `https://qranmove.com`, đăng nhập và quét thử một áo thật.
4. Tắt bản cũ: `stop.ps1`, rồi `deploy\laptop\autostart.ps1 -Remove`.
5. Chạy `npm run setup -- lock` để tắt cổng cài đặt, rồi xóa thư mục `cloudflare-data`.

Từ bước 6 (export) đến khi đổi tên miền xong, đừng sửa dữ liệu trên bản cũ: thay đổi sau lúc export sẽ không được chuyển.

**Muốn quay lại bản cũ:** xóa Custom domain, tạo lại bản ghi DNS như ảnh chụp và chạy `start.ps1`. Dữ liệu trên laptop không bị thay đổi.

Mật khẩu, mã QR đã in và ảnh được giữ nguyên. Mọi người phải đăng nhập lại một lần.

## Tự cập nhật khi push lên GitHub

GitHub Actions chạy toàn bộ kiểm thử, **đạt hết mới đưa lên Cloudflare**. Cài một lần:

1. Cloudflare → **My Profile → API Tokens → Create Token** → mẫu **Edit Cloudflare Workers**, giới hạn vào đúng tài khoản và `qranmove.com`.
2. GitHub → repo → **Settings → Secrets and variables → Actions**:
   - tab **Secrets**: `CLOUDFLARE_API_TOKEN` (token vừa tạo) và `CLOUDFLARE_ACCOUNT_ID` (chuỗi trong địa chỉ dash.cloudflare.com).
   - tab **Variables**: `CLOUDFLARE_DEPLOY` = `true`.

Sau đó mỗi lần push hoặc merge vào `main`, website tự cập nhật. Xóa biến `CLOUDFLARE_DEPLOY` để tạm dừng. Ai có quyền ghi vào `main` là có quyền thay đổi website thật.

## Vận hành

| Việc                              | Cách làm                                                                                              |
| --------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Đưa bản mới lên bằng tay          | `npm run deploy`                                                                                      |
| Xem log                           | Cloudflare → Workers & Pages → qrcare → **Logs**, hoặc `npx wrangler tail`                            |
| Quay lại bản code trước           | `npx wrangler rollback`                                                                               |
| Admin quên mật khẩu               | Xem bên dưới                                                                                          |
| Khôi phục dữ liệu về thời điểm cũ | Cloudflare giữ lịch sử 30 ngày (Point In Time Recovery). Cần viết lệnh khôi phục, chưa có sẵn nút bấm |

**Tạo admin mới hoặc đặt lại mật khẩu admin:** cổng cài đặt chỉ mở khi có khóa `SETUP_TOKEN`.

```powershell
npx wrangler secret put SETUP_TOKEN          # nhập một chuỗi ngẫu nhiên từ 32 ký tự
$env:SETUP_TOKEN = "chuoi-vua-nhap"
npm run setup -- admin email-admin@example.com https://qranmove.com
npm run setup -- lock
```

## Chi phí và giới hạn

Hệ thống được thiết kế để chạy trong gói miễn phí: 100.000 request mỗi ngày (mỗi lần mở trang tốn khoảng 10–20), 5 GB dữ liệu, 5.000 lượt xử lý ảnh mỗi tháng. Vượt giới hạn ngày thì website báo lỗi tới 7 giờ sáng hôm sau (giờ Việt Nam). Khi có khách thật, nên cân nhắc gói Workers Paid.

## Phát triển

```bash
cp .dev.vars.example .dev.vars
npm install
npm run dev                                                      # web :5173, API :4000
npm run setup -- admin admin@example.com http://localhost:4000   # đặt SETUP_TOKEN như trong .dev.vars
```

- Database phát triển nằm ở `.wrangler/` (xóa thư mục này để làm lại từ đầu). Không cần Docker.
- Sau khi sửa `backend/src/db/schema.ts`: `npm run db:generate -w backend -- --name <ten>`.
- Callback của `inTransaction` phải đồng bộ, không dùng `await` bên trong.
