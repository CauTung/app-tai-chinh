# Changelog

Tài liệu ghi nhận các thay đổi đáng chú ý của dự án **Sổ Thu Chi Gia Đình & 2 Tiệm (`app-tai-chinh`)**.
Định dạng theo chuẩn [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/).

## [Unreleased]

### Security
- **Khóa Supabase RLS & Data API (`SPEC-003`):** Bật `ROW LEVEL SECURITY` và thu hồi toàn bộ quyền `anon`/`authenticated` cho cả 8 bảng `public` trên Supabase production và đồng bộ vào `sql/schema.sql`.
- **Security Headers & No-Store API (`next.config.ts`, `src/proxy.ts`):** Bổ sung `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` toàn site và `Cache-Control: private, no-store, max-age=0` cho toàn bộ `/api/*`.
- **Rate limit đăng nhập (`src/lib/rate-limit.ts`, `POST /api/v1/auth/login`):** Thêm sliding-window rate limiter theo IP + tài khoản (tối đa 8 lần sai / 15 phút, trả `429` kèm `Retry-After`).

### Added
- **Cài đặt Màu / Tông giao diện theo tâm trạng (`SPEC-004`):**
  - Thêm 10 bảng màu preset (6 tông sáng: `Xanh Ngọc`, `Hồng Phấn`, `Tím Lavender`, `Kem Đào`, `Xanh Matcha`, `Xanh Biển`; 2 tông tối dịu mắt: `Đêm Đầy Sao`, `Tím Hoàng Hôn`; và 2 tông vũ trụ kính mờ: `Galaxy Mây Sao` với nền mây sao vàng `/themes/galaxy-cloud.jpg` và `Galaxy Ngân Hà` với nền tinh vân tím–hồng–xanh + sao lấp lánh) trong mục accordion **Giao diện & Tông màu** ở `/settings`.
  - Đồng bộ riêng theo từng tài khoản (`Vợ` / `Chồng`) qua API `GET/PUT /api/v1/settings/theme` lưu vào `app_settings` (`user_theme:<user_id>`, không cần migration DB) và trả kèm khi đăng nhập (`POST /api/v1/auth/login`).
  - Hỗ trợ chống nhấp nháy (FOUC-free) qua inline init script + `localStorage` (`fam_theme`), tự cập nhật `color-scheme` / `<meta name="theme-color">` cho PWA, đồng bộ đa tab (`storage` event), và chuyển toàn bộ 6 màn hình cùng component dùng chung sang semantic theme tokens trong `globals.css`.
  - Bổ sung unit test cho `src/lib/theme.ts` (`src/lib/__tests__/theme.test.ts`).
- **Script kiểm tra DB chỉ-đọc (`npm run db:audit`, `src/db/audit.ts`):** Kiểm tra toàn vẹn Zero-Drift, RLS/quyền `anon`, index/constraint, bất thường dữ liệu và thống kê bảng trong giao dịch `READ ONLY`.
- **Unit tests bổ sung:** Thêm test cho rate limiter (`src/lib/__tests__/rate-limit.test.ts`) và bộ parse tham số ngày/tháng (`src/lib/__tests__/api-response.test.ts`).
- **Tài liệu dự án:** Chuẩn hóa quy trình Spec-Driven Development (`docs/spec.md`, `docs/specs/SPEC-003-security-hardening-and-ux-polish.md`, `docs/specs/_template.md`, `CHANGELOG.md`, `AGENTS.md`).

### Changed
- **Schema & Indexes (`sql/schema.sql`, `src/db/schema.ts`, Supabase):** Bổ sung ràng buộc `UNIQUE (transaction_id, target_month, entity)`, 4 index khóa ngoại (`transactions.category_id`, `transactions.user_id`, `recurring_rules.category_id`, `babysitter_logs.settled_transaction_id`), index keyset `(txn_date DESC, id DESC)`, `(source, txn_date DESC, id DESC)` và `recurring_rules(next_due_date, id) WHERE is_active = TRUE`.
- **Cải tiến UX Nhập nhanh & Chỉnh sửa (`src/app/page.tsx`, `EditTransactionSheet`):** Đưa ô ghi chú nhanh ra ngoài ngay dưới nút Tiền mặt/Chuyển khoản, nhớ phương thức thanh toán gần nhất, tự làm mới ngày hôm nay khi mở lại PWA qua ngày mới (`visibilitychange`), hỗ trợ chọn nhanh `1, 2, 3, 6, 12` tháng và nhập tùy chỉnh `1–24` tháng phân bổ.
- **Thu gọn mặc định (accordion)** cho 3 mục trong `/settings` (`Tỷ lệ chia giỏ Chung`, `Danh mục thông minh`, `Quản lý khoản định kỳ`), bấm tiêu đề để mở rộng từng mục.
- **Đồng bộ seed & dọn dẹp:** Bỏ `babysitter_evening` khỏi `sql/seed.sql`, đặt ngày lương định kỳ mặc định mùng 10 trong `src/db/seed.ts`, bỏ query `app_settings` thừa ở `/api/v1/bootstrap`, chuyển `vitest.config.ts` → `vitest.config.mts` (`import.meta.dirname`) và xóa 5 file SVG starter thừa trong `public/`.

### Fixed
- **Chống xác nhận đúp khoản định kỳ (`POST /api/v1/recurring/[id]/confirm`, `src/app/tasks/page.tsx`):** Khóa hàng bằng `SELECT ... FOR UPDATE` và đối chiếu `expected_next_due_date` (trả `409 ALREADY_CONFIRMED`).
- **Validate chặt backend:** Kiểm tra khớp `category.type === type` và ngày hợp lệ theo lịch (`parseDateParam`) trên tạo/sửa giao dịch, khoản định kỳ, chốt ca và query `txn_date`; xóa kèm dòng `transaction_allocations` khi xóa mềm giao dịch; fallback danh mục `kids` cho endpoint legacy `/api/v1/babysitter/settle`.
- **Lỗi UI/UX:** Nâng `ToastProvider` lên `z-[70]` không bị `EditTransactionSheet` (`z-[60]`) che; giữ được danh mục cũ đã ẩn khi sửa giao dịch cũ; chặn phím `Escape` đóng kép `TransactionLedgerSheet`; chống race condition đổi tab lọc trong drawer P&L ở `/dashboard`; chặn gọi API khi ô ngày bị xóa trống ở `/shift-close`.
- **Dọn dữ liệu test production:** Xóa mềm giao dịch lương test `id=5` (`2027-01-10`), dọn 2 dòng allocation thừa của giao dịch đã xóa mềm (`id=1`, `id=5`) và cập nhật `day_of_month = 10` cho khoản định kỳ lương văn phòng.

---

## [0.1.3] - 2026-12-18

### Fixed
- **Cài đặt tỷ lệ phân bổ (`src/app/settings/page.tsx`):** Giữ cố định thang `0–100%` cho cả hai thanh trượt **Tiệm 1** và **Tiệm 2**, kẹp đối xứng tổng 3 bên bằng `100%` để kéo thanh Tiệm 2 không làm co thang đo hoặc nhảy nút kéo của Tiệm 1 (`1b462b1`).
- **Kết nối DB Serverless & xử lý lỗi API (`33f51f3`):**
  - Thêm `pool.on("error", ...)` trong `src/db/index.ts`, giới hạn `max: 2`, `idleTimeoutMillis: 3000`, `allowExitOnIdle: true` khi chạy trên Vercel và giữ singleton `globalForDb.pgPool` ở mọi môi trường để tránh lỗi tràn kết nối Supabase pooler (`53300` / `EMAXCONNSESSION`).
  - Thêm `vercel.json` cấu hình region `bom1`.
  - Bổ sung `readJsonBody()`, `parseMonthParam()`, map lỗi PostgreSQL `22007` / `22008` / `22P02` về `400 VALIDATION_ERROR` và xử lý `503 DB_POOL_EXHAUSTED` / `DB_CONNECTION_ERROR` trong `src/lib/api-response.ts`.
  - Kiểm tra ngày hợp lệ theo lịch trong `parseDateYMD()` (chặn ngày không tồn tại như `2026-02-31`).
  - Kiểm tra danh mục giỏ `shared` phải có `allocation_rules` khi tạo/sửa khoản định kỳ.
  - Sửa phân trang keyset `(txn_date, id)` cho `GET /api/v1/transactions` và tối ưu truy vấn dashboard (`getPnlForMonths`, `getTopExpensesBreakdown`).
- **PWA & Client API (`33f51f3`):**
  - Cập nhật `public/sw.js` (`fam-finance-v2`), chỉ cache static assets cùng `self.location.origin`.
  - Bổ sung thông báo lỗi mạng tiếng Việt khi `fetch` thất bại trong `src/lib/client-api.ts`.
- **Lỗi UI/form (`33f51f3`):**
  - Sửa lỗi đổi loại `Thu / Chi / Chuyển nội bộ` trong `EditTransactionSheet` vẫn giữ danh mục cũ không khớp loại.
  - Sửa lỗi modal thêm khoản định kỳ trong `/settings` chọn nhầm danh mục `Thu` mặc định khi đang ở loại `Chi`.
  - Sửa hiển thị `<input type="month">` bị cắt trên mobile ở `/dashboard`.

### Added
- **API `GET /api/v1/auth/me`:** Trả thông tin phiên từ JWT cookie (0 query DB) và hỗ trợ `?lite=1` ở `/api/v1/bootstrap` để giảm truy vấn dư thừa khi chuyển tab.
- **Sổ giao dịch gốc toàn tháng (`TransactionLedgerSheet`):** Mở từ trang **Nhập nhanh** (`Xem sổ tháng →`) và **Báo cáo** (`Xem sổ giao dịch →`), hỗ trợ lọc theo giỏ, loại (kể cả `Chuyển nội bộ`), phân trang `Xem thêm` và chạm để sửa/xóa.
- **Cải tiến UI/UX trên các màn hình (`33f51f3`):**
  - **Nhập nhanh (`/`):** Nút xóa nhanh `X` trong `AmountInput`, nút `Thử lại` khi lỗi tải dữ liệu, badge nhắc trên thanh `Tùy chọn thêm` khi khác ngày hôm nay / chia nhiều tháng / có ghi chú.
  - **Chốt ca (`/shift-close`):** Hiển thị danh sách các ca đã chốt trong ngày đang chọn (chạm để sửa/xóa), cảnh báo nếu tiệm đã chốt trong ngày, hiển thị số tiền chênh lệch nếu tách Móng/Mi/Gội lệch > 50.000đ.
  - **Báo cáo (`/dashboard`):** Nút `Tháng này`, bộ lọc `Tất cả / Chi / Thu`, hiển thị ghi chú và phân trang `Xem thêm` trong drawer chi tiết P&L.
  - **Định kỳ & Cài đặt (`/tasks`, `/settings`):** Tóm tắt số khoản quá hạn/sắp đến, preview số tiền `formatVND`, chỉnh sửa khoản định kỳ đã có, icon ẩn/hiện danh mục (`Eye` / `EyeOff`), cảnh báo `Lưu thay đổi` khi chỉnh slider tỷ lệ, xác nhận 2 chạm khi xóa giao dịch hoặc đăng xuất.

---

## [0.1.2] - 2026-12-17

### Changed
- Chuyển khoản **đón & trông con buổi tối** từ bảng chấm công theo ngày sang khoản chi định kỳ hàng tháng thuộc danh mục `Con cái` (`kids`) trong seed và giao diện `/tasks`, `/settings` (`874e2d8`).

---

## [0.1.1] - 2026-12-13

### Changed
- Hoán đổi vai trò 2 tiệm: **Tiệm 1** là tiệm tại nhà (chia chi phí chung với Gia đình), **Tiệm 2** là tiệm thuê mặt bằng riêng (`9e9549b`).
- Thiết lập tiền thuê nhà `Tiệm 1 + Nhà` chu kỳ **3 tháng/lần** (27.000.000đ), tỷ lệ phân bổ mặc định **70% Tiệm 1 / 30% Gia đình**, và chuẩn hóa bước kéo slider tỷ lệ là `1%` (`9e9549b`, `25410b9`).

---

## [0.1.0] - 2026-12-13

### Added
- Khởi tạo ứng dụng PWA **Sổ Thu Chi Gia Đình & 2 Tiệm** (`8937e53`, `54f3346`):
  - Mô hình **Ledger + Allocation Projection** (PostgreSQL + Drizzle ORM): bảng `transactions`, `transaction_allocations`, `categories`, `allocation_rules`, `recurring_rules`, `babysitter_logs`, `users`, `app_settings`.
  - Xác thực 2 tài khoản (`husband`, `wife`) với `bcryptjs` + JWT `HS256` cookie `fam_session` (180 ngày) bảo vệ qua `src/proxy.ts`.
  - 5 màn hình chính: Nhập nhanh (`/`), Chốt ca (`/shift-close`), Báo cáo Lỗ/Lãi & Quỹ giữ chỗ (`/dashboard`), Khoản định kỳ (`/tasks`), Cài đặt (`/settings`) và Đăng nhập (`/login`).
  - Bộ unit test Vitest cho domain `allocations`, `date`, `reserve-fund`.
