import { escapeHtml, sanitizeHtml, highlightPromptKeywords } from '../utils/sanitize.js';
import { formatClock } from '../utils/time.js';
import { countVietnameseWords } from '../utils/normalize.js';
import { SKILL_LABELS, SOURCE_LABELS } from '../domain/question-bank.js';
import { gradeQuestion, isTfGroupComplete } from '../domain/grading.js';
import { isItemAnswered, isPracticeQuestionLocked, getRemainingSeconds, toggleMark, setCursor, isSessionExpired } from '../domain/session.js';
import { openConfirmModal, showToast, renderEmptyState } from './components.js';
import { navigate } from '../router.js';

let mobilePassageOpen = true;
let mobilePaletteOpen = false;
let lastRenderedSessionId = null;
let lastRenderedCursor = -1;
let lastFiveMinWarned = null;
let lastOneMinWarned = null;
let submittingLock = false;
let draftTimer = null;

export function updateSessionTimerDisplay(ctx) {
  const s = ctx.state.activeSession;
  if (!s || !s.deadlineAt) return;
  const el = document.getElementById('session-timer');
  const rem = getRemainingSeconds(s, ctx.clock);
  if (el) {
    el.textContent = formatClock(rem);
    el.classList.toggle('urgent', rem <= 300);
  }
  if (rem <= 300 && rem > 60 && lastFiveMinWarned !== s.sessionId) {
    lastFiveMinWarned = s.sessionId;
    showToast('Còn 5 phút! Hãy kiểm tra lại các câu đánh dấu xem lại.', 4000);
  }
  if (rem <= 60 && rem > 0 && lastOneMinWarned !== s.sessionId) {
    lastOneMinWarned = s.sessionId;
    showToast('Chỉ còn 1 phút! Hệ thống sẽ tự nộp khi hết giờ.', 4000);
  }
}

export function renderSession(container, ctx) {
  const { bank, state, clock } = ctx;
  const session = state.activeSession;

  if (!session) {
    container.innerHTML = renderEmptyState(
      'Chưa có bài đang làm',
      'Hãy chọn một bài luyện tập hoặc đề thi thử để bắt đầu.',
      '#/practice',
      'Mở trang Luyện tập'
    );
    return;
  }

  if (isSessionExpired(session, clock)) {
    ctx.performSubmit({ auto: true });
    return;
  }

  const items = session.items;
  const cursor = Math.max(0, Math.min(items.length - 1, session.cursor || 0));
  const item = items[cursor];
  const q = bank.byId[item.questionId];
  if (!q) {
    container.innerHTML = renderEmptyState('Lỗi dữ liệu câu hỏi', 'Không tìm thấy câu hỏi trong ngân hàng.', '#/home');
    return;
  }

  const isExamLike = session.mode === 'exam' || session.mode === 'mini_test';
  const isPractice = session.mode === 'practice';
  const userResp = session.responses?.[q.id];
  const doneCount = items.filter((it) => isItemAnswered(session, bank.byId[it.questionId])).length;
  const pct = Math.round((doneCount / items.length) * 100);
  const isMarked = (session.marks || []).includes(q.id);
  const imageAsset = bank.resolveImage(q);
  const contextHtml = bank.resolveContext(q);
  const label = q.provenance?.locator || SOURCE_LABELS[q.sourceId] || q.sourceId;

  const showFeedback = isPractice && q.kind !== 'self_assess' && isPracticeQuestionLocked(session, q);
  const outcome = showFeedback ? gradeQuestion(q, userResp) : null;
  const hasSplitPassage = Boolean(contextHtml || imageAsset);

  let interactionHtml = '';
  if (q.kind === 'mcq' || q.kind === 'tf') {
    const displayOpts = bank.getDisplayOptions(q, item.optionOrder);
    interactionHtml = `
      <div class="options" role="group" aria-label="Các lựa chọn trả lời">
        ${displayOpts.map((opt, idx) => {
          const isSelected = userResp === opt.id;
          const isAccepted = q.answerSpec.acceptedOptionIds.includes(opt.id);
          let cls = isSelected ? 'selected' : '';
          let statusTxt = '';
          if (showFeedback) {
            if (isAccepted) { cls += ' correct'; statusTxt = ' ✓'; }
            else if (isSelected) { cls += ' incorrect'; statusTxt = ' ✗'; }
          }
          const letter = displayOpts.length === 2 ? (idx === 0 ? 'Đ' : 'S') : String.fromCharCode(65 + idx);
          return `
            <button type="button" class="option ${cls}" data-opt-id="${escapeHtml(opt.id)}" aria-pressed="${isSelected}" ${showFeedback ? 'disabled' : ''}>
              <span class="letter">${letter}</span>
              <span>${sanitizeHtml(opt.text)}${statusTxt}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;
  } else if (q.kind === 'tf_group') {
    const curMap = userResp && typeof userResp === 'object' ? userResp : {};
    const allChosen = isTfGroupComplete(q, curMap);
    interactionHtml = `
      <div class="tf-group-list" role="group" aria-label="Câu hỏi Đúng Sai 4 ý">
        ${(q.statements || []).map((st) => {
          const val = curMap[st.id];
          const sub = outcome?.subResults?.[st.id];
          const rowCls = showFeedback && sub ? (sub.ok ? 'ok' : 'bad') : '';
          return `
            <div class="tf-row ${rowCls}">
              <div class="tf-statement">
                <strong>${escapeHtml(st.id)})</strong> ${sanitizeHtml(st.text)}
                ${showFeedback && sub ? `<br><small class="${sub.ok ? 'goodtext' : 'badtext'}">${sub.ok ? '✓ Chính xác' : `✗ Đáp án đúng: ${sub.expected ? 'Đúng' : 'Sai'}`}</small>` : ''}
              </div>
              <div class="tf-btns">
                <button type="button" class="tf-btn ${val === true ? 'active-true' : ''}" data-tf-id="${escapeHtml(st.id)}" data-tf-val="true" aria-pressed="${val === true}" ${showFeedback ? 'disabled' : ''}>Đúng</button>
                <button type="button" class="tf-btn ${val === false ? 'active-false' : ''}" data-tf-id="${escapeHtml(st.id)}" data-tf-val="false" aria-pressed="${val === false}" ${showFeedback ? 'disabled' : ''}>Sai</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      ${isPractice && !showFeedback ? `
        <div class="row mt-2">
          <button type="button" class="primary" id="tf-group-submit" ${allChosen ? '' : 'disabled'}>Kiểm tra câu (${Object.keys(curMap).filter((k) => typeof curMap[k] === 'boolean').length}/${(q.statements || []).length} ý)</button>
          <small class="muted">Chọn đủ 4 ý a/b/c/d rồi bấm Kiểm tra câu (chấm lũy tiến 10%/25%/50%/100%).</small>
        </div>
      ` : ''}
    `;
  } else if (q.kind === 'fill') {
    const val = typeof userResp === 'string' ? userResp : '';
    interactionHtml = `
      <form id="text-answer-form" class="mt-1">
        <label class="field">
          <span>Nhập câu trả lời ngắn (giữ nguyên dấu tiếng Việt nếu có):</span>
          <input type="text" id="text-answer-input" value="${escapeHtml(val)}" placeholder="Nhập đáp án…" autocomplete="off" ${showFeedback ? 'disabled' : ''}>
        </label>
        <div class="row mt-1">
          <button type="submit" class="primary" ${showFeedback ? 'disabled' : ''}>${isPractice ? 'Kiểm tra đáp án' : 'Lưu câu trả lời'}</button>
        </div>
      </form>
    `;
  } else if (q.kind === 'reorder') {
    const chosenIds = Array.isArray(userResp) ? userResp : [];
    const tokMap = new Map((q.tokens || []).map((t) => [t.id, t.text]));
    const remainingTokens = (q.tokens || []).filter((t) => !chosenIds.includes(t.id));
    interactionHtml = `
      <div class="mt-1">
        <small class="muted"><strong>Thứ tự em đang sắp xếp</strong> (dùng nút ← → hoặc × để chỉnh):</small>
        <div class="reorder-answer" id="reorder-answer">
          ${chosenIds.length ? chosenIds.map((tid, idx) => `
            <span class="word-token">
              <span>${idx + 1}. ${escapeHtml(tokMap.get(tid) || tid)}</span>
              ${!showFeedback ? `
                <span class="word-token-actions">
                  <button type="button" data-reorder-left="${idx}" ${idx === 0 ? 'disabled' : ''} aria-label="Chuyển trái">←</button>
                  <button type="button" data-reorder-right="${idx}" ${idx === chosenIds.length - 1 ? 'disabled' : ''} aria-label="Chuyển phải">→</button>
                  <button type="button" data-reorder-remove="${escapeHtml(tid)}" aria-label="Bỏ mục">×</button>
                </span>
              ` : ''}
            </span>
          `).join('') : '<span class="muted">Bấm chọn từng thẻ bên dưới theo đúng trình tự…</span>'}
        </div>

        <small class="muted"><strong>Các thẻ cần sắp xếp:</strong></small>
        <div class="reorder-bank">
          ${remainingTokens.map((t) => `
            <button type="button" class="outline small-btn" data-reorder-add="${escapeHtml(t.id)}" ${showFeedback ? 'disabled' : ''}>${escapeHtml(t.text)}</button>
          `).join('') || '<span class="muted">Đã chọn hết các thẻ.</span>'}
        </div>

        ${!showFeedback ? `
          <div class="row">
            <button type="button" class="primary" id="reorder-submit" ${chosenIds.length === (q.tokens || []).length ? '' : 'disabled'}>${isPractice ? 'Kiểm tra câu' : 'Lưu câu trả lời'}</button>
            <button type="button" class="outline" id="reorder-clear" ${chosenIds.length ? '' : 'disabled'}>Xếp lại từ đầu</button>
          </div>
        ` : ''}
      </div>
    `;
  } else if (q.kind === 'self_assess') {
    const valObj = userResp && typeof userResp === 'object' ? userResp : { text: '', checked: [], revealed: false };
    const words = countVietnameseWords(valObj.text || '');
    const checklist = q.answerSpec.checklist || [];
    const checkedPts = (valObj.checked || []).reduce((s, idx) => s + (Number(checklist[idx]?.hintPoints) || 0), 0);
    const maxHintPts = Number(q.answerSpec.suggestedMaxPoints) || checklist.reduce((s, c) => s + (Number(c.hintPoints) || 0), 0);
    interactionHtml = `
      <div class="banner neutral">
        Câu tự luận này <strong>không chấm điểm tự động</strong>. Hãy tự trình bày ý chính (tự động lưu nháp), sau đó mở gợi ý đáp án &amp; tự tick rubric đối chiếu.
      </div>
      <label class="field">
        <span>Bài làm tự luận của em (<strong id="essay-word-count">${words}</strong> từ${q.answerSpec.minWords ? ` · gợi ý ≥ ${q.answerSpec.minWords} từ` : ''}):</span>
        <textarea id="open-write-text" placeholder="Trình bày câu trả lời của em theo từng ý rõ ràng…">${escapeHtml(valObj.text || '')}</textarea>
      </label>

      <div class="mt-2">
        <div class="row between">
          <strong>Rubric tự kiểm tra chuẩn SGK:</strong>
          <span class="badge green" id="essay-rubric-pts">Tự ước lượng: ${checkedPts.toFixed(2).replace(/\.00$/, '')} / ${maxHintPts.toFixed(2).replace(/\.00$/, '')} điểm</span>
        </div>
        ${checklist.map((item, idx) => {
          const text = typeof item === 'string' ? item : item.label;
          const pts = typeof item === 'object' && item.hintPoints ? ` (+${item.hintPoints}đ)` : '';
          return `
            <label class="checklist-item">
              <input type="checkbox" data-rubric-idx="${idx}" ${(valObj.checked || []).includes(idx) ? 'checked' : ''}>
              <span>${escapeHtml(text)}<strong>${escapeHtml(pts)}</strong></span>
            </label>
          `;
        }).join('')}
      </div>

      <div class="row mt-2">
        <button type="button" class="primary" id="open-save">Lưu bản nháp</button>
        <button type="button" class="outline" id="open-toggle-model">${valObj.revealed ? 'Ẩn gợi ý đáp án' : 'Đối chiếu gợi ý đáp án chuẩn'}</button>
      </div>
      ${valObj.revealed && q.modelAnswer ? `
        <div class="passage mt-2">
          <strong>Gợi ý đáp án chuẩn:</strong><br>${sanitizeHtml(q.modelAnswer)}
          ${q.explanationVi ? `<br><small class="muted">Ghi chú nguồn: ${sanitizeHtml(q.explanationVi)}</small>` : ''}
        </div>
      ` : ''}
    `;
  }

  let feedbackHtml = '';
  if (showFeedback && outcome) {
    const tfScoreLine = q.kind === 'tf_group'
      ? ` · Đúng <strong>${outcome.correctSubCount}/${outcome.totalSubCount}</strong> ý (đạt <strong>${outcome.pointsEarned}/${outcome.maxPoints}đ</strong>)`
      : '';
    feedbackHtml = `
      <div class="feedback ${outcome.status === 'correct' ? '' : 'bad'}" role="status">
        <strong>${outcome.status === 'correct' ? '✓ Chính xác hoàn toàn!' : `✗ Chưa đúng hết.${tfScoreLine} Đáp án: ${sanitizeHtml(outcome.expectedSummary)}`}</strong>
        <p class="mt-1 mb-1">${sanitizeHtml(outcome.explanationVi || '')}</p>
      </div>
    `;
  }

  const modeLabel = session.mode === 'exam'
    ? 'THI THỬ 60 PHÚT · Không hiện đáp án trước khi nộp'
    : session.mode === 'mini_test'
      ? 'MINI TEST · Không hiện đáp án trước khi nộp'
      : 'LUYỆN TẬP · Giải thích ngay sau khi kiểm tra';

  container.innerHTML = `
    <div class="testhead">
      <div style="min-width:0">
        <div class="eyebrow muted">${modeLabel}</div>
        <h1 style="margin:0;font-size:clamp(20px,3vw,26px)">${escapeHtml(session.title)}</h1>
      </div>
      ${session.deadlineAt
        ? `<div id="session-timer" class="timer" aria-live="off">${formatClock(getRemainingSeconds(session, clock))}</div>`
        : `<button type="button" class="outline" id="pause-home">Tạm nghỉ</button>`}
    </div>

    <div class="row between">
      <span class="muted">Câu <strong>${cursor + 1}/${items.length}</strong> · Đã làm ${doneCount}</span>
      <span class="pill">${pct}%</span>
    </div>
    <div class="progress"><div style="width:${pct}%"></div></div>

    <div class="workspace">
      <div class="workspace-content ${hasSplitPassage ? 'has-split' : ''}">
        ${hasSplitPassage ? `
          <div>
            <button type="button" class="outline passage-mobile-toggle" id="toggle-passage">${mobilePassageOpen ? 'Ẩn tư liệu / lược đồ' : 'Hiện tư liệu / lược đồ'}</button>
            <div class="passage-card ${mobilePassageOpen ? '' : 'collapsed'}" id="passage-panel">
              <div class="eyebrow muted">Tư liệu / Lược đồ tham chiếu</div>
              ${contextHtml ? `<div>${sanitizeHtml(contextHtml)}</div>` : ''}
              ${imageAsset ? `
                <div class="figure-box mt-1">
                  <img class="figure-img" src="${escapeHtml(imageAsset.path)}" alt="${escapeHtml(imageAsset.alt || 'Lược đồ minh họa')}">
                  <div class="figure-caption">${escapeHtml(imageAsset.alt || '')}</div>
                </div>
              ` : ''}
            </div>
          </div>
        ` : ''}

        <section class="card question-card" aria-label="Câu hỏi hiện tại">
          <div class="row between">
            <span class="tag ${q.subject === 'lichsu' ? 'history' : 'geo'}">${escapeHtml(SKILL_LABELS[q.skill] || q.skill)}</span>
            <small>${escapeHtml(label)}</small>
          </div>

          <h2 class="prompt" id="q-prompt" tabindex="-1">${highlightPromptKeywords(q.prompt)}</h2>

          ${interactionHtml}
          ${feedbackHtml}

          <div class="qnav">
            <button type="button" class="outline" id="q-prev" ${cursor === 0 ? 'disabled' : ''}>← Trước</button>
            <button type="button" class="outline" id="q-mark" aria-pressed="${isMarked}">${isMarked ? '★ Bỏ đánh dấu' : '☆ Xem lại'}</button>
            <button type="button" class="primary" id="q-next">${cursor === items.length - 1 ? 'Nộp bài' : 'Tiếp →'}</button>
          </div>
        </section>
      </div>

      <aside class="card palette" aria-label="Bảng câu hỏi">
        <div class="row between">
          <h3 style="margin:0">Danh sách câu</h3>
          <button type="button" class="outline small-btn palette-mobile-toggle" id="toggle-palette">${mobilePaletteOpen ? 'Thu gọn' : `Mở (${items.length})`}</button>
        </div>
        <div class="palette-body mt-1 ${mobilePaletteOpen ? '' : 'collapsed'}">
          <div class="numbers">
            ${items.map((it, i) => {
              const iq = bank.byId[it.questionId];
              const isAns = isItemAnswered(session, iq);
              let cl = '';
              if (isAns) {
                if (isExamLike || iq.kind === 'self_assess') cl = 'answered';
                else cl = gradeQuestion(iq, session.responses[iq.id]).status === 'correct' ? 'right' : 'wrong';
              }
              const mk = (session.marks || []).includes(it.questionId);
              return `<button type="button" class="${cl} ${i === cursor ? 'current' : ''} ${mk ? 'marked' : ''}" data-jump="${i}" aria-label="Câu ${i + 1}">${i + 1}</button>`;
            }).join('')}
          </div>
          <div class="legend">Ô màu: đã làm · gạch vàng: đánh dấu xem lại</div>
          <button type="button" class="primary" id="btn-submit-exam" style="width:100%">Nộp bài</button>
          ${isExamLike ? `<button type="button" class="outline mt-1" id="btn-go-home-exam" style="width:100%">Về trang chủ ${session.deadlineAt ? '(giờ vẫn chạy)' : ''}</button>` : ''}
        </div>
      </aside>
    </div>
  `;

  if (lastRenderedSessionId !== session.sessionId || lastRenderedCursor !== cursor) {
    if (lastRenderedSessionId !== session.sessionId) submittingLock = false;
    lastRenderedSessionId = session.sessionId;
    lastRenderedCursor = cursor;
    container.querySelector('#q-prompt')?.focus({ preventScroll: true });
  }

  container.querySelector('#toggle-passage')?.addEventListener('click', () => {
    mobilePassageOpen = !mobilePassageOpen;
    renderSession(container, ctx);
  });
  container.querySelector('#toggle-palette')?.addEventListener('click', () => {
    mobilePaletteOpen = !mobilePaletteOpen;
    renderSession(container, ctx);
  });

  container.querySelectorAll('[data-opt-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (showFeedback) return;
      ctx.answerCurrentQuestion(q.id, btn.dataset.optId);
    });
  });

  // tf_group: save draft on each statement click (NEVER lock early in practice!), grade on #tf-group-submit
  if (q.kind === 'tf_group') {
    const curMap = userResp && typeof userResp === 'object' ? { ...userResp } : {};
    container.querySelectorAll('[data-tf-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (showFeedback) return;
        const stId = btn.dataset.tfId;
        const val = btn.dataset.tfVal === 'true';
        const nextMap = { ...curMap, [stId]: val };
        if (isExamLike) {
          ctx.answerCurrentQuestion(q.id, nextMap);
        } else {
          ctx.saveDraftResponse(q.id, nextMap);
        }
      });
    });
    container.querySelector('#tf-group-submit')?.addEventListener('click', () => {
      ctx.answerCurrentQuestion(q.id, curMap);
    });
  }

  container.querySelector('#text-answer-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = container.querySelector('#text-answer-input')?.value || '';
    if (!val.trim()) { showToast('Vui lòng nhập đáp án.'); return; }
    ctx.answerCurrentQuestion(q.id, val);
  });

  // reorder: draft save on token clicks (NEVER lock early!), grade on #reorder-submit
  if (q.kind === 'reorder') {
    const currentSeq = Array.isArray(userResp) ? [...userResp] : [];
    container.querySelectorAll('[data-reorder-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.saveDraftResponse(q.id, [...currentSeq, btn.dataset.reorderAdd]);
      });
    });
    container.querySelectorAll('[data-reorder-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.saveDraftResponse(q.id, currentSeq.filter((id) => id !== btn.dataset.reorderRemove));
      });
    });
    container.querySelectorAll('[data-reorder-left]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.reorderLeft);
        if (idx > 0) {
          [currentSeq[idx - 1], currentSeq[idx]] = [currentSeq[idx], currentSeq[idx - 1]];
          ctx.saveDraftResponse(q.id, currentSeq);
        }
      });
    });
    container.querySelectorAll('[data-reorder-right]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.reorderRight);
        if (idx < currentSeq.length - 1) {
          [currentSeq[idx + 1], currentSeq[idx]] = [currentSeq[idx], currentSeq[idx + 1]];
          ctx.saveDraftResponse(q.id, currentSeq);
        }
      });
    });
    container.querySelector('#reorder-clear')?.addEventListener('click', () => ctx.saveDraftResponse(q.id, []));
    container.querySelector('#reorder-submit')?.addEventListener('click', () => ctx.answerCurrentQuestion(q.id, currentSeq));
  }

  // self_assess: live word counter + debounced auto-save + blur save
  if (q.kind === 'self_assess') {
    const readOpenState = () => {
      const text = container.querySelector('#open-write-text')?.value || '';
      const checked = [...container.querySelectorAll('[data-rubric-idx]:checked')].map((el) => Number(el.dataset.rubricIdx));
      const revealed = Boolean(ctx.state.activeSession?.responses?.[q.id]?.revealed);
      return { text, checked, revealed };
    };
    const textarea = container.querySelector('#open-write-text');
    textarea?.addEventListener('input', () => {
      const wc = container.querySelector('#essay-word-count');
      if (wc) wc.textContent = String(countVietnameseWords(textarea.value));
      clearTimeout(draftTimer);
      draftTimer = setTimeout(() => {
        ctx.saveDraftResponse(q.id, readOpenState(), { silent: true });
      }, 350);
    });
    textarea?.addEventListener('blur', () => {
      clearTimeout(draftTimer);
      ctx.saveDraftResponse(q.id, readOpenState(), { silent: true });
    });
    container.querySelectorAll('[data-rubric-idx]').forEach((cb) => {
      cb.addEventListener('change', () => {
        ctx.saveDraftResponse(q.id, readOpenState());
      });
    });
    container.querySelector('#open-save')?.addEventListener('click', () => {
      ctx.saveDraftResponse(q.id, readOpenState());
      showToast('Đã lưu bản nháp tự luận.');
    });
    container.querySelector('#open-toggle-model')?.addEventListener('click', () => {
      const st = readOpenState();
      ctx.saveDraftResponse(q.id, { ...st, revealed: !st.revealed });
    });
  }

  container.querySelector('#q-prev')?.addEventListener('click', () => {
    ctx.updateState((st) => ({ ...st, activeSession: setCursor(st.activeSession, cursor - 1) }));
    renderSession(container, ctx);
  });
  container.querySelector('#q-mark')?.addEventListener('click', () => {
    ctx.updateState((st) => ({ ...st, activeSession: toggleMark(st.activeSession, q.id) }));
    renderSession(container, ctx);
  });
  container.querySelector('#q-next')?.addEventListener('click', () => {
    if (cursor === items.length - 1) handleManualSubmit(ctx);
    else {
      ctx.updateState((st) => ({ ...st, activeSession: setCursor(st.activeSession, cursor + 1) }));
      renderSession(container, ctx);
    }
  });
  container.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ctx.updateState((st) => ({ ...st, activeSession: setCursor(st.activeSession, Number(btn.dataset.jump)) }));
      renderSession(container, ctx);
    });
  });
  container.querySelector('#btn-submit-exam')?.addEventListener('click', () => handleManualSubmit(ctx));
  container.querySelector('#pause-home')?.addEventListener('click', () => navigate('#/home'));
  container.querySelector('#btn-go-home-exam')?.addEventListener('click', () => navigate('#/home'));

  updateSessionTimerDisplay(ctx);
}

async function handleManualSubmit(ctx) {
  if (submittingLock) return;
  const s = ctx.state.activeSession;
  if (!s) return;
  const missing = s.items.filter((it) => {
    const q = ctx.bank.byId[it.questionId];
    return q && q.kind !== 'self_assess' && !isItemAnswered(s, q);
  }).length;

  const ok = await openConfirmModal({
    title: 'Nộp bài',
    message: missing > 0
      ? `Còn <strong>${missing}</strong> câu chấm tự động chưa trả lời. Bạn vẫn muốn nộp bài ngay?`
      : 'Bạn đã hoàn thành các câu hỏi. Nộp bài và xem kết quả chi tiết?',
    confirmText: 'Xác nhận nộp bài',
    cancelText: 'Quay lại làm tiếp',
  });
  if (!ok) return;
  submittingLock = true;
  try {
    ctx.performSubmit({ auto: false });
  } finally {
    setTimeout(() => { submittingLock = false; }, 400);
  }
}
