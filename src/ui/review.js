import { escapeHtml, stripHtml } from '../utils/sanitize.js';
import { getDueQuestionIds, getWrongQuestionIds } from '../domain/mastery.js';
import { SKILL_SHORT, SOURCE_LABELS } from '../domain/question-bank.js';
import { renderActiveSessionBanner, bindActiveSessionBanner } from './components.js';

export function renderReview(container, ctx) {
  const { bank, state, clock } = ctx;
  const dueIds = getDueQuestionIds(state, bank, clock);
  const wrongIds = getWrongQuestionIds(state, bank);
  const queueIds = [...new Set([...wrongIds, ...dueIds])];
  const rows = queueIds.map((id) => ({ q: bank.byId[id], stat: state.questionStats?.[id] })).filter((r) => Boolean(r.q));

  container.innerHTML = `
    <div class="eyebrow muted">Lặp lại ngắt quãng (SRS) · Gỡ lỗi sau 2 lần đúng ở 2 phiên khác nhau</div>
    <h1>Ôn lỗi sai &amp; Câu đến hạn</h1>

    ${renderActiveSessionBanner(state, bank)}

    <section class="card mb-2">
      <div class="row between">
        <div>
          <h2>Danh sách cần ôn: ${rows.length} câu</h2>
          <p class="muted">Đang sai / chưa chắc: <strong>${wrongIds.length}</strong> · Đến hạn ôn SRS: <strong>${dueIds.length}</strong></p>
        </div>
        <div class="row">
          <button type="button" class="primary" id="rv-start" ${rows.length ? '' : 'disabled'}>Ôn tất cả (${rows.length} câu) →</button>
          <a class="btn outline" href="#/flashcards">Ôn Thẻ nhớ SRS</a>
        </div>
      </div>
    </section>

    ${rows.length ? `
      <section class="card">
        <h2>Chi tiết từng câu cần ôn</h2>
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Mã / Nguồn</th>
                <th>Nội dung câu hỏi</th>
                <th>Phân môn</th>
                <th>Số lần làm</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(({ q, stat }) => `
                <tr>
                  <td><strong>${escapeHtml(q.id)}</strong><br><small class="muted">${escapeHtml(SOURCE_LABELS[q.sourceId] || q.sourceId)}</small></td>
                  <td>${escapeHtml(stripHtml(q.prompt).slice(0, 110))}</td>
                  <td><span class="tag ${q.subject === 'lichsu' ? 'history' : 'geo'}">${escapeHtml(SKILL_SHORT[q.skill] || q.skill)}</span></td>
                  <td>${stat?.correctCount || 0} đúng / ${stat?.incorrectCount || 0} sai</td>
                  <td>
                    <button type="button" class="outline small-btn" data-rv-one="${escapeHtml(q.id)}">Làm lại</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    ` : `
      <div class="card">
        <h2>Tuyệt vời! Chưa có câu nào đang sai</h2>
        <p class="muted">Khi Ngọc Diệp làm sai bất kỳ câu nào trong Luyện tập hoặc Thi thử, câu đó sẽ tự động hiện ở đây để ôn lại cho tới khi thuộc vững.</p>
        <div class="row mt-2">
          <a class="btn primary" href="#/practice">Vào Luyện tập</a>
          <a class="btn outline" href="#/exam">Làm Đề thi thử</a>
        </div>
      </div>
    `}
  `;

  bindActiveSessionBanner(container, ctx);

  container.querySelector('#rv-start')?.addEventListener('click', () => {
    const qs = rows.map((r) => r.q);
    ctx.startSessionFromQuestions('Ôn lỗi & câu đến hạn', qs, 'practice');
  });

  container.querySelectorAll('[data-rv-one]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const qid = btn.dataset.rvOne;
      const q = bank.byId[qid];
      if (q) ctx.startSessionFromQuestions(`Ôn lại câu ${qid}`, [q], 'practice');
    });
  });
}
