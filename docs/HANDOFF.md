# Handoff · Ngọc Diệp — Lịch sử & Địa lí 6 (HK I · KNTT)

- **Thời điểm snapshot:** 2026-12-20 23:45 (+07:00)
- **Thư mục dự án:** `/Volumes/Project/01_Projects/06_VibeCoding/103_Chip_English6/ngocdiep-lichsu-dialy6`
- **Nhánh Git cục bộ:** `main` (mã nguồn + QA + docs) và `gh-pages` (`d88a6b1`, nhánh orphan sạch từ `dist-pages/`)
- **Remote cấu hình sẵn:** `https://github.com/dinhchinh82/ngocdiep-lichsu-dialy6.git`
- **URL GitHub Pages dự kiến:** `https://dinhchinh82.github.io/ngocdiep-lichsu-dialy6/`

---

## 1. Tổng kết học liệu & kiến trúc

- **Học sinh & phạm vi:** Ngọc Diệp · Lớp 6 · Học kì I · SGK **Kết nối tri thức với cuộc sống (KNTT)** — mô hình **1 web ghép Lịch sử & Địa lí 6** (luyện riêng từng phân môn + thi thử ghép 60 phút đúng chuẩn đề trường).
- **Bảo toàn 100% Đề cương gốc (`data/questions/outline.json`):** **36 câu**
  - Phân môn Lịch sử: **10 câu** (Bài 9: Câu 1–5; Bài 10: Câu 6–10 — nguyên văn đề & đáp án).
  - Phân môn Địa lí: **26 câu** (20 câu trắc nghiệm Phần I + 2 chùm Đúng/Sai 4 ý `tf_group` Phần II đã cập nhật nguyên văn 6 vị trí người dùng xác nhận ở Câu 1 Vesuvius–Pompeii và giữ nguyên chữ `mảng Nam Phi` ở Câu 2c + 4 câu tự luận 3, 4a, 4b, 5 kèm gợi ý đáp án & rubric chuẩn SGK KNTT 6).
- **6 Đề thi thử ghép 60 phút phân 3 tầng (`data/questions/mock01.json` .. `mock06.json`):** **168 câu** (6 × 28 câu = 10,0 điểm = 5,0đ Sử [12 MCQ + 2 `tf_group`] + 5,0đ Địa [12 MCQ + 2 `tf_group`]):
  - Đề 1–2 (`standard` · `green`): 21.4% – 25.0% `medium/advanced`.
  - Đề 3–4 (`plus10` · `amber`): 35.7% `medium/advanced`.
  - Đề 5–6 (`plus20` · `red`): 46.4% `medium/advanced` (khóa chặt 100% trong SGK lớp 6 HK I).
- **Bài luyện bổ trợ (`data/questions/supplemental.json`):** **16 câu** (8 `reorder` + 8 `fill` có `number-unit` & `casefold-trim` giữ dấu tiếng Việt, `examEligible: false`).
- **Câu chờ nguồn (`data/questions/pending.json`):** **0 câu** (toàn bộ chỗ khuất/mờ/thiếu lời giải đã được phụ huynh xác nhận trực tiếp trước khi biên soạn).
- **Ngữ liệu & nhóm (`data/groups.json`):** **26 nhóm** (tư liệu gốc, bảng đối chiếu HTML bọc `.table-scroll`, 4 lược đồ SVG).
- **Thẻ nhớ SRS (`data/flashcards.json`):** **36 thẻ** (14 Lịch sử + 22 Địa lí).
- **Tài nguyên đồ họa (`assets/figures/`):** **4 sơ đồ SVG trực quan chuẩn SGK** (`fig-cac-dia-mang.svg`, `fig-cau-tao-trai-dat.svg`, `fig-tu-quay-trai-dat.svg`, `fig-nui-tre-nui-gia.svg`), xác thực SHA-256 trong `data/manifest.json`, tuân thủ quy tắc chủ quyền (sơ đồ trừu tượng, không vẽ bản đồ biên giới VN sơ sài).
- **Module UI đặc thù:**
  - `#/timeline` — Dòng thời gian cổ đại tương tác (8 mốc + bộ lọc khu vực + bảng đối chiếu Trung Quốc vs Hy Lạp–La Mã).
  - `#/atlas` — Bảng tra 3 lớp Trái Đất, công cụ tính múi giờ Luân Đôn ↔ Hà Nội realtime, lược đồ 7 địa mảng, so sánh Núi trẻ vs Núi già.

---

## 2. Kết quả kiểm thử tự động 3 tầng (đã xác nhận xanh 100%)

1. **Tầng 1 (`node scripts/validate-content.mjs`):** **PASSED** — 0 lỗi, 0 cảnh báo; khớp 36 câu đề cương, 168 câu 6 đề, 4 SVG SHA-256, 0 đường dẫn `/`, 0 khóa lưu trữ môn khác.
2. **Tầng 2 (`node --test tests/unit/*.test.mjs`):** **18/18 PASS** trên 5 suites (`grading`, `session-lifecycle`, `mastery`, `exam-generator` 100 seeds, `storage-isolation`).
3. **Tầng 3 (`node tests/e2e/run-e2e.mjs` & `--root dist-pages --smoke`):** **PASS 100%** trên Chrome thật phục vụ nghiêm ngặt dưới `/ngocdiep-lichsu-dialy6/` (404 ngoài subpath):
   - 0 lỗi JS console/uncaught, 0 HTTP 404.
   - 0 tràn ngang (`scrollWidth <= innerWidth + 1`) ở cả **4 màn hình `360 / 390 / 768 / 1280px`** trên toàn bộ **11 routes**.
   - Xác minh `tf_group` GDPT 2018 & `reorder` không khóa sớm, `self_assess` không hiển thị `0/10`, modal 3 trạng thái, nút Làm lại từng câu ở `#/review`, từ chối file sao lưu khác môn (`chip-english-6`).
4. **Đóng gói (`node scripts/build-pages-artifact.mjs`):** `dist-pages/` chỉ chứa đúng 6 mục runtime (`index.html`, `.nojekyll`, `README.md`, `src`, `data`, `assets`); nhánh orphan `gh-pages` đã commit tại `d88a6b1`.

---

## 3. Ràng buộc kỹ thuật bất biến (KHÔNG được vi phạm khi mở rộng)

- **Bảo toàn `data/questions/outline.json`:** không sửa/xóa ID gốc `ls-o-01..10`, `dl-o-01..20`, `dl-o-tf1..2`, `dl-o-tl3..5`.
- **100% đường dẫn tương đối `./...`** và Hash Router (`#/...`); cấm `/data/`, `/assets/`, `history.pushState`.
- **Cô lập đủ 4 định danh Storage** (chống đụng `ngocdiep-english6`):
  - `STORAGE_KEY`: `chip_lsdl_g6_t1_v1`
  - `PREIMPORT_BACKUP_KEY`: `chip_lsdl_g6_t1_v1_preimport`
  - `BROADCAST_CHANNEL`: `chip-lsdl-g6-t1-sync`
  - `BACKUP_APP_ID`: `chip-lsdl-g6-t1`
- **Khóa phạm vi chương trình:** 100% câu hỏi thuộc SGK Lịch sử & Địa lí 6 HK I (KNTT).
- **Deploy sạch:** chỉ xuất bản `dist-pages/` lên nhánh `gh-pages` qua `git worktree`, không đẩy `scripts/`, `tests/`, `docs/`, `references/` lên Pages.

---

## 4. Việc duy nhất còn lại để lên live GitHub Pages

- Trên GitHub chưa tồn tại repo `dinhchinh82/ngocdiep-lichsu-dialy6` và token `gh` CLI cục bộ đã hết hạn.
- Sau khi tạo repo trống `ngocdiep-lichsu-dialy6` (Public) tại `https://github.com/new` (hoặc chạy `gh auth login -h github.com`), chạy:
  ```bash
  cd /Volumes/Project/01_Projects/06_VibeCoding/103_Chip_English6/ngocdiep-lichsu-dialy6
  git push -u origin main && git push -u origin gh-pages
  ```
- Sau đó vào **Settings → Pages → Build and deployment** chọn `Deploy from a branch` → Branch `gh-pages` → Folder `/ (root)` và mở `https://dinhchinh82.github.io/ngocdiep-lichsu-dialy6/`.
