import { escapeHtml, sanitizeHtml, stripHtml } from '../utils/sanitize.js';
import { formatDurationVi, formatLocalDateTime } from '../utils/time.js';
import { SKILL_LABELS, SUBJECT_LABELS } from '../domain/question-bank.js';
import { gradeQuestion, formatUserResponse, formatOptionText } from '../domain/grading.js';
import { renderEmptyState } from './components.js';

let reviewFilter = 'all'; // all | wrong | unanswered
let breakdownTab = 'subject'; // subject | skill | unit

export function renderResult(container, ctx) {
  const { bank } = ctx;
  const r = ctx.lastResult;
  if (!r) {
    container.innerHTML = renderEmptyState('Chưa có kết quả bài làm', 'Hãy chọn một bài trong lịch sử hoặc bắt đầu làm bài mới.', '#/progress', 'Xem lịch sử');
    return;
  }

  const hasAuto = (r.gradedTotal || 0) > 0 && r.maxPoints > 0;
  const hasSelf = (r.selfAssessed || 0) > 0;
  const scoreStr = hasAuto ? Number(r.score || 0).toFixed(2).replace(/\.00$/, '') : null;

  const items = r.items || [];
  const incorrectIds = [];
  const reviewRows = items.map((it, idx) => {
    const q = bank.byId[it.questionId];
    if (!q) return null;
    const resp = r.responses?.[q.id];
    const outcome = gradeQuestion(q, resp);
    if (outcome.status !== 'correct' && outcome.status !== 'self_assess') {
      incorrectIds.push(q.id);
    }
    return { idx, q, resp, outcome };
  }).filter(Boolean);

  const visibleRows = reviewRows.filter((row) => {
    if (reviewFilter === 'wrong') return row.outcome.status === 'incorrect' || row.outcome.status === 'invalid';
    if (reviewFilter === 'unanswered') return row.outcome.status === 'unanswered';
    return true;
  });

  const renderBreakdownMap = (map, labelFn) => {
    const entries = Object.entries(map || {});
    if (!entries.length) return '<p class="muted">Không có dữ liệu chấm tự động cho mục này.</p>';
    return entries.map(([k, v]) => `
      <div class="result-line">
        <span>${escapeHtml(labelFn(k))}</span>
        <strong>${v.pointsEarned}/${v.maxPoints}đ (${v.correct}/${v.total} câu đúng hoàn toàn${v.unanswered ? `, ${v.unanswered} trống` : ''})</strong>
      </div>
    `).join('');
  };

  let breakdownHtml = '';
  if (breakdownTab === 'subject') {
    breakdownHtml = renderBreakdownMap(r.breakdown?.bySubject, (k) => SUBJECT_LABELS[k] || k);
  } else if (breakdownTab === 'skill') {
    breakdownHtml = renderBreakdownMap(r.breakdown?.bySkill, (k) => SKILL_LABELS[k] || k);
  } else {
    breakdownHtml = renderBreakdownMap(r.breakdown?.byUnit, (k) => {
      const u = bank.unitsById[k];
      return u ? `${u.code}: ${u.title}` : k;
    });
  }

  const encouragement = !hasAuto
    ? 'Bài tự luận · Đối chiếu rubric & gợi ý SGK chuẩn!'
    : r.score >= 8
      ? 'Làm rất tốt, Ngọc Diệp ơi!'
      : r.score >= 5
        ? 'Khá ổn rồi, ôn kỹ câu sai để lên 9–10 nhé!'
        : 'Ôn lại kiến thức trọng tâm rồi thử lại nhé!';

  const selfSum = r.selfSummary || {
    total: r.selfAssessed || 0,
    writtenCount: 0,
    checkedCriteria: 0,
    totalCriteria: 0,
    estimatedPoints: 0,
    suggestedMaxPoints: 0,
  };

  container.innerHTML = `
    <div class="row between mb-1">
      <a href="#/progress">← Tiến độ &amp; Lịch sử</a>
      <small class="muted">${formatLocalDateTime(r.date)}</small>
    </div>
    <h1>Kết quả bài làm</h1>

    <div class="card mb-2">
      <div class="row between">
        <div>
          <div class="row mb-1">
            <span class="tag">${escapeHtml(r.title)}</span>
            ${r.mode === 'mini_test' ? '<span class="badge amber">Mini test</span>' : ''}
            ${r.autoSubmitted ? '<span class="badge red">Tự nộp khi hết giờ</span>' : ''}
          </div>
          ${hasAuto ? `
            <div class="result-score">${scoreStr}<small style="font-size:22px;color:var(--muted)"> / 10</small></div>
            <p class="muted mt-1">
              Điểm quy đổi phần chấm tự động (<strong>${r.pointsEarned}/${r.maxPoints}đ</strong>) ·
              ✓ Đúng trọn: <strong>${r.correct}</strong> ·
              ✗ Sai / một phần: <strong>${r.incorrect ?? 0}</strong> ·
              ○ Bỏ trống: <strong>${r.missing ?? 0}</strong> ·
              Thời gian: <strong>${formatDurationVi(r.seconds)}</strong>
            </p>
          ` : `
            <div class="banner green mt-1" style="margin-bottom:8px">
              <strong>Bài tự luận · Đối chiếu rubric &amp; bài mẫu chuẩn SGK</strong> (không chấm điểm tự động).
              Thời gian làm bài: <strong>${formatDurationVi(r.seconds)}</strong>.
            </div>
          `}
        </div>
        <div style="font-weight:800;font-size:17px;color:var(--blue)">${encouragement}</div>
      </div>

      ${hasSelf ? `
        <div class="banner neutral mt-2" data-self-assess-summary>
          <strong>Phần tự luận &amp; tự đánh giá tham khảo:</strong>
          ${selfSum.writtenCount}/${selfSum.total} câu đã viết ·
          ${selfSum.checkedCriteria}/${selfSum.totalCriteria} tiêu chí rubric đã tự tick ·
          Điểm tự ước lượng tham khảo: <strong>${selfSum.estimatedPoints} / ${selfSum.suggestedMaxPoints}đ</strong>
          <small class="muted">(tách biệt hoàn toàn với điểm chấm tự động).</small>
        </div>
      ` : ''}

      ${hasAuto ? `
        <div class="tabs mt-2" style="margin-bottom:8px">
          <button type="button" class="${breakdownTab === 'subject' ? 'primary' : 'outline'} small-btn" data-bd-tab="subject">Theo phân môn Sử / Địa</button>
          <button type="button" class="${breakdownTab === 'skill' ? 'primary' : 'outline'} small-btn" data-bd-tab="skill">Theo dạng bài</button>
          <button type="button" class="${breakdownTab === 'unit' ? 'primary' : 'outline'} small-btn" data-bd-tab="unit">Theo chủ đề</button>
        </div>
        <div>${breakdownHtml}</div>
      ` : ''}

      <div class="row mt-2">
        <button type="button" class="primary" id="retry-wrong-result" ${incorrectIds.length ? '' : 'disabled'}>Luyện lại ${incorrectIds.length} câu chưa đúng / bỏ trống</button>
        <a class="btn outline" href="#/home">Về trang chủ</a>
        <a class="btn outline" href="#/exam">Làm đề khác</a>
      </div>
    </div>

    <h2>Chữa bài chi tiết (${visibleRows.length}/${reviewRows.length} câu)</h2>
    <div class="tabs">
      <button type="button" class="${reviewFilter === 'all' ? 'primary' : 'outline'} small-btn" data-rv-filter="all">Tất cả (${reviewRows.length})</button>
      <button type="button" class="${reviewFilter === 'wrong' ? 'primary' : 'outline'} small-btn" data-rv-filter="wrong">Chỉ câu sai / chưa trọn</button>
      <button type="button" class="${reviewFilter === 'unanswered' ? 'primary' : 'outline'} small-btn" data-rv-filter="unanswered">Chỉ câu bỏ trống</button>
    </div>

    ${visibleRows.map(({ idx, q, resp, outcome }) => {
      const ctxHtml = bank.resolveContext(q);
      const img = bank.resolveImage(q);
      const badge = outcome.status === 'correct'
        ? '<span class="badge green">✓ Đúng</span>'
        : outcome.status === 'unanswered'
          ? '<span class="badge amber">○ Bỏ trống</span>'
          : outcome.status === 'self_assess'
            ? '<span class="badge">✍️ Tự đánh giá</span>'
            : q.kind === 'tf_group'
              ? `<span class="badge red">Đúng ${outcome.correctSubCount}/${outcome.totalSubCount} ý (${outcome.pointsEarned}/${outcome.maxPoints}đ)</span>`
              : '<span class="badge red">✗ Sai</span>';

      return `
        <details class="review-item" ${outcome.status === 'incorrect' ? 'open' : ''}>
          <summary>
            <span>Câu ${idx + 1} · ${escapeHtml(stripHtml(q.prompt).slice(0, 92))}</span>
            ${badge}
          </summary>
          ${ctxHtml ? `<div class="passage">${sanitizeHtml(ctxHtml)}</div>` : ''}
          ${img ? `<div class="figure-box"><img class="figure-img" src="${escapeHtml(img.path)}" alt="${escapeHtml(img.alt || '')}"></div>` : ''}
          <p><strong>${sanitizeHtml(q.prompt)}</strong></p>

          ${q.kind === 'mcq' || q.kind === 'tf' ? `
            <div class="mb-1">
              ${q.options.map((opt) => {
                const isAcc = q.answerSpec.acceptedOptionIds.includes(opt.id);
                const isPicked = resp === opt.id;
                return `<div class="${isAcc ? 'goodtext' : isPicked ? 'badtext' : ''}">${sanitizeHtml(formatOptionText(q, opt.id))} ${isAcc ? '✓' : isPicked ? '✗' : ''}</div>`;
              }).join('')}
            </div>
          ` : ''}

          ${q.kind === 'tf_group' ? `
            <div class="mb-1">
              ${(q.statements || []).map((st) => {
                const sub = outcome.subResults?.[st.id];
                const ok = Boolean(sub?.ok);
                const userTxt = sub?.actual === true ? 'Đúng' : sub?.actual === false ? 'Sai' : 'Trống';
                const expTxt = q.answerSpec.answers[st.id] ? 'Đúng' : 'Sai';
                return `<div class="${ok ? 'goodtext' : 'badtext'}"><strong>${escapeHtml(st.id)})</strong> ${sanitizeHtml(st.text)} — Em chọn: <em>${userTxt}</em> · Đáp án: <strong>${expTxt}</strong> ${ok ? '✓' : '✗'}</div>`;
              }).join('')}
            </div>
          ` : ''}

          ${q.kind === 'self_assess' && q.modelAnswer ? `
            <div class="passage"><strong>Gợi ý đáp án chuẩn SGK:</strong><br>${sanitizeHtml(q.modelAnswer)}</div>
          ` : ''}

          <p>
            Em trả lời: <strong>${sanitizeHtml(formatUserResponse(q, resp))}</strong><br>
            Đáp án chuẩn: <strong>${sanitizeHtml(outcome.expectedSummary)}</strong><br>
            ${sanitizeHtml(outcome.explanationVi || '')}
          </p>
        </details>
      `;
    }).join('') || '<div class="card"><p class="muted">Không có câu nào trong nhóm lọc này. Tuyệt vời!</p></div>'}
  `;

  container.querySelectorAll('[data-bd-tab]').forEach((btn) => {
    btn.addEventListener('click', () => { breakdownTab = btn.dataset.bdTab; renderResult(container, ctx); });
  });
  container.querySelectorAll('[data-rv-filter]').forEach((btn) => {
    btn.addEventListener('click', () => { reviewFilter = btn.dataset.rvFilter; renderResult(container, ctx); });
  });
  container.querySelector('#retry-wrong-result')?.addEventListener('click', () => {
    const qs = incorrectIds.map((id) => bank.byId[id]).filter(Boolean);
    if (qs.length) ctx.startSessionFromQuestions('Luyện lại câu chưa đúng', qs, 'practice');
  });
}
