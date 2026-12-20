import { escapeHtml } from '../utils/sanitize.js';
import { filterQuestions, selectPracticeQuestions } from '../domain/filters.js';
import { KIND_LABELS, SOURCE_LABELS } from '../domain/question-bank.js';
import { renderActiveSessionBanner, bindActiveSessionBanner } from './components.js';

const filters = {
  subject: 'all',
  unitId: 'all',
  sourceId: 'all',
  kind: 'all',
  difficulty: 'all',
  status: 'all',
  limit: '15',
  randomize: true,
  search: '',
};

export function renderPractice(container, ctx) {
  const { bank, state, clock } = ctx;

  if (ctx.query) {
    if (ctx.query.subject) { filters.subject = ctx.query.subject; ctx.query.subject = null; }
    if (ctx.query.source) { filters.sourceId = ctx.query.source; ctx.query.source = null; }
    if (ctx.query.kind) { filters.kind = ctx.query.kind; ctx.query.kind = null; }
    if (ctx.query.unit) { filters.unitId = ctx.query.unit; ctx.query.unit = null; }
  }

  const matched = filterQuestions(bank.allGraded, filters, state, clock);
  const preview = selectPracticeQuestions(matched, { limit: filters.limit, randomize: false }, bank);

  const outlineHistory = bank.outlineBaseline.filter((q) => q.subject === 'lichsu');
  const outlineGeoAuto = bank.outlineBaseline.filter((q) => q.subject === 'dialy' && q.kind !== 'self_assess');
  const outlineEssays = bank.outlineBaseline.filter((q) => q.kind === 'self_assess');
  const suppMixed = bank.supplemental;

  container.innerHTML = `
    <div class="eyebrow muted">Luyện tập theo chủ điểm · Giải thích ngay sau mỗi câu</div>
    <h1>Luyện tập Lịch sử &amp; Địa lí 6</h1>

    ${renderActiveSessionBanner(state, bank)}

    <section class="card mb-2">
      <h2>Luyện nhanh theo bộ Đề cương gốc</h2>
      <div class="grid cols-2 mt-1">
        <button type="button" class="outline" style="justify-content:space-between" id="quick-outline-ls">
          <span>🏛 Trọn bộ Đề cương Lịch sử (Bài 9–10)</span>
          <span class="badge history">${outlineHistory.length} câu</span>
        </button>
        <button type="button" class="outline" style="justify-content:space-between" id="quick-outline-dl">
          <span>🌍 Trắc nghiệm &amp; Đ/S Đề cương Địa lí</span>
          <span class="badge geo">${outlineGeoAuto.length} câu</span>
        </button>
        <button type="button" class="outline" style="justify-content:space-between" id="quick-outline-essay">
          <span>✍️ Toàn bộ Tự luận Đề cương (có Rubric SGK)</span>
          <span class="badge amber">${outlineEssays.length} câu</span>
        </button>
        <button type="button" class="outline" style="justify-content:space-between" id="quick-supp">
          <span>🧩 Luyện Sắp xếp niên đại &amp; Điền số liệu</span>
          <span class="badge green">${suppMixed.length} câu</span>
        </button>
      </div>
    </section>

    <section class="card">
      <h2>Bộ lọc tùy chỉnh</h2>
      <div class="grid cols-3 mt-1">
        <label class="field">
          <span>Phân môn</span>
          <select id="f-subject">
            <option value="all" ${filters.subject === 'all' ? 'selected' : ''}>Cả 2 phân môn</option>
            <option value="lichsu" ${filters.subject === 'lichsu' ? 'selected' : ''}>Lịch sử</option>
            <option value="dialy" ${filters.subject === 'dialy' ? 'selected' : ''}>Địa lí</option>
          </select>
        </label>

        <label class="field">
          <span>Chủ đề / Bài học</span>
          <select id="f-unit">
            <option value="all" ${filters.unitId === 'all' ? 'selected' : ''}>Tất cả 6 chủ đề</option>
            ${bank.units.map((u) => `<option value="${escapeHtml(u.id)}" ${filters.unitId === u.id ? 'selected' : ''}>${escapeHtml(u.code)} · ${escapeHtml(u.title)}</option>`).join('')}
          </select>
        </label>

        <label class="field">
          <span>Nguồn câu hỏi</span>
          <select id="f-source">
            <option value="all" ${filters.sourceId === 'all' ? 'selected' : ''}>Tất cả nguồn (${bank.allGraded.length})</option>
            <option value="outline" ${filters.sourceId === 'outline' ? 'selected' : ''}>${SOURCE_LABELS.outline} (${bank.outlineBaseline.length})</option>
            <option value="mock" ${filters.sourceId === 'mock' ? 'selected' : ''}>Ngân hàng 6 đề thi thử (${bank.mockQuestions.length})</option>
            <option value="supplemental" ${filters.sourceId === 'supplemental' ? 'selected' : ''}>${SOURCE_LABELS.supplemental} (${bank.supplemental.length})</option>
          </select>
        </label>

        <label class="field">
          <span>Dạng câu hỏi</span>
          <select id="f-kind">
            <option value="all" ${filters.kind === 'all' ? 'selected' : ''}>Tất cả dạng bài</option>
            ${Object.entries(KIND_LABELS).filter(([k]) => k !== 'tf').map(([k, lbl]) => `<option value="${k}" ${filters.kind === k ? 'selected' : ''}>${escapeHtml(lbl)}</option>`).join('')}
          </select>
        </label>

        <label class="field">
          <span>Mức độ</span>
          <select id="f-diff">
            <option value="all" ${filters.difficulty === 'all' ? 'selected' : ''}>Tất cả mức độ</option>
            <option value="basic" ${filters.difficulty === 'basic' ? 'selected' : ''}>Cơ bản (Nhận biết)</option>
            <option value="medium" ${filters.difficulty === 'medium' ? 'selected' : ''}>Khá (Thông hiểu)</option>
            <option value="advanced" ${filters.difficulty === 'advanced' ? 'selected' : ''}>Nâng cao (Vận dụng)</option>
          </select>
        </label>

        <label class="field">
          <span>Trạng thái &amp; Số lượng</span>
          <div class="row" style="flex-wrap:nowrap">
            <select id="f-status" style="flex:1">
              <option value="all" ${filters.status === 'all' ? 'selected' : ''}>Mọi câu</option>
              <option value="unseen" ${filters.status === 'unseen' ? 'selected' : ''}>Chưa làm</option>
              <option value="wrong" ${filters.status === 'wrong' ? 'selected' : ''}>Đang sai</option>
            </select>
            <select id="f-limit" style="width:104px">
              <option value="10" ${filters.limit === '10' ? 'selected' : ''}>10 câu</option>
              <option value="15" ${filters.limit === '15' ? 'selected' : ''}>15 câu</option>
              <option value="25" ${filters.limit === '25' ? 'selected' : ''}>25 câu</option>
              <option value="all" ${filters.limit === 'all' ? 'selected' : ''}>Tất cả</option>
            </select>
          </div>
        </label>
      </div>

      <div class="row between mt-2">
        <div>
          Tìm thấy <strong>${matched.length}</strong> câu phù hợp
          ${preview.notice ? `<br><small class="muted">${escapeHtml(preview.notice)}</small>` : ''}
        </div>
        <div class="row">
          <button type="button" class="outline" id="f-reset">Xóa lọc</button>
          <button type="button" class="primary" id="f-start" ${matched.length ? '' : 'disabled'}>Bắt đầu luyện (${preview.actual} câu) →</button>
        </div>
      </div>
    </section>
  `;

  bindActiveSessionBanner(container, ctx);

  container.querySelector('#quick-outline-ls')?.addEventListener('click', () => {
    ctx.startSessionFromQuestions('Đề cương Lịch sử 6 (Bài 9–10)', outlineHistory, 'practice');
  });
  container.querySelector('#quick-outline-dl')?.addEventListener('click', () => {
    ctx.startSessionFromQuestions('Đề cương Địa lí 6 (Trắc nghiệm & Đ/S)', outlineGeoAuto, 'practice');
  });
  container.querySelector('#quick-outline-essay')?.addEventListener('click', () => {
    ctx.startSessionFromQuestions('Tự luận Đề cương Lịch sử & Địa lí 6', outlineEssays, 'practice');
  });
  container.querySelector('#quick-supp')?.addEventListener('click', () => {
    ctx.startSessionFromQuestions('Luyện Sắp xếp niên đại & Điền số liệu', suppMixed, 'practice');
  });

  const bindSelect = (id, key) => {
    container.querySelector(id)?.addEventListener('change', (e) => {
      filters[key] = e.target.value;
      renderPractice(container, ctx);
    });
  };
  bindSelect('#f-subject', 'subject');
  bindSelect('#f-unit', 'unitId');
  bindSelect('#f-source', 'sourceId');
  bindSelect('#f-kind', 'kind');
  bindSelect('#f-diff', 'difficulty');
  bindSelect('#f-status', 'status');
  bindSelect('#f-limit', 'limit');

  container.querySelector('#f-reset')?.addEventListener('click', () => {
    Object.assign(filters, { subject: 'all', unitId: 'all', sourceId: 'all', kind: 'all', difficulty: 'all', status: 'all', limit: '15' });
    renderPractice(container, ctx);
  });

  container.querySelector('#f-start')?.addEventListener('click', () => {
    const chosen = selectPracticeQuestions(matched, { limit: filters.limit, randomize: filters.randomize }, bank);
    ctx.startSessionFromQuestions(`Luyện tập tùy chỉnh (${chosen.actual} câu)`, chosen.questions, 'practice');
  });
}
