import { escapeHtml, sanitizeHtml } from '../utils/sanitize.js';
import { SUBJECT_SHORT } from '../domain/question-bank.js';

export function renderConcepts(container, ctx) {
  const { bank } = ctx;
  const concepts = bank.topics.concepts || [];

  container.innerHTML = `
    <div class="row between mb-1">
      <a href="#/units">← Chủ đề &amp; Học liệu</a>
      <a href="#/flashcards">Mở Thẻ nhớ SRS →</a>
    </div>
    <h1>📋 Trọng tâm kiến thức &amp; Bẫy hay nhầm</h1>
    <p class="muted mb-2">Tổng hợp các khái niệm dễ nhầm lẫn trong đề thi Lịch sử &amp; Địa lí 6 HK I kèm nút luyện nhanh đúng chủ điểm.</p>

    <div class="grid cols-2">
      ${concepts.map((c) => {
        const count = bank.allGraded.filter((q) => (q.topicIds || []).includes(c.id)).length;
        return `
          <article class="card">
            <div class="row between mb-1">
              <span class="tag ${c.subject === 'lichsu' ? 'history' : 'geo'}">${escapeHtml(SUBJECT_SHORT[c.subject] || c.subject)}</span>
              <span class="badge">${count} câu hỏi</span>
            </div>
            <h3>${escapeHtml(c.title)}</h3>
            <p class="muted" style="font-size:14px">${sanitizeHtml(c.summary)}</p>
            ${c.trap ? `<div class="banner mt-1" style="margin-bottom:10px;padding:10px 12px;font-size:14px"><strong>⚠ Lưu ý tránh nhầm:</strong> ${sanitizeHtml(c.trap)}</div>` : ''}
            <button type="button" class="outline small-btn" data-concept-drill="${escapeHtml(c.id)}" ${count ? '' : 'disabled'}>Luyện ${count} câu chủ điểm này →</button>
          </article>
        `;
      }).join('')}
    </div>
  `;

  container.querySelectorAll('[data-concept-drill]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.conceptDrill;
      const c = bank.conceptsById[cid];
      const qs = bank.allGraded.filter((q) => (q.topicIds || []).includes(cid));
      ctx.startSessionFromQuestions(`Luyện chủ điểm · ${c?.title || cid}`, qs, 'practice');
    });
  });
}
