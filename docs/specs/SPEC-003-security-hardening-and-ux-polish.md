# SPEC-003: Bảo mật DB/HTTP, Toàn vẹn API & Cải tiến UX Nhập nhanh

- **Trạng thái:** Done
- **Ngày tạo:** 2026-12-26
- **Liên quan:** [Spec tổng](../spec.md)

## 1. Bối cảnh & Mục tiêu
Từ kết quả kiểm tra toàn bộ repo, logs và DB production trên Supabase (`app-tai-chinh`), cần xử lý dứt điểm các rủi ro bảo mật, toàn vẹn dữ liệu và cải thiện trải nghiệm nhập liệu hàng ngày trên mobile PWA:
1. Khóa chặt bảo mật Supabase Data API (bật RLS + thu hồi quyền `anon`/`authenticated` trên toàn bộ 8 bảng `public`), bổ sung FK/composite indexes và đồng bộ schema giữa `sql/schema.sql`, `src/db/schema.ts`, `sql/seed.sql` và `src/db/audit.ts`.
2. Dọn dữ liệu test giao dịch Lương `id=5` (`2027-01-10`, `25.000.000đ`), xóa dòng phân bổ thừa của giao dịch đã xóa mềm (`id=1`, `id=5`) và chỉnh `day_of_month = 10` cho khoản định kỳ lương văn phòng.
3. Tăng cường độ chặt chẽ của backend API, security headers, tránh lỗi UX trên mobile PWA và nâng cấp luồng nhập nhanh dựa trên thói quen sử dụng thực tế.

## 2. Quy tắc nghiệp vụ
- **Bảo mật Supabase:** Toàn bộ 8 bảng `public` bật `ROW LEVEL SECURITY` (không mở policy cho `anon`/`authenticated`) và `REVOKE ALL` với `anon`/`authenticated`. Ứng dụng Next.js tiếp tục kết nối trực tiếp qua PostgreSQL role `postgres` (Supavisor Transaction Pooler).
- **Toàn vẹn giao dịch & phân bổ:**
  - `POST/PATCH /api/v1/transactions` và `POST/PATCH /api/v1/recurring` bắt buộc kiểm tra danh mục tồn tại và `category.type === type` (với giao dịch `income`/`expense`), đồng thời validate ngày hợp lệ theo lịch (`parseDateYMD`).
  - `DELETE /api/v1/transactions/[id]` xóa mềm `transactions.deleted_at = NOW()` và xóa luôn các dòng tương ứng trong `transaction_allocations` để bảng chiếu P&L luôn sạch.
  - `transaction_allocations` bổ sung ràng buộc `UNIQUE (transaction_id, target_month, entity)`.
- **Chống xác nhận đúp khoản định kỳ (`POST /api/v1/recurring/[id]/confirm`):**
  - Khóa hàng bằng `SELECT ... FOR UPDATE` trong DB transaction.
  - Hỗ trợ tham số tùy chọn `expected_next_due_date` (`YYYY-MM-DD`): nếu khác `rule.nextDueDate` hiện tại (đã được xác nhận bởi thiết bị khác hoặc bấm đúp), trả `409 ALREADY_CONFIRMED`.
- **Chống lọc nhầm trên `GET /api/v1/transactions`:** Nếu client gửi tham số `txn_date` không hợp lệ (không đúng `YYYY-MM-DD` hoặc ngày không tồn tại theo lịch), trả `400 VALIDATION_ERROR` thay vì âm thầm rơi về lọc theo tháng.
- **Tối ưu & Bảo mật HTTP:**
  - Security headers toàn site trong `next.config.ts` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`).
  - Toàn bộ `/api/*` trả `Cache-Control: private, no-store`.
  - `/api/v1/bootstrap` bỏ query bảng `app_settings` thừa và hỗ trợ trả kèm danh mục đã ẩn (qua `include_inactive=1` hoặc field phụ cho sheet sửa giao dịch cũ không bị trống danh mục).
  - Bổ sung giới hạn tốc độ đăng nhập (in-memory sliding window theo IP + username) ở `POST /api/v1/auth/login` để giảm rủi ro dò mật khẩu cơ bản.

## 3. Ảnh hưởng DB / API / UI
- **Database (Supabase Production + `sql/schema.sql` + `src/db/schema.ts` + `sql/seed.sql` + `src/db/seed.ts`):**
  - Bật RLS + `REVOKE ALL` với `anon`, `authenticated` trên 8 bảng `public`.
  - Thêm các index/constraint:
    - `UNIQUE (transaction_id, target_month, entity)` trên `transaction_allocations` (`uq_alloc_txn_month_entity`).
    - `idx_txn_date_id_active` trên `transactions (txn_date DESC, id DESC) WHERE deleted_at IS NULL` (thay/bổ trợ keyset pagination).
    - `idx_txn_category_id`, `idx_txn_user_id`, `idx_txn_source_date_active` trên `transactions`.
    - `idx_recurring_category_id`, `idx_recurring_active_due` trên `recurring_rules`.
    - `idx_babysitter_settled_txn_id` trên `babysitter_logs`.
  - Dọn dữ liệu test: xóa mềm `transactions.id = 5`, dọn `transaction_allocations` của các giao dịch đã `deleted_at IS NOT NULL`, cập nhật `recurring_rules.id = 1` (`day_of_month = 10`).
  - Đồng bộ `sql/seed.sql` bỏ `babysitter_evening`, cập nhật `src/db/seed.ts` đặt `dayOfMonth = 10` cho lương văn phòng, và fallback `babysitter/settle` sang `kids` nếu không có slug cũ.
  - Bổ sung kiểm tra `rls_enabled` và quyền `anon`/`authenticated` vào `src/db/audit.ts`.
- **API:**
  - `POST /api/v1/recurring/[id]/confirm`: hỗ trợ `expected_next_due_date` + khóa `FOR UPDATE`.
  - `POST /api/v1/transactions`, `PATCH /api/v1/transactions/[id]`, `POST /api/v1/recurring`, `PATCH /api/v1/recurring/[id]`: validate `category.type === type` và `parseDateYMD`.
  - `GET /api/v1/transactions`: validate `txn_date` chặt chẽ.
  - `DELETE /api/v1/transactions/[id]`: xóa kèm `transaction_allocations`.
  - `GET /api/v1/bootstrap`: bỏ query `app_settings` thừa; trả thêm danh mục không còn hoạt động với cờ `is_active` để UI lọc ở lưới nhập nhanh nhưng vẫn hiển thị khi sửa giao dịch cũ.
  - `POST /api/v1/auth/login`: thêm rate-limit nhẹ theo IP + username.
- **UI/UX:**
  - `ToastProvider`: nâng `z-[70]` để không bị che bởi `EditTransactionSheet` (`z-[60]`).
  - `TransactionLedgerSheet`: truyền cờ `disableEscape` (hoặc không bắt `Escape` khi sheet sửa đang mở đè).
  - `dashboard/page.tsx`: thêm request counter / `AbortController` cho `fetchDrillDown` tránh race condition khi đổi tab lọc nhanh.
  - `shift-close/page.tsx`: chặn gọi API khi ô ngày bị xóa trống (`!txnDate`).
  - `page.tsx` (Nhập nhanh) & `shift-close/page.tsx`: tự đồng bộ `txnDate` về hôm nay khi PWA mở lại từ nền qua ngày mới (`visibilitychange`) nếu người dùng chưa sửa tay sang ngày khác; đưa ô **Ghi chú nhanh** ra ngay dưới Tiền mặt/Chuyển khoản; nhớ phương thức thanh toán gần nhất trong `localStorage` để tránh nhập nhầm; cho phép chọn thêm số tháng phân bổ `1–24` (nút nhanh `1, 2, 3, 6, 12` + ô số tùy chọn) ở Nhập nhanh và `EditTransactionSheet`.
  - `tasks/page.tsx`: gửi kèm `expected_next_due_date` khi xác nhận định kỳ.
  - Hạ tầng: đổi `vitest.config.ts` → `vitest.config.mts`, xóa 5 file SVG mặc định thừa trong `public/`, bổ sung unit test cho các helper mới.

## 4. Tiêu chí nghiệm thu (Acceptance Criteria)
- [x] Supabase `get_issues(type="all", severity="warning")` trả về **0 issue** (đã khóa toàn bộ 8 lỗi critical RLS và bổ sung đủ 4 FK index).
- [x] Dữ liệu production sạch: `id=5` đã xóa mềm, `soft_deleted_txn_allocs = 0`, `recurring_rules.id = 1` có `day_of_month = 10` và `next_due_date = 2027-01-10`.
- [x] Toàn bộ luồng API & UI đáp ứng đầy đủ quy tắc ở mục 2–3.
- [x] `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` pass sạch không lỗi và không còn cảnh báo Vite config.
