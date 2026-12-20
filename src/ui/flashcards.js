import { escapeHtml, sanitizeHtml } from '../utils/sanitize.js';
import { updateFlashcardMastery, getDueFlashcardIds } from '../domain/mastery.js';
import { SUBJECT_SHORT } from '../domain/question-bank.js';

let currentIndex = 0;
let isFlipped = false;
let filterUnit = 'all';
let filterMode = 'all'; // all | due | unmastered

export function renderFlashcards(container, ctx) {
  const { bank, state, clock } = ctx;
  if (ctx.query?.unit && bank.unitsById[ctx.query.unit]) {
    filterUnit = ctx.query.unit;
    ctx.query.unit = null;
    currentIndex = 0;
    isFlipped = false;
  }

  const dueSet = new Set(getDueFlashcardIds(state, bank, clock));
  const pool = bank.flashcards.filter((f) => {
    if (filterUnit !== 'all' && !(f.unitIds || []).includes(filterUnit)) return false;
    if (filterMode === 'due') return dueSet.has(f.id);
    if (filterMode === 'unmastered') return state.flashcardStats?.[f.id]?.status !== 'mastered';
    return true;
  });

  if (currentIndex >= pool.length) currentIndex = 0;
  const card = pool[currentIndex] || null;
  const stat = card ? state.flashcardStats?.[card.id] : null;
  const masteredCount = bank.flashcards.filter((f) => state.flashcardStats?.[f.id]?.status === 'mastered').length;

  container.innerHTML = `
    <div class="row between mb-1">
      <a href="#/units">← Chủ đề &amp; Học liệu</a>
      <span class="badge green">Đã thuộc ${masteredCount}/${bank.flashcards.length} thẻ</span>
    </div>
    <h1>🗂 Thẻ nhớ SRS · Khái niệm, Số liệu &amp; Mốc năm</h1>

    <div class="card mb-2">
      <div class="grid cols-2">
        <label class="field">
          <span>Lọc theo chủ đề</span>
          <select id="fc-unit">
            <option value="all">Tất cả 6 chủ đề (${bank.flashcards.length} thẻ)</option>
            ${bank.units.map((u) => `<option value="${escapeHtml(u.id)}" ${filterUnit === u.id ? 'selected' : ''}>${escapeHtml(u.code)} · ${escapeHtml(u.title)}</option>`).join('')}
          </select>
        </label>
        <label class="field">
          <span>Chế độ ôn</span>
          <select id="fc-mode">
            <option value="all" ${filterMode === 'all' ? 'selected' : ''}>Tất cả thẻ</option>
            <option value="unmastered" ${filterMode === 'unmastered' ? 'selected' : ''}>Chưa thuộc</option>
            <option value="due" ${filterMode === 'due' ? 'selected' : ''}>Đến hạn ôn SRS (${dueSet.size})</option>
          </select>
        </label>
      </div>
    </div>

    ${card ? `
      <div class="card">
        <div class="row between mb-1">
          <span class="tag ${card.subject === 'lichsu' ? 'history' : 'geo'}">${escapeHtml(SUBJECT_SHORT[card.subject] || card.subject)} · ${escapeHtml(card.category || 'Trọng tâm')}</span>
          <span class="muted">Thẻ <strong>${currentIndex + 1}/${pool.length}</strong> · Trạng thái: <strong>${stat?.status || 'mới'}</strong></span>
        </div>

        <div class="flashcard ${isFlipped ? 'flipped' : ''}" id="flip-card" role="button" tabindex="0" aria-pressed="${isFlipped}">
          <div class="eyebrow muted">${isFlipped ? 'Mặt sau · Đáp án & Ghi nhớ' : 'Mặt trước · Bấm để lật thẻ'}</div>
          <div class="flashcard-term">${sanitizeHtml(card.front)}</div>
          ${isFlipped ? `
            <div class="flashcard-answer">${sanitizeHtml(card.back)}</div>
            ${card.hint ? `<small class="muted mt-1">Ghi chú: ${sanitizeHtml(card.hint)}</small>` : ''}
          ` : '<small class="muted mt-2">Hãy tự nhẩm câu trả lời trước khi lật thẻ nhé!</small>'}
        </div>

        <div class="row between mt-2">
          <button type="button" class="outline" id="fc-prev" ${pool.length <= 1 ? 'disabled' : ''}>← Thẻ trước</button>
          <div class="row">
            <button type="button" class="danger small-btn" data-rate="again" ${!isFlipped ? 'disabled' : ''}>Quên (10p)</button>
            <button type="button" class="warn-btn small-btn" data-rate="hard" ${!isFlipped ? 'disabled' : ''}>Hơi khó (1 ngày)</button>
            <button type="button" class="primary small-btn" data-rate="good" ${!isFlipped ? 'disabled' : ''}>Nhớ tốt</button>
            <button type="button" class="success-btn small-btn" data-rate="easy" ${!isFlipped ? 'disabled' : ''}>Rất dễ</button>
          </div>
          <button type="button" class="outline" id="fc-next" ${pool.length <= 1 ? 'disabled' : ''}>Thẻ sau →</button>
        </div>
      </div>
    ` : `
      <div class="card">
        <h2>Không có thẻ nào trong nhóm lọc này</h2>
        <p class="muted">Tuyệt vời hoặc bạn hãy chuyển sang chế độ "Tất cả thẻ" để ôn lại.</p>
        <button type="button" class="primary mt-1" id="fc-reset-filter">Xem tất cả thẻ</button>
      </div>
    `}
  `;

  container.querySelector('#fc-unit')?.addEventListener('change', (e) => {
    filterUnit = e.target.value;
    currentIndex = 0;
    isFlipped = false;
    renderFlashcards(container, ctx);
  });
  container.querySelector('#fc-mode')?.addEventListener('change', (e) => {
    filterMode = e.target.value;
    currentIndex = 0;
    isFlipped = false;
    renderFlashcards(container, ctx);
  });
  container.querySelector('#fc-reset-filter')?.addEventListener('click', () => {
    filterUnit = 'all';
    filterMode = 'all';
    currentIndex = 0;
    isFlipped = false;
    renderFlashcards(container, ctx);
  });

  const flipEl = container.querySelector('#flip-card');
  const doFlip = () => {
    isFlipped = !isFlipped;
    renderFlashcards(container, ctx);
  };
  flipEl?.addEventListener('click', doFlip);
  flipEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      doFlip();
    }
  });

  container.querySelector('#fc-prev')?.addEventListener('click', () => {
    currentIndex = (currentIndex - 1 + pool.length) % pool.length;
    isFlipped = false;
    renderFlashcards(container, ctx);
  });
  container.querySelector('#fc-next')?.addEventListener('click', () => {
    currentIndex = (currentIndex + 1) % pool.length;
    isFlipped = false;
    renderFlashcards(container, ctx);
  });

  container.querySelectorAll('[data-rate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!isFlipped || !card) return;
      const rating = btn.dataset.rate;
      ctx.updateState((st) => ({
        ...st,
        flashcardStats: updateFlashcardMastery(st.flashcardStats || {}, card.id, rating, clock),
      }));
      currentIndex = pool.length > 1 ? (currentIndex + 1) % pool.length : 0;
      isFlipped = false;
      renderFlashcards(container, ctx);
    });
  });
}
