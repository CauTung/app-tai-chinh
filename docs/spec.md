# Đặc tả kỹ thuật — Sổ Thu Chi Gia Đình & 2 Tiệm (`app-tai-chinh`)

> **Tài liệu sống (Living Spec):** Mô tả kiến trúc hiện tại, quy tắc nghiệp vụ cốt lõi, lược đồ dữ liệu và hợp đồng API của hệ thống. Các tính năng mới hoặc spec con sau này sẽ được bổ sung vào mục [8. Danh sách Spec con (Sub-specs)](#8-danh-sách-spec-con-sub-specs) hoặc tách file trong `docs/specs/` và liên kết về đây.

---

## 1. Mục tiêu & Phạm vi

Ứng dụng PWA phục vụ **2 người dùng cố định** (`Vợ` / `Chồng`) quản lý đồng thời:
1. **Tiệm 1 (Tại nhà):** Tiệm Móng – Mi – Gội đặt tại nhà, có một số chi phí dùng chung với gia đình (điện nước, vật tư tiêu hao, giặt giũ, internet, tiền thuê nhà).
2. **Tiệm 2:** Tiệm thuê mặt bằng riêng, chi phí tách biệt (tiền nhà, lương/hoa hồng nhân viên, điện nước, vật tư).
3. **Gia đình:** Lương văn phòng, thu nhập khác và chi tiêu sinh hoạt/con cái.

---

## 2. Kiến trúc tổng thể & Tech Stack

- **Frontend / PWA:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Web App Manifest (`src/app/manifest.ts`) + Service Worker (`public/sw.js`).
- **Backend:** Next.js Route Handlers (`/api/v1/*`), validate input bằng `zod`.
- **Database:** PostgreSQL 16+ (Supabase hoặc Docker local) + `pg` (`node-postgres`) + Drizzle ORM (`src/db/schema.ts`).
- **Auth & Bảo vệ route:** `bcryptjs` + JWT `HS256` (`jose`) lưu trong HTTP-only cookie `fam_session` (thời hạn 180 ngày), kiểm tra tập trung tại `src/proxy.ts` và `requireSession()` trong từng API route.
- **Triển khai:** Vercel (region `bom1` cấu hình trong `vercel.json`) kết nối PostgreSQL qua `DATABASE_URL`; biến môi trường múi giờ `APP_TIMEZONE=Asia/Ho_Chi_Minh`.

---

## 3. Mô hình nghiệp vụ cốt lõi (Domain Rules)

### 3.1. Ledger + Allocation Projection (`src/lib/domain/allocations.ts`)
Hệ thống tách riêng **sổ gốc dòng tiền (`transactions`)** và **bảng phân bổ P&L (`transaction_allocations`)**:
- **`transfer` (Chuyển nội bộ):** Ghi nhận trong `transactions`, **không sinh dòng trong `transaction_allocations`** và không tính vào doanh thu/chi phí P&L.
- **`income` / `expense`:**
  1. **Chia theo thực thể (`entity`):**
     - `shop1`, `shop2`, `family`: 100% vào thực thể đó (`pct_applied = 100`).
     - `shared`: Chia theo tỷ lệ `shop1_pct / shop2_pct / family_pct` từ `allocation_rules` của danh mục (tổng 3 bên bắt buộc = `100%`). Phần dư làm tròn dồn vào thực thể cuối cùng có `pct > 0`.
  2. **Phân bổ theo nhiều tháng (`amortize_months` từ `1` đến `24`):**
     - Chia đều số tiền của từng thực thể qua `N` tháng liên tiếp bắt đầu từ tháng của `txn_date` (`target_month` luôn là ngày `01` của tháng).
     - **Zero-Drift Rounding:** Phần dư `sliceAmount % N` được cộng vào tháng đầu tiên (`offset = 0`), đảm bảo `SUM(allocated_amount) === transaction.amount`.
  3. **Tính bất biến lịch sử:** Thay đổi tỷ lệ `%` trong Cài đặt chỉ áp dụng cho giao dịch mới (hoặc khi sửa lại giao dịch cũ); giao dịch cũ giữ nguyên snapshot đã lưu trong `transaction_allocations`.

### 3.2. Dòng tiền thực vs Lãi/Lỗ (P&L)
- **P&L tháng (`entities`, `top_expenses`):** Tổng hợp từ `transaction_allocations` theo `target_month = YYYY-MM-01` (loại bỏ `deleted_at IS NOT NULL`).
- **Tích lũy ròng Gia đình:**
  - `total_business_profit = shop1.net_profit + shop2.net_profit`
  - `family_net_savings = total_business_profit + family.net_profit`
- **Dòng tiền thực (`cashflow`):** Tổng hợp trực tiếp từ `transactions` (`type IN ('income', 'expense')`) theo `txn_date` trong tháng, tách theo `payment_method` (`cash` / `bank`).

### 3.3. Quỹ giữ chỗ (`src/lib/domain/reserve-fund.ts`)
- Áp dụng cho các `recurring_rules` đang bật (`is_active = true`), loại `expense`, chu kỳ `interval_months > 1` (ví dụ tiền nhà Tiệm 2 trả 2 tháng/lần, tiền nhà T1+Nhà trả 3 tháng/lần).
- So sánh số tháng còn lại tới `next_due_date` so với `referenceMonth` để tính `reserved_so_far` cần trích giữ tính đến tháng đang xem.

### 3.4. Chống nhập trùng mềm (Soft Duplicate Guard)
- Khi tạo giao dịch `expense` (`POST /api/v1/transactions`) với `force = false`, nếu trong **30 phút** gần nhất đã có giao dịch chi cùng `amount` và `category_id` chưa bị xóa, API trả `409 DUPLICATE_SUSPECTED` kèm thông tin giao dịch trùng để người dùng xác nhận lưu tiếp (`force = true`) hoặc hủy.

---

## 4. Lược đồ Database (`sql/schema.sql` & `src/db/schema.ts`)

| Bảng | Vai trò chính |
| --- | --- |
| `users` | 2 tài khoản cố định (`husband`, `wife`), `password_hash`, `role`, `default_entity`. |
| `categories` | Danh mục thu/chi (`slug`, `icon`, `default_entity`, `ask_shop_picker`, `default_amortize_months`, `sort_order`, `is_active`). |
| `allocation_rules` | Quy tắc chia tỷ lệ `%` (`shop1_pct`, `shop2_pct`, `family_pct`, ràng buộc tổng = `100`) theo `category_id`. |
| `transactions` | Sổ gốc dòng tiền (`txn_date`, `type`, `entity`, `category_id`, `amount`, `payment_method`, `amortize_months`, `service_breakdown`, `note`, `source`, `deleted_at`). |
| `transaction_allocations` | Bảng chiếu P&L (`transaction_id`, `target_month`, `entity`, `allocated_amount`, `pct_applied`). |
| `recurring_rules` | Mẫu thu/chi định kỳ (`interval_months`, `amortize_months`, `day_of_month`, `next_due_date`, `is_active`). |
| `app_settings` | Cấu hình key-value (tham số hệ thống). |
| `babysitter_logs` | Bảng lưu vết chấm công bác đón con (API backend giữ tương thích ngược; UI hiện đã chuyển sang khoản định kỳ hàng tháng). |

---

## 5. Hợp đồng API (`/api/v1/*`)

Mọi API (trừ `/api/v1/auth/login`, `/api/v1/auth/logout`) yêu cầu cookie `fam_session` hợp lệ; lỗi trả về dạng chuẩn `{ error: { code, message, details } }`.

| Endpoint | Phương thức | Chức năng |
| --- | --- | --- |
| `/api/v1/auth/login` | `POST` | Đăng nhập (kèm sliding-window rate limit theo IP + tài khoản), cấp cookie `fam_session` và trả kèm `user.theme` đã lưu. |
| `/api/v1/auth/logout` | `POST` | Xóa cookie phiên. |
| `/api/v1/auth/me` | `GET` | Lấy thông tin user từ JWT cookie (0 query DB). |
| `/api/v1/bootstrap` | `GET` | Tải danh mục (kèm `is_active` để UI nhập nhanh lọc active và sheet sửa giữ được danh mục cũ đã ẩn), quy tắc chia, 5 giao dịch hôm nay (`?lite=1` bỏ qua `recent_today`). |
| `/api/v1/transactions` | `GET`, `POST` | Tra cứu sổ gốc (lọc `month`, `txn_date` chuẩn lịch, `entity`, `type`, `source`, cursor) hoặc drill-down P&L (`allocated_entity`); tạo giao dịch (kiểm tra khớp `category.type`) + sinh `transaction_allocations`. |
| `/api/v1/transactions/[id]` | `PATCH`, `DELETE` | Sửa giao dịch (kiểm tra khớp `category.type`, tái tạo `transaction_allocations` trong transaction DB) hoặc xóa mềm (`deleted_at`) kèm xóa dòng `transaction_allocations`. |
| `/api/v1/shift-close` | `POST` | Chốt ca cuối ngày (`shop1`/`shop2`), tách thành tối đa 2 giao dịch (`cash`, `bank`) dưới danh mục `shop_revenue`, lưu `service_breakdown` không nhân đôi. |
| `/api/v1/dashboard` | `GET` | Trả P&L tháng hiện tại vs tháng trước, tổng hợp cashflow TM/CK, quỹ giữ chỗ và Top 5 khoản chi theo giỏ. |
| `/api/v1/recurring` | `GET`, `POST` | Danh sách và tạo mới khoản định kỳ (kiểm tra khớp `category.type` và `allocation_rules` nếu `entity = shared`). |
| `/api/v1/recurring/[id]` | `PATCH`, `DELETE` | Cập nhật hoặc tắt khoản định kỳ. |
| `/api/v1/recurring/[id]/confirm` | `POST` | Xác nhận đến kỳ có khóa `FOR UPDATE` + đối chiếu `expected_next_due_date` (`409 ALREADY_CONFIRMED` nếu bấm đúp): tạo giao dịch thực tế + sinh phân bổ + đẩy `next_due_date` sang kỳ kế tiếp. |
| `/api/v1/settings/categories` | `GET`, `POST` | Quản lý danh mục thông minh. |
| `/api/v1/settings/categories/[id]` | `PATCH` | Sửa / ẩn / hiện danh mục (tự tạo rule `50/0/50` nếu chuyển sang `shared`). |
| `/api/v1/settings/allocations/[categoryId]` | `PUT` | Cập nhật tỷ lệ `%` chia giỏ `shared` (bắt buộc tổng = `100`). |
| `/api/v1/settings/app` | `PATCH` | Cập nhật tham số trong `app_settings`. |
| `/api/v1/settings/theme` | `GET`, `PUT` | Đọc và lưu tông màu giao diện riêng theo tài khoản (`user_theme:<user_id>` trong `app_settings`). |
| `/api/v1/babysitter*` | `GET`, `POST`, `DELETE` | Endpoint legacy chấm công / thanh toán đón con. |

---

## 6. Màn hình & Trải nghiệm người dùng (Mobile-First PWA)

1. **`/` — Nhập nhanh:** Nhập tiền chế độ `x1.000đ` (có nút đổi nhập nguyên số & nút xóa `X`), lưới danh mục thông minh, tự hỏi `Tiệm 1` / `Tiệm 2` khi cần, nhớ phương thức thanh toán gần nhất, ô **Ghi chú nhanh** ngay bên ngoài, tùy chọn ngày/chia `1–24` tháng/đổi giỏ có badge nhắc và tự đồng bộ ngày hôm nay khi mở lại PWA qua ngày mới, 5 giao dịch gần nhất hôm nay và nút mở **Sổ giao dịch gốc toàn tháng**.
2. **`/shift-close` — Chốt ca cuối ngày:** Chọn Tiệm 1 / Tiệm 2, nhập Tiền mặt + Chuyển khoản, tách ước lượng Móng / Mi / Gội (cảnh báo khi lệch > 50.000đ), hiển thị các ca đã chốt trong ngày để tránh nhập đúp.
3. **`/dashboard` — Báo cáo Lỗ / Lãi:** Bộ chọn tháng + nút về `Tháng này`, thẻ Tích lũy ròng kèm % MoM, 3 thẻ P&L có drawer drill-down (lọc Tất cả/Chi/Thu, xem ghi chú, phân trang `Xem thêm`, chạm để sửa), khối dòng tiền thực TM/CK + nút mở sổ giao dịch, hộp cảnh báo Quỹ giữ chỗ, Top 5 chi tiêu.
4. **`/tasks` — Khoản định kỳ:** Tóm tắt số khoản quá hạn/sắp đến hạn, xác nhận 1 chạm và sửa số tiền thực tế (có preview `formatVND`).
5. **`/settings` — Cài đặt hệ thống:** Mục **Giao diện & Tông màu** (10 bảng màu tâm trạng gồm 6 tông sáng + 4 tông tối/vũ trụ trong đó có `Galaxy Mây Sao` và `Galaxy Ngân Hà`, đổi tức thì và lưu riêng từng tài khoản), thanh trượt 0–100% chia giỏ `shared` đối xứng (nút chuyển trạng thái `Lưu thay đổi` khi có chỉnh sửa), quản lý danh mục (thêm/sửa/ẩn-hiện), quản lý khoản định kỳ (thêm/sửa/bật-tắt).
6. **`/login` — Đăng nhập:** Chọn nhanh `Vợ` / `Chồng` và nhập mật khẩu.

---

## 7. Ràng buộc kỹ thuật & Kiểm thử

- **Serverless DB & Bảo mật Supabase:** Trên Vercel dùng `max: 2`, `idleTimeoutMillis: 3000`, `allowExitOnIdle: true`, bắt sự kiện `pool.on("error")` để tránh sập worker hoặc tràn session Supabase. Toàn bộ 8 bảng trong schema `public` bật `ROW LEVEL SECURITY` và thu hồi quyền `anon`/`authenticated` (chặn PostgREST Data API; app Next.js kết nối bằng `pg` qua Supavisor Transaction Pooler). Toàn bộ route áp dụng security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) và `/api/*` trả `Cache-Control: private, no-store, max-age=0`.
- **Kiểm tra DB chỉ-đọc:** Dùng `npm run db:audit` (hoặc `npm run db:audit -- --prod --json` khi có `PROD_DATABASE_URL`) để đối soát nhanh schema, RLS, index, Zero-Drift và bất thường dữ liệu.
- **Lệnh kiểm tra bắt buộc trước khi deploy:**
  - `npm test` (`vitest run`)
  - `npx tsc --noEmit`
  - `npm run lint`
  - `npm run build`

---

## 8. Danh sách Spec con (Sub-specs)

Mục này dùng để liệt kê và mở rộng các spec nhỏ khi bổ sung tính năng hoặc thay đổi nghiệp vụ về sau:

| Mã | Tên spec con | Trạng thái | Ghi chú / Liên kết |
| --- | --- | --- | --- |
| `SPEC-001` | Core Ledger, Allocation & 2-Shop PWA | Đã triển khai | Tài liệu chính ở các mục 1–7 phía trên |
| `SPEC-002` | Hardening Serverless Pool, Error Handling & Mobile UX Polish | Đã triển khai | Commit `33f51f3`, `1b462b1` (chi tiết trong [CHANGELOG.md](../CHANGELOG.md)) |
| `SPEC-003` | Bảo mật DB/HTTP, Toàn vẹn API & Cải tiến UX Nhập nhanh | Đã triển khai | [SPEC-003-security-hardening-and-ux-polish.md](specs/SPEC-003-security-hardening-and-ux-polish.md) |
| `SPEC-004` | Cài đặt chọn Màu / Tông giao diện theo tâm trạng (Mood Themes) | Đã triển khai | [SPEC-004-mood-themes.md](specs/SPEC-004-mood-themes.md) |
| _Template_ | Mẫu tạo spec con mới | — | [\_template.md](specs/_template.md) |
