# SPEC-004: Cài đặt chọn Màu / Tông giao diện theo tâm trạng (Mood Themes)

- **Trạng thái:** Done
- **Ngày tạo:** 2026-12-26
- **Liên quan:** [Spec tổng](../spec.md)

## 1. Bối cảnh & Mục tiêu
Bổ sung tính năng chọn **màu / tông giao diện (theme)** trong mục Cài đặt (`/settings`) để người dùng (đặc biệt là Vợ) có thể đổi màu sắc ứng dụng theo tâm trạng hàng ngày mà vẫn giữ giao diện sổ thu chi sạch sẽ, dễ đọc số liệu, không ảnh hưởng tới tài khoản của người còn lại.

## 2. Quy tắc nghiệp vụ
- **10 bảng màu preset cố định (6 tông sáng + 4 tông tối / vũ trụ dịu mắt):**
  1. `teal` — **Xanh Ngọc** (*Thanh lịch*, `light`, mặc định — giữ nhận diện gốc `#0f766e`).
  2. `rose` — **Hồng Phấn** (*Ngọt ngào*, `light`, nhấn hồng cánh sen, nền phớt hồng `#fff7f9`).
  3. `lavender` — **Tím Lavender** (*Mộng mơ*, `light`, nhấn tím oải hương, nền tím khói `#f7f5ff`).
  4. `peach` — **Kem Đào** (*Ấm áp*, `light`, nhấn cam san hô/đào, nền kem sữa `#fdfaf4`).
  5. `matcha` — **Xanh Matcha** (*Thư giãn*, `light`, nhấn xanh trà matcha, nền xanh nhạt `#f4faf6`).
  6. `sky` — **Xanh Biển** (*Tươi mới*, `light`, nhấn xanh da trời trong, nền xanh băng `#f4f9ff`).
  7. `midnight` — **Đêm Đầy Sao** (*Tối dịu mắt*, `dark`, nền xanh đêm sâu `#0b1120`, nhấn xanh ngọc sáng).
  8. `plum` — **Tím Hoàng Hôn** (*Tối sang trọng*, `dark`, nền tím than ấm `#15101f`, nhấn hồng tím pastel).
  9. `galaxy` — **Galaxy Mây Sao** (*Mây sao vàng · Kính mờ vũ trụ*, `dark`, `cosmic`, nền ảnh mây sao vàng `/themes/galaxy-cloud.jpg` kết hợp thẻ kính mờ `backdrop-filter: blur` và điểm nhấn vàng sao `#f4b740`).
  10. `nebula` — **Galaxy Ngân Hà** (*Tím hồng tinh vân · Sao lấp lánh*, `dark`, `cosmic`, nền tinh vân tím–hồng–xanh lam kèm bầu trời sao sắc nét và thẻ kính mờ vũ trụ).
- **Tách riêng theo tài khoản (`Vợ` / `Chồng`):**
  - Mỗi tài khoản lưu theme riêng trong bảng `app_settings` với khóa `user_theme:<user_id>` (không ảnh hưởng tài khoản kia, không cần migration DB).
  - Giá trị không hợp lệ hoặc chưa thiết lập luôn fallback về `"teal"`.
- **Áp dụng tức thì & Không nhấp nháy (FOUC-free):**
  - Trình duyệt cache `fam_theme` trong `localStorage`.
  - Script inline nhỏ trong `<head>` đọc `localStorage` trước khi React hydrate để gán ngay `data-theme`, `data-theme-mode`, cập nhật `color-scheme` và `<meta name="theme-color">` cho PWA.
  - Khi đăng nhập (`POST /api/v1/auth/login`), hệ thống trả kèm `user.theme` và áp dụng ngay cho thiết bị đó.
  - Khi người dùng đã đăng nhập mở ứng dụng, `ThemeProvider` đồng bộ nhẹ với `GET /api/v1/settings/theme` để đảm bảo đổi màu trên máy này tự cập nhật trên máy khác; đồng thời lắng nghe sự kiện `storage` giữa nhiều tab cùng trình duyệt.
  - Khi bấm chọn tông mới trong `/settings`: đổi giao diện **tức thì (optimistic)**, lưu `localStorage`, đồng thời gửi `PUT /api/v1/settings/theme` lên DB (nếu gọi API thất bại sẽ hiển thị toast báo lỗi nhẹ, không làm gián đoạn thao tác).
- **An toàn hiển thị & Khả năng đọc số liệu tài chính:**
  - Mọi tông màu đảm bảo độ tương phản chữ chính/phụ đạt tối thiểu WCAG AA (≥ 4.5:1) và biên ô nhập liệu ≥ 3:1.
  - Màu ngữ nghĩa tài chính (**Thu** = xanh lá, **Chi** = đỏ hồng, **Cảnh báo/Quỹ giữ chỗ** = vàng cam, badge **Gia đình / Tiệm 1 / Tiệm 2 / Chung**) thích ứng rõ nét ở cả 6 tông sáng và 2 tông tối, không bị lẫn màu hay chói mắt.
  - Thuộc tính CSS `color-scheme` (`light` / `dark`) và `accent-color` đồng bộ theo theme để scrollbar, input `date`, `select` và thanh trượt native khớp giao diện.

## 3. Ảnh hưởng DB / API / UI
- **Database:**
  - **Không thay đổi lược đồ bảng (0 migration).** Tái sử dụng bảng `app_settings` hiện có với cặp key-value: `key = "user_theme:<user_id>"`, `value = <ThemeId>`.
- **API:**
  - **Mới:** `GET /api/v1/settings/theme` (yêu cầu `requireSession()`) → trả `{ theme: ThemeId }`.
  - **Mới:** `PUT /api/v1/settings/theme` (yêu cầu `requireSession()`, validate `zod` với enum 10 mã theme hợp lệ) → upsert `user_theme:<session.userId>` vào `app_settings`, trả `{ theme: ThemeId }`.
  - **Cập nhật:** `POST /api/v1/auth/login` → đọc `user_theme:<user.id>` từ `app_settings` và trả thêm `theme` trong `user` response.
- **UI/UX & Hệ thống Style:**
  - **Module mới:** `src/lib/theme.ts` định nghĩa `THEME_IDS`, `THEME_PRESETS`, `DEFAULT_THEME_ID`, `THEME_STORAGE_KEY`, helper `isValidThemeId()`, `resolveThemeId()`, `getThemePreset()`, `getThemeSettingKey(userId)`, và đoạn script khởi tạo FOUC-free.
  - **Provider mới:** `src/components/ThemeProvider.tsx` quản lý state theme toàn app, áp dụng `data-theme` / `data-theme-mode` / `<meta name="theme-color">` / `<meta name="color-scheme">`, đồng bộ từ server và giữa các tab.
  - **`src/app/globals.css`:** Định nghĩa bộ semantic CSS tokens (`--theme-page`, `--theme-surface`, `--theme-surface-subtle`, `--theme-surface-hover`, `--theme-chrome`, `--theme-border`, `--theme-border-subtle`, `--theme-ink`, `--theme-ink-secondary`, `--theme-ink-muted`, `--theme-accent-50/100/200/600/700/800/fg` và các token trạng thái tối ưu cho dark mode) cho từng `[data-theme="..."]` và map vào `@theme inline` của Tailwind v4.
  - **`src/app/layout.tsx`:** Thêm `suppressHydrationWarning` trên `<html>`, chèn inline FOUC-prevention script + `<meta name="color-scheme">`, bọc app bằng `ThemeProvider`.
  - **Chuyển đổi màu toàn app sang semantic tokens:** Cập nhật các trang và component dùng chung (`AppShell`, `BottomNav`, `AmountInput`, `ToastProvider`, `DuplicateDialog`, `EditTransactionSheet`, `TransactionLedgerSheet`, `page.tsx`, `shift-close/page.tsx`, `dashboard/page.tsx`, `tasks/page.tsx`, `settings/page.tsx`, `login/page.tsx`, `src/lib/types.ts`).
  - **`src/app/settings/page.tsx`:** Thêm mục accordion **Giao diện & Tông màu** ngay đầu trang Cài đặt, hiển thị chấm màu + tên tông hiện tại ở tiêu đề; bên trong là lưới 2 cột gồm 10 thẻ preview swatch (nền, thẻ, nút nhấn, biểu tượng trăng/sao lấp lánh, mô tả tâm trạng, trạng thái đang chọn) bấm 1 chạm đổi ngay.

## 4. Tiêu chí nghiệm thu (Acceptance Criteria)
- [x] Có đủ 10 bảng màu preset (6 sáng + 4 tối/vũ trụ gồm `Galaxy Mây Sao` và `Galaxy Ngân Hà`) trong mục **Giao diện & Tông màu** ở `/settings`, chạm 1 lần đổi màu ngay toàn bộ ứng dụng.
- [x] Reload trang / mở lại PWA không bị chớp sai màu nền (FOUC-free) và cập nhật đúng `<meta name="theme-color">` + `color-scheme`.
- [x] Đổi màu trên tài khoản `Vợ` được lưu vào `app_settings` (`user_theme:<wife_id>`), đăng nhập lại trên thiết bị khác vẫn giữ đúng màu và không ảnh hưởng tài khoản `Chồng`.
- [x] Toàn bộ 6 màn hình (`/`, `/shift-close`, `/dashboard`, `/tasks`, `/settings`, `/login`) và các bottom sheet / modal hiển thị rõ chữ, dễ đọc số liệu ở cả tông sáng lẫn tông tối / galaxy (`midnight`, `plum`, `galaxy`, `nebula`).
- [x] Bổ sung unit test cho `src/lib/theme.ts` (`src/lib/__tests__/theme.test.ts`).
- [x] `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` pass sạch không lỗi.
