import { escapeHtml } from '../utils/sanitize.js';
import { computeProgressAnalytics } from '../domain/mastery.js';
import { renderActiveSessionBanner, bindActiveSessionBanner, renderAccuracyBadge } from './components.js';

export function renderHome(container, ctx) {
  const { bank, state, clock } = ctx;
  const stats = computeProgressAnalytics(state, bank, clock);
  const name = state.settings?.displayName || 'Ngọc Diệp';

  const nextAction = state.activeSession
    ? { title: 'Tiếp tục bài đang làm dở', desc: state.activeSession.title, href: '#/session', label: 'Quay lại bài làm →' }
    : stats.wrongQuestions > 0
      ? { title: `Ôn lại ${stats.wrongQuestions} câu sai / đến hạn`, desc: 'Trả lời đúng 2 lần ở 2 phiên khác nhau để gỡ khỏi danh sách cần ôn.', href: '#/review', label: 'Vào Ôn lỗi →' }
      : stats.outlineSeenCount < stats.outlineAutoTotal
        ? { title: 'Chinh phục 100% Đề cương gốc', desc: `Đã luyện ${stats.outlineSeenCount}/${stats.outlineAutoTotal} câu chấm tự động (cùng ${stats.outlineTotal - stats.outlineAutoTotal} câu tự luận có rubric).`, href: '#/practice?source=outline', label: 'Luyện Đề cương ngay →' }
        : { title: 'Thử sức Đề thi ghép 60 phút', desc: '6 đề phân 3 tầng (Chuẩn · +10% · +20%), chấm lũy tiến Đúng/Sai 4 ý chuẩn GDPT 2018.', href: '#/exam', label: 'Vào phòng thi →' };

  const subjHistory = stats.subjectStats.find((s) => s.subject === 'lichsu');
  const subjGeo = stats.subjectStats.find((s) => s.subject === 'dialy');

  container.innerHTML = `
    <section class="hero">
      <div class="eyebrow">Học kì I · SGK Kết nối tri thức với cuộc sống</div>
      <h1>Chào ${escapeHtml(name)}! Sẵn sàng ôn thi Lịch sử &amp; Địa lí 6</h1>
      <p>
        Trọn bộ <strong>${stats.outlineTotal} câu đề cương gốc</strong> (Bài 9–10 Lịch sử &amp; 4 chủ đề Địa lí),
        <strong>6 đề thi thử ghép 60 phút</strong> phân 3 tầng độ khó, Dòng thời gian tương tác,
        Bảng tra Trái Đất &amp; 7 Địa mảng, cùng ${bank.flashcards.length} thẻ nhớ SRS.
      </p>
      <div class="row mt-2">
        <a class="btn primary" style="background:#fff;color:#0a4f52" href="${nextAction.href}">${escapeHtml(nextAction.label)}</a>
        <a class="btn outline" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.35)" href="#/timeline">⏳ Dòng thời gian</a>
        <a class="btn outline" style="background:rgba(255,255,255,0.14);color:#fff;border-color:rgba(255,255,255,0.35)" href="#/atlas">🌍 Bảng tra Địa lí</a>
      </div>
    </section>

    ${renderActiveSessionBanner(state, bank)}

    <section class="stats-grid" aria-label="Tổng quan tiến độ">
      <div class="card stat-card">
        <strong>${stats.outlineSeenCount}/${stats.outlineAutoTotal}</strong>
        <span>Đề cương tự động đã luyện (+${stats.outlineTotal - stats.outlineAutoTotal} tự luận)</span>
      </div>
      <div class="card stat-card">
        <strong>${stats.bestExamScore !== null ? `${stats.bestExamScore.toFixed(2).replace(/\.00$/, '')}/10` : '—'}</strong>
        <span>Điểm thi thử cao nhất (${stats.examCount} đề)</span>
      </div>
      <div class="card stat-card">
        <strong>${stats.masteredFlashcards}/${stats.totalFlashcards}</strong>
        <span>Thẻ nhớ đã thuộc (${stats.dueFlashcards} đến hạn)</span>
      </div>
      <div class="card stat-card">
        <strong>${stats.wrongQuestions}</strong>
        <span>Câu cần ôn lỗi (${bank.pending.length} chờ nguồn)</span>
      </div>
    </section>

    <div class="grid cols-2 mb-2">
      <div class="card">
        <div class="row between mb-1">
          <span class="tag history">🏛 Phân môn Lịch sử</span>
          ${renderAccuracyBadge(subjHistory?.accuracy)}
        </div>
        <h2>Bài 9 &amp; Bài 10 · Văn minh cổ đại</h2>
        <p class="muted">Trung Quốc từ thời cổ đại đến thế kỉ VII (Hoàng Hà, Tần Thủy Hoàng, Biển Thước, Giáp cốt) &amp; Hy Lạp – La Mã cổ đại (dân chủ A-ten, Cộng hòa → Đế chế, chữ La-tinh, bỏ phiếu kín).</p>
        <div class="row mt-2">
          <a class="btn primary" href="#/practice?subject=lichsu">Luyện Lịch sử</a>
          <a class="btn outline" href="#/timeline">Mở Dòng thời gian</a>
        </div>
      </div>

      <div class="card">
        <div class="row between mb-1">
          <span class="tag geo">🌍 Phân môn Địa lí</span>
          ${renderAccuracyBadge(subjGeo?.accuracy)}
        </div>
        <h2>Trái Đất · Mảng kiến tạo · Nội – Ngoại sinh</h2>
        <p class="muted">Tự quay quanh trục &amp; tính múi giờ Luân Đôn – Hà Nội, 3 lớp cấu tạo Trái Đất, 7 địa mảng kiến tạo, hiện tượng tạo núi trẻ/già, núi lửa Vesuvius &amp; phòng chống động đất.</p>
        <div class="row mt-2">
          <a class="btn primary" href="#/practice?subject=dialy">Luyện Địa lí</a>
          <a class="btn outline" href="#/atlas">Mở Bảng tra Địa</a>
        </div>
      </div>
    </div>

    <div class="grid cols-3">
      <div class="card">
        <span class="tag">Gợi ý tiếp theo</span>
        <h3 class="mt-1">${escapeHtml(nextAction.title)}</h3>
        <p class="muted">${escapeHtml(nextAction.desc)}</p>
        <div class="row mt-2">
          <a class="btn primary" href="${nextAction.href}">${escapeHtml(nextAction.label)}</a>
        </div>
      </div>

      <div class="card">
        <span class="tag">Thẻ nhớ SRS</span>
        <h3 class="mt-1">${bank.flashcards.length} thẻ khái niệm &amp; mốc năm</h3>
        <p class="muted">Lật thẻ ghi nhớ nhanh niên đại, số liệu độ dày các lớp Trái Đất, công thức tính giờ và thành tựu văn minh.</p>
        <div class="row mt-2">
          <a class="btn outline" href="#/flashcards">Học Thẻ nhớ →</a>
          <a class="btn outline" href="#/concepts">Bảng so sánh</a>
        </div>
      </div>

      <div class="card">
        <span class="tag amber">6 Đề thi thử 60 phút</span>
        <h3 class="mt-1">Phân 3 tầng độ khó</h3>
        <p class="muted">Đề 1–2 Chuẩn · Đề 3–4 Khá (+10%) · Đề 5–6 Nâng cao (+20%). Đúng cấu trúc ghép 5đ Sử + 5đ Địa theo GDPT 2018.</p>
        <div class="row mt-2">
          <a class="btn primary" href="#/exam">Vào Thi thử →</a>
        </div>
      </div>
    </div>
  `;

  bindActiveSessionBanner(container, ctx);
}
