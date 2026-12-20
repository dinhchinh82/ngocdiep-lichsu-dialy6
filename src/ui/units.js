import { escapeHtml, sanitizeHtml } from '../utils/sanitize.js';
import { computeProgressAnalytics } from '../domain/mastery.js';
import { SUBJECT_SHORT } from '../domain/question-bank.js';
import { renderAccuracyBadge, renderEmptyState } from './components.js';

export function renderUnitsOverview(container, ctx) {
  const { bank, state, clock } = ctx;
  const stats = computeProgressAnalytics(state, bank, clock);
  const unitMap = new Map(stats.unitStats.map((u) => [u.unitId, u]));

  const historyUnits = bank.units.filter((u) => u.subject === 'lichsu');
  const geoUnits = bank.units.filter((u) => u.subject === 'dialy');

  const renderCard = (u) => {
    const st = unitMap.get(u.id);
    const pct = st?.totalQuestions ? Math.round((st.seen / st.totalQuestions) * 100) : 0;
    return `
      <a class="card" href="#/unit/${encodeURIComponent(u.id)}" style="display:block;color:inherit;text-decoration:none">
        <div class="row between mb-1">
          <span class="tag ${u.subject === 'lichsu' ? 'history' : 'geo'}">${escapeHtml(u.code)} · ${escapeHtml(SUBJECT_SHORT[u.subject])}</span>
          ${renderAccuracyBadge(st?.accuracy)}
        </div>
        <h3>${escapeHtml(u.title)}</h3>
        <p class="muted" style="font-size:14px">${escapeHtml(u.summary)}</p>
        <div class="progress" style="margin:10px 0 6px"><div style="width:${pct}%"></div></div>
        <small class="muted">Đã luyện ${st?.seen || 0}/${st?.totalQuestions || 0} câu tự động · ${st?.essayCount || 0} tự luận · ${st?.masteredFlashcards || 0}/${st?.totalFlashcards || 0} thẻ nhớ</small>
      </a>
    `;
  };

  container.innerHTML = `
    <div class="row between mb-1">
      <div>
        <div class="eyebrow muted">Lộ trình ôn tập Học kì I · KNTT</div>
        <h1>6 Chủ đề trọng tâm &amp; Học liệu</h1>
      </div>
      <div class="row">
        <a class="btn outline" href="#/flashcards">🗂 Thẻ nhớ SRS (${bank.flashcards.length})</a>
        <a class="btn outline" href="#/concepts">📋 Bảng so sánh</a>
      </div>
    </div>

    <h2 class="mt-2">🏛 Phân môn Lịch sử (2 bài)</h2>
    <div class="grid cols-2 mb-2">
      ${historyUnits.map(renderCard).join('')}
    </div>

    <h2 class="mt-2">🌍 Phân môn Địa lí (4 chủ đề)</h2>
    <div class="grid cols-2">
      ${geoUnits.map(renderCard).join('')}
    </div>
  `;
}

export function renderUnitDetail(container, ctx, unitId) {
  const { bank } = ctx;
  const unit = bank.unitsById[unitId];
  if (!unit) {
    container.innerHTML = renderEmptyState('Không tìm thấy chủ đề', 'Chủ đề bạn chọn không tồn tại.', '#/units', 'Quay lại danh sách Chủ đề');
    return;
  }

  const lesson = (bank.lessons.unitGuides || []).find((l) => l.unitId === unit.id);
  const unitOutline = bank.outlineBaseline.filter((q) => (q.unitIds || []).includes(unit.id));
  const unitAll = bank.allGraded.filter((q) => (q.unitIds || []).includes(unit.id));
  const unitCards = bank.flashcards.filter((f) => (f.unitIds || []).includes(unit.id));

  container.innerHTML = `
    <div class="row between mb-1">
      <a href="#/units">← Danh sách Chủ đề</a>
      <span class="tag ${unit.subject === 'lichsu' ? 'history' : 'geo'}">${escapeHtml(unit.code)} · ${escapeHtml(SUBJECT_SHORT[unit.subject])}</span>
    </div>
    <h1>${escapeHtml(unit.title)}</h1>
    <p class="muted mb-2">${escapeHtml(unit.summary)}</p>

    <div class="row mb-2">
      <button type="button" class="primary" id="btn-unit-outline">Luyện ${unitOutline.length} câu Đề cương của chủ đề này</button>
      <button type="button" class="outline" id="btn-unit-all">Luyện toàn bộ ${unitAll.length} câu (gồm đề mở rộng)</button>
      <a class="btn outline" href="#/flashcards?unit=${encodeURIComponent(unit.id)}">Thẻ nhớ (${unitCards.length})</a>
      ${unit.subject === 'lichsu'
        ? '<a class="btn outline" href="#/timeline">Xem Dòng thời gian</a>'
        : '<a class="btn outline" href="#/atlas">Xem Bảng tra Địa lí</a>'}
    </div>

    ${lesson ? `
      <section class="card mb-2">
        <h2>Kiến thức trọng tâm chuẩn SGK KNTT</h2>
        <ul>
          ${(lesson.keyPoints || []).map((pt) => `<li>${sanitizeHtml(pt)}</li>`).join('')}
        </ul>
        ${lesson.figureRef && bank.assetsById[lesson.figureRef] ? `
          <div class="figure-box mt-2">
            <img class="figure-img" src="${escapeHtml(bank.assetsById[lesson.figureRef].path)}" alt="${escapeHtml(bank.assetsById[lesson.figureRef].alt)}">
            <div class="figure-caption">${escapeHtml(bank.assetsById[lesson.figureRef].alt)}</div>
          </div>
        ` : ''}
        ${lesson.rememberTip ? `<div class="banner green mt-2"><strong>Mẹo ghi nhớ nhanh:</strong> ${sanitizeHtml(lesson.rememberTip)}</div>` : ''}
      </section>
    ` : ''}

    <section class="card">
      <h2>Câu hỏi trong Đề cương gốc (${unitOutline.length} câu)</h2>
      <div class="grid mt-1">
        ${unitOutline.map((q, idx) => `
          <div class="passage" style="margin:0">
            <div class="row between mb-1">
              <strong>Câu ${idx + 1} (${escapeHtml(q.provenance?.locator || q.id)})</strong>
              <span class="badge ${q.kind === 'self_assess' ? 'amber' : 'green'}">${q.kind === 'self_assess' ? 'Tự luận' : q.kind === 'tf_group' ? 'Đúng/Sai 4 ý' : 'Trắc nghiệm'}</span>
            </div>
            <div>${sanitizeHtml(q.prompt)}</div>
          </div>
        `).join('')}
      </div>
    </section>
  `;

  container.querySelector('#btn-unit-outline')?.addEventListener('click', () => {
    ctx.startSessionFromQuestions(`Đề cương · ${unit.code}`, unitOutline, 'practice');
  });
  container.querySelector('#btn-unit-all')?.addEventListener('click', () => {
    ctx.startSessionFromQuestions(`Tổng ôn · ${unit.code}`, unitAll, 'practice');
  });
}
