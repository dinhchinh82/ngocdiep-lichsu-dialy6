import { escapeHtml } from '../utils/sanitize.js';
import { generateBlueprintExam } from '../domain/exam-generator.js';
import { renderActiveSessionBanner, bindActiveSessionBanner } from './components.js';

const genCfg = {
  blueprintId: 'term1-lsdl6-60m',
  sourceId: 'all',
  seed: '',
  shuffleOptions: true,
};

export function renderExam(container, ctx) {
  const { bank, state } = ctx;
  const preview = generateBlueprintExam({
    blueprintId: genCfg.blueprintId,
    filters: genCfg.sourceId === 'all' ? {} : { sourceId: genCfg.sourceId },
    seed: genCfg.seed || 'preview-seed',
    shuffleOptions: genCfg.shuffleOptions,
  }, bank, state);

  container.innerHTML = `
    <div class="eyebrow muted">Phòng thi thử · Chuẩn GDPT 2018 · Không hiện đáp án trước khi nộp</div>
    <h1>Đề thi thử Lịch sử &amp; Địa lí 6 (60 phút · 10 điểm)</h1>

    ${renderActiveSessionBanner(state, bank)}

    <section class="card mb-2">
      <h2>6 Đề thi thử cố định phân 3 tầng độ khó</h2>
      <p class="muted mb-2">Mỗi đề gồm <strong>28 câu · 60 phút · 10 điểm</strong> (5đ Lịch sử: 12 MCQ + 2 Đúng/Sai 4 ý; 5đ Địa lí: 12 MCQ + 2 Đúng/Sai 4 ý). Câu Đúng/Sai 4 ý chấm lũy tiến chuẩn GDPT 2018 (1/4=10%, 2/4=25%, 3/4=50%, 4/4=100%).</p>

      <div class="grid cols-2">
        ${bank.exams.map((ex) => `
          <article class="card" style="box-shadow:none;background:var(--surface-alt)">
            <div class="row between mb-1">
              <span class="badge ${escapeHtml(ex.difficultyBadge || 'green')}">${escapeHtml(ex.difficultyLabel)}</span>
              <small class="muted">${ex.orderedQuestionIds.length} câu · 60 phút</small>
            </div>
            <h3>${escapeHtml(ex.title)}</h3>
            <p class="muted" style="font-size:14px">${escapeHtml(ex.description)}</p>
            <div class="row mt-2">
              <button type="button" class="primary" data-start-fixed="${escapeHtml(ex.id)}">Bắt đầu làm đề →</button>
            </div>
          </article>
        `).join('')}
      </div>
    </section>

    <section class="card">
      <h2>Sinh đề ngẫu nhiên theo Blueprint (hoặc Mini test từng phân môn)</h2>
      <div class="grid cols-3 mt-1">
        <label class="field">
          <span>Cấu trúc đề</span>
          <select id="gen-blueprint">
            ${bank.blueprints.map((bp) => `<option value="${escapeHtml(bp.id)}" ${genCfg.blueprintId === bp.id ? 'selected' : ''}>${escapeHtml(bp.title)}</option>`).join('')}
          </select>
        </label>
        <label class="field">
          <span>Nguồn câu hỏi</span>
          <select id="gen-source">
            <option value="all" ${genCfg.sourceId === 'all' ? 'selected' : ''}>Toàn bộ ngân hàng đủ điều kiện</option>
            <option value="mock" ${genCfg.sourceId === 'mock' ? 'selected' : ''}>Chỉ từ 6 đề thi thử</option>
            <option value="outline" ${genCfg.sourceId === 'outline' ? 'selected' : ''}>Chỉ đề cương gốc (kiểm tra giới hạn)</option>
          </select>
        </label>
        <label class="field">
          <span>Mã đề (seed, tùy chọn)</span>
          <input type="text" id="gen-seed" value="${escapeHtml(genCfg.seed)}" placeholder="Để trống để tự sinh">
        </label>
      </div>

      <div id="gen-status" class="mt-2">
        ${preview.ok ? `
          <div class="banner green" style="margin-bottom:0">
            <strong>✓ Sẵn sàng sinh đề!</strong> Đủ ngân hàng cho cấu trúc <strong>${escapeHtml(bank.blueprintsById[genCfg.blueprintId]?.title || '')}</strong> (${preview.totalQuestions} câu · ${Math.round(preview.durationSeconds / 60)} phút).
          </div>
        ` : `
          <div class="banner red" style="margin-bottom:0">
            <strong>${escapeHtml(preview.error)}</strong>
            <ul style="margin:6px 0 0;padding-left:18px">
              ${(preview.shortages || []).map((sh) => `<li>${escapeHtml(sh.label)}: ${escapeHtml(sh.reason)}</li>`).join('')}
            </ul>
          </div>
        `}
      </div>

      <div class="row mt-2">
        <button type="button" class="primary" id="start-generated" ${preview.ok ? '' : 'disabled'}>Sinh đề &amp; Bắt đầu thi →</button>
        <button type="button" class="outline" id="gen-reset-filters">Đặt lại bộ lọc</button>
      </div>
    </section>
  `;

  bindActiveSessionBanner(container, ctx);

  container.querySelectorAll('[data-start-fixed]').forEach((btn) => {
    btn.addEventListener('click', () => ctx.startFixedExam(btn.dataset.startFixed));
  });

  container.querySelector('#gen-blueprint')?.addEventListener('change', (e) => {
    genCfg.blueprintId = e.target.value;
    renderExam(container, ctx);
  });
  container.querySelector('#gen-source')?.addEventListener('change', (e) => {
    genCfg.sourceId = e.target.value;
    renderExam(container, ctx);
  });
  container.querySelector('#gen-seed')?.addEventListener('input', (e) => {
    genCfg.seed = e.target.value;
  });
  container.querySelector('#gen-reset-filters')?.addEventListener('click', () => {
    genCfg.blueprintId = 'term1-lsdl6-60m';
    genCfg.sourceId = 'all';
    genCfg.seed = '';
    renderExam(container, ctx);
  });
  container.querySelector('#start-generated')?.addEventListener('click', () => {
    const built = generateBlueprintExam({
      blueprintId: genCfg.blueprintId,
      filters: genCfg.sourceId === 'all' ? {} : { sourceId: genCfg.sourceId },
      seed: genCfg.seed || null,
      shuffleOptions: genCfg.shuffleOptions,
    }, bank, state);
    ctx.startBuiltSession(built);
  });
}
