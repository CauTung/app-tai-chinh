# Sổ Thu Chi Gia Đình & 2 Tiệm (PWA)

Ứng dụng quản lý dòng tiền và báo cáo lãi/lỗ (P&L) cho gia đình và 2 tiệm Móng – Mi – Gội, xây dựng theo mô hình **Ledger + Allocation Projection** (tách biệt sổ gốc dòng tiền với bảng phân bổ P&L theo tỷ lệ và theo nhiều tháng).

## Kiến trúc & Tech Stack

- **Frontend (PWA):** Next.js 16 (App Router), TypeScript, Tailwind CSS v4, Web App Manifest + Service Worker (`public/sw.js`), tối ưu cho iOS Safari & Android.
- **Backend / API:** Next.js Route Handlers (`/api/v1/*`) + Zod validation.
- **Database:** PostgreSQL 16+ (Supabase hoặc Docker) + Drizzle ORM.
- **Xác thực:** 2 tài khoản cố định (`husband`, `wife`), `bcryptjs` + JWT `HS256` lưu trong HTTP-only cookie `fam_session` (hạn 180 ngày), bảo vệ route qua `src/proxy.ts`.
- **Kiểm thử:** Vitest (`src/lib/domain/__tests__/`).

## Tính năng chính

| Route | Màn hình | Chức năng chính |
| --- | --- | --- |
| `/` | **Nhập nhanh** | Bàn phím số bật mặc định `x1.000đ`, lưới danh mục thông minh tự gợi ý giỏ & số tháng, chọn `Tiệm 1` / `Tiệm 2` khi cần, cảnh báo nhập trùng trong 30 phút (`409 DUPLICATE_SUSPECTED`), 5 giao dịch gần nhất hôm nay (chạm để sửa/xóa). |
| `/shift-close` | **Chốt ca cuối ngày** | Chọn tiệm (`Tiệm 1` / `Tiệm 2`), nhập Tiền mặt + Chuyển khoản, tùy chọn tách ước lượng Móng / Mi / Gội. |
| `/dashboard` | **Báo cáo Lỗ / Lãi** | Tích lũy ròng gia đình kèm % so tháng trước, 3 thẻ P&L độc lập (`Tiệm 1`, `Tiệm 2`, `Gia đình`) có drill-down chi tiết, dòng tiền thực TM/CK, hộp cảnh báo **Quỹ giữ chỗ**, Top 5 chi tiêu. |
| `/tasks` | **Định kỳ & Đón con** | Chấm công nhanh `+1 buổi` bác đón con buổi tối (kèm phụ thu bữa tối) & chốt thanh toán sang sổ Gia đình; xác nhận 1 chạm các khoản thu/chi định kỳ. |
| `/settings` | **Cài đặt** | Chỉnh tỷ lệ `%` chia giỏ chung `shared` (khóa tổng luôn bằng 100%), đơn giá đón con, quản lý danh mục & khoản định kỳ. |
| `/login` | **Đăng nhập** | Chọn nhanh `Vợ` / `Chồng` và nhập mật khẩu. |

## Biến môi trường

Xem mẫu tại [`.env.example`](.env.example):

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/app_tai_chinh
SESSION_SECRET=change-this-to-a-long-random-secret-at-least-32-chars
DEFAULT_HUSBAND_PASSWORD=123456
DEFAULT_WIFE_PASSWORD=123456
APP_TIMEZONE=Asia/Ho_Chi_Minh
```

## Triển khai trên Supabase + Vercel

1. **Tạo PostgreSQL trên Supabase:**
   - Tạo project mới trên [Supabase Dashboard](https://supabase.com/dashboard/projects).
   - Lấy **Connection string (URI)** (ưu tiên Session Pooler hoặc Direct Connection dạng `postgresql://...`) để gán vào `DATABASE_URL`.
2. **Khởi tạo bảng & dữ liệu mẫu vào Supabase:**
   - Đặt `DATABASE_URL`, `DEFAULT_HUSBAND_PASSWORD`, `DEFAULT_WIFE_PASSWORD` vào `.env.local` (hoặc truyền biến môi trường trực tiếp trong shell) rồi chạy:
     ```bash
     npm install
     npm run db:init
     npm run db:seed
     ```
3. **Deploy lên Vercel:**
   - Import repo `CauTung/app-tai-chinh` trên [Vercel](https://vercel.com/new).
   - Thêm các Environment Variables: `DATABASE_URL`, `SESSION_SECRET`, `APP_TIMEZONE=Asia/Ho_Chi_Minh`.
   - Deploy. Sau khi có domain HTTPS, mở bằng Safari (iPhone) hoặc Chrome (Android) → **Thêm vào màn hình chính (Add to Home Screen)** để cài thành PWA.

## Chạy Local (tùy chọn với Docker)

```bash
docker compose up -d
npm run db:init
npm run db:seed
npm run dev
```

## Kiểm tra mã nguồn

```bash
npm run test
npx tsc --noEmit
npm run lint
npm run build
```
