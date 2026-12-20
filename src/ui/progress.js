import { escapeHtml } from '../utils/sanitize.js';
import { formatLocalDateTime, formatDurationVi } from '../utils/time.js';
import { computeProgressAnalytics } from '../domain/mastery.js';
import { SUBJECT_LABELS } from '../domain/question-bank.js';
import { renderAccuracyBadge } from './components.js';
import { navigate } from '../router.js';

export function renderProgress(container, ctx) {
  const { bank, state, clock } = ctx;
  const stats = computeProgressAnalytics(state, bank, clock);
  const history = state.history || [];

  container.innerHTML = `
    <div class="eyebrow muted">Thống kê trung thực · Chống đếm trùng phiên học</div>
    <h1>Tiến độ học tập &amp; Lịch sử làm bài</h1>

    <section class="stats-grid">
      <div class="card stat-card">
        <strong>${stats.uniqueSeen}/${stats.totalGraded}</strong>
        <span>Tổng câu đã luyện qua</span>
      </div>
      <div class="card stat-card">
        <strong>${stats.overallAccuracy !== null ? `${stats.overallAccuracy}%` : '—'}</strong>
        <span>Độ chính xác trung bình</span>
      </div>
      <div class="card stat-card">
        <strong>${stats.bestExamScore !== null ? `${stats.bestExamScore.toFixed(2).replace(/\.00$/, '')}/10` : '—'}</strong>
        <span>Điểm thi thử cao nhất</span>
      </div>
      <div class="card stat-card">
        <strong>${stats.masteredFlashcards}/${stats.totalFlashcards}</strong>
        <span>Thẻ nhớ đã thuộc</span>
      </div>
    </section>

    <div class="grid cols-2 mb-2">
      <section class="card">
        <h2>Hiệu suất theo Phân môn</h2>
        ${stats.subjectStats.map((s) => `
          <div class="result-line">
            <span><strong>${escapeHtml(SUBJECT_LABELS[s.subject] || s.subject)}</strong> (${s.seen}/${s.total} câu)</span>
            ${renderAccuracyBadge(s.accuracy)}
          </div>
        `).join('')}

        <h3 class="mt-2">Chi tiết 6 Chủ đề HK I</h3>
        ${stats.unitStats.map((u) => `
          <div class="result-line">
            <span>${escapeHtml(u.code)} · ${escapeHtml(u.title)} (${u.seen}/${u.totalQuestions})</span>
            ${renderAccuracyBadge(u.accuracy)}
          </div>
        `).join('')}
      </section>

      <section class="card">
        <h2>Xu hướng điểm Thi thử 60 phút</h2>
        ${stats.scoreTrend.length ? `
          <div class="chart-bars" aria-label="Biểu đồ điểm thi thử">
            ${stats.scoreTrend.map((pt, i) => `
              <div class="chart-col" title="${escapeHtml(pt.title)}: ${pt.score}/10">
                <small><strong>${pt.score.toFixed(1)}</strong></small>
                <div class="chart-bar" style="height:${Math.max(8, Math.round(pt.score * 10))}%"></div>
                <small class="muted">#${i + 1}</small>
              </div>
            `).join('')}
          </div>
        ` : '<p class="muted">Chưa có bài thi thử 60 phút nào hoàn thành. Hãy thử Đề 1 ở trang Thi thử nhé!</p>'}
        ${stats.weakUnits.length ? `
          <div class="banner mt-2" style="margin-bottom:0">
            <strong>Chủ đề cần tăng cường (&lt; 70%):</strong>
            ${stats.weakUnits.map((w) => escapeHtml(w.code)).join(', ')}
          </div>
        ` : ''}
      </section>
    </div>

    <section class="card">
      <h2>Lịch sử làm bài (${history.length} lần nộp)</h2>
      ${history.length ? `
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Thời điểm</th>
                <th>Bài làm</th>
                <th>Kết quả</th>
                <th>Thời gian</th>
                <th>Xem lại</th>
              </tr>
            </thead>
            <tbody>
              ${history.map((h, idx) => `
                <tr>
                  <td>${formatLocalDateTime(h.date)}</td>
                  <td><strong>${escapeHtml(h.title)}</strong></td>
                  <td>
                    ${h.gradedTotal > 0
                      ? `<span class="badge ${h.score >= 8 ? 'green' : h.score >= 5 ? 'amber' : 'red'}">${Number(h.score || 0).toFixed(2).replace(/\.00$/, '')}/10</span> (${h.correct}/${h.gradedTotal})`
                      : '<span class="badge">Tự luận · Rubric</span>'}
                  </td>
                  <td>${formatDurationVi(h.seconds)}</td>
                  <td><button type="button" class="outline small-btn" data-open-hist="${idx}">Xem chữa bài</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : '<p class="muted">Chưa có lịch sử làm bài.</p>'}
    </section>
  `;

  container.querySelectorAll('[data-open-hist]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.openHist);
      if (history[idx]) {
        ctx.lastResult = history[idx];
        navigate('#/result');
      }
    });
  });
}
