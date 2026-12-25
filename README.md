# QR Care

[![CI](https://github.com/HaiDang193/Qr_Web/actions/workflows/ci.yml/badge.svg)](https://github.com/HaiDang193/Qr_Web/actions/workflows/ci.yml)

Hệ thống thông tin cá nhân qua mã QR gắn trên áo. Mỗi áo có một mã QR riêng; ai quét mã đều xem được thông tin hỗ trợ (được phép công khai) của người mặc mà không cần đăng nhập.

> Chạy hoàn toàn trên Cloudflare tại [https://qranmove.com](https://qranmove.com).
> **Cài đặt, chuyển dữ liệu, tự cập nhật từ GitHub: [docs/cloudflare.md](docs/cloudflare.md).**
> Kiến trúc: [docs/architecture.md](docs/architecture.md) · API: [docs/api.md](docs/api.md) · Kiểm thử: [docs/testing.md](docs/testing.md) · Bảo mật: [docs/security-checklist.md](docs/security-checklist.md).

## Công nghệ

| Phần     | Công nghệ                                      |
| -------- | ---------------------------------------------- |
| Backend  | Cloudflare Workers, TypeScript, Express 5      |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS 4     |
| Database | SQLite trong Durable Object (Drizzle ORM)      |
| Test     | Vitest, Supertest, Testing Library, Playwright |

## Cấu trúc thư mục

```text
├── backend/    API Express (src/, tests/)
├── frontend/   React SPA (src/, tests/)
├── shared/     Enum + schema validate dùng chung cho backend và frontend
├── e2e/        Test end-to-end (Playwright)
├── scripts/    Công cụ cài đặt và chuyển dữ liệu
├── deploy/     Script của bản chạy trên laptop (cũ)
└── docs/       Tài liệu kiến trúc, API, kiểm thử, triển khai, vận hành
```

## Chạy ở máy local

Cần Node.js ≥ 22.12 (khuyến nghị 24 LTS). Không cần Docker hay cài database.

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev      # web http://localhost:5173, API http://localhost:4000
```

Mở một cửa sổ PowerShell khác để tạo admin (mật khẩu tạm được in ra một lần):

```powershell
$env:SETUP_TOKEN = "local-development-only-setup-token-0000000000"
npm run setup -- admin admin@example.com http://localhost:4000
```

Mã OTP khôi phục mật khẩu được in trong cửa sổ `npm run dev` (dòng `[DEV EMAIL]` / `[DEV SMS]`).

## Scripts

| Lệnh                    | Tác dụng                                                                       |
| ----------------------- | ------------------------------------------------------------------------------ |
| `npm run dev`           | Chạy shared (watch), backend và frontend cùng lúc                              |
| `npm run build`         | Build thử bản production, không đưa lên mạng                                   |
| `npm run deploy`        | Build và đưa lên Cloudflare                                                    |
| `npm run setup -- …`    | Cài đặt, chuyển dữ liệu, tạo admin (xem docs/cloudflare.md)                    |
| `npm run typecheck`     | Kiểm tra kiểu TypeScript                                                       |
| `npm run lint`          | ESLint (có type-aware rules)                                                   |
| `npm run format`        | Định dạng code bằng Prettier                                                   |
| `npm test`              | Chạy toàn bộ test backend + frontend                                           |
| `npm run test:coverage` | Test kèm báo cáo độ bao phủ                                                    |
| `npm run test:e2e`      | Test end-to-end bằng trình duyệt thật (xem [docs/testing.md](docs/testing.md)) |

## Bảo mật

- Không bao giờ commit `.dev.vars`, `.env` hay thư mục `cloudflare-data/`. Chỉ các file `*.example` (giá trị giả) được đưa lên Git.
- Xem thêm các biện pháp bảo mật trong [docs/architecture.md](docs/architecture.md) và bảng đối chiếu [docs/security-checklist.md](docs/security-checklist.md).
