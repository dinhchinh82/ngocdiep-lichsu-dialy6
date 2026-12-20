# Ngọc Diệp · Lịch sử & Địa lí 6 (Học kì I · KNTT)

Ứng dụng web ôn tập tĩnh cho **Ngọc Diệp (Lớp 6)** theo đúng **Đề cương ôn tập Học kì I môn Lịch sử & Địa lí 6** (bộ SGK **Kết nối tri thức với cuộc sống**), dựng theo kiến trúc chuẩn V2 không phụ thuộc thư viện ngoài.

## Tính năng nổi bật

- **Bám sát 100% đề cương gốc (`data/questions/outline.json`):**
  - **Phân môn Lịch sử:** Bài 9 (*Trung Quốc từ thời cổ đại đến thế kỉ VII*) và Bài 10 (*Hy Lạp và La Mã cổ đại*) — trọn bộ 10 câu hỏi & đáp án.
  - **Phân môn Địa lí:** 4 chủ điểm (*Chuyển động tự quay quanh trục của Trái Đất*, *Cấu tạo Trái Đất & Các mảng kiến tạo*, *Quá trình nội sinh – ngoại sinh & Hiện tượng tạo núi*, *Núi lửa và động đất*) — trọn bộ 20 câu trắc nghiệm + 2 chùm Đúng/Sai 4 ý (`tf_group`) + 4 câu tự luận có rubric chấm chéo chuẩn SGK.
- **Module học đặc thù hai phân môn:**
  - **Dòng thời gian tương tác (`#/timeline`):** Lọc mốc lịch sử Trung Quốc, Hy Lạp, La Mã cổ đại và bảng đối chiếu nền văn minh.
  - **Bảng tra Trái Đất & Địa mảng (`#/atlas`):** Mặt cắt 3 lớp cấu tạo Trái Đất, sơ đồ tự quay & công cụ tính múi giờ Luân Đôn ↔ Hà Nội, lược đồ sạch 7 địa mảng kiến tạo, so sánh Núi trẻ vs Núi già.
  - **Thẻ nhớ SRS (`#/flashcards`):** 36 thẻ khái niệm, mốc năm, số liệu cốt lõi.
- **6 Đề thi thử ghép 60 phút (10 điểm = 5đ Sử + 5đ Địa) phân 3 tầng độ khó:**
  - Đề 1–2: **Mức chuẩn** (sát đề cương)
  - Đề 3–4: **Khá · +10% độ khó** (~35% câu vận dụng / phân tích)
  - Đề 5–6: **Nâng cao · +20% độ khó** (~45% câu tổng hợp / suy luận trong đúng giới hạn SGK lớp 6 HK I)
  - Hỗ trợ đầy đủ dạng **Đúng/Sai 4 ý a/b/c/d (`tf_group`)** chấm điểm lũy tiến chuẩn GDPT 2018 (`10% / 25% / 50% / 100%`).
- **Cô lập dữ liệu hoàn toàn trên GitHub Pages:** Dùng riêng `chip_lsdl_g6_t1_v1`, không ảnh hưởng tiến độ môn Tiếng Anh (`ngocdiep-english6`).

## Chạy cục bộ

```bash
python3 -m http.server 8000
# Mở http://localhost:8000/
```

## Liên kết GitHub Pages

- `https://dinhchinh82.github.io/ngocdiep-lichsu-dialy6/`
