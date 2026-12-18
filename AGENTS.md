<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Spec-Driven Development & Changelog Workflow

1. **Tài liệu chuẩn của dự án:**
   - Spec tổng: `docs/spec.md` (kiến trúc, nghiệp vụ cốt lõi, lược đồ DB, API contract và mục lục các spec con).
   - Spec con: `docs/specs/SPEC-XXX-<ten-ngan>.md` (dùng mẫu `docs/specs/_template.md`).
   - Lịch sử thay đổi: `CHANGELOG.md` ở thư mục gốc.
2. **Luồng A — Thay đổi nghiệp vụ, tính năng mới, sửa DB schema hoặc API contract:**
   - **Bước 1:** Tạo spec con `docs/specs/SPEC-XXX-...md` (trạng thái `Draft`) và cập nhật tên spec con vào bảng mục lục của `docs/spec.md` (`Đang thực hiện`) để người dùng duyệt trước khi sửa code.
   - **Bước 2:** Sau khi được duyệt, triển khai code và chạy đủ kiểm tra (`npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`).
   - **Bước 3:** Cập nhật spec con sang `Done`, đồng bộ nội dung đã chốt vào `docs/spec.md` và ghi thay đổi vào `CHANGELOG.md`.
3. **Luồng B — Sửa bug nhỏ hoặc tinh chỉnh UI thuần túy (không đổi nghiệp vụ, DB, API):**
   - Sửa code và kiểm tra trực tiếp, không cần tạo file spec con; ghi nhận vào `CHANGELOG.md` nếu là thay đổi đáng chú ý.
