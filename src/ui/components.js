/**
 * Shared accessible UI helpers: toast, 3-state confirmation modal, active session banner, download trigger.
 */

import { escapeHtml, sanitizeHtml } from '../utils/sanitize.js';
import { isItemAnswered } from '../domain/session.js';

let toastTimer = null;

export function showToast(message, durationMs = 2800) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = String(message || '');
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), durationMs);
}

/**
 * Accessible custom confirmation modal.
 * detailed=true resolves 'confirm' | 'cancel' | 'dismiss'.
 */
export function openConfirmModal({
  title = 'Xác nhận',
  message = '',
  confirmText = 'Đồng ý',
  cancelText = 'Hủy',
  danger = false,
  detailed = false,
} = {}) {
  const root = document.getElementById('modal-root');
  if (!root) return Promise.resolve(detailed ? 'dismiss' : false);

  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    root.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-box">
          <div class="row between mb-1" style="flex-wrap:nowrap;align-items:flex-start">
            <h2 id="modal-title" style="margin-bottom:0">${escapeHtml(title)}</h2>
            <button type="button" class="outline small-btn" data-modal-dismiss aria-label="Đóng hộp thoại" style="min-height:36px;padding:4px 10px">✕</button>
          </div>
          <p class="muted">${sanitizeHtml(message)}</p>
          <div class="row mt-2" style="justify-content:flex-end">
            <button type="button" class="outline" data-modal-cancel>${escapeHtml(cancelText)}</button>
            <button type="button" class="${danger ? 'danger' : 'primary'}" data-modal-ok>${escapeHtml(confirmText)}</button>
          </div>
        </div>
      </div>
    `;

    const cleanup = (reason) => {
      document.removeEventListener('keydown', onKey);
      root.innerHTML = '';
      if (prevFocus && typeof prevFocus.focus === 'function') {
        try { prevFocus.focus(); } catch { /* ignore */ }
      }
      resolve(detailed ? reason : (reason === 'confirm'));
    };

    const onKey = (e) => {
      if (e.key === 'Escape') cleanup('dismiss');
    };

    root.querySelector('[data-modal-cancel]')?.addEventListener('click', () => cleanup('cancel'));
    root.querySelector('[data-modal-ok]')?.addEventListener('click', () => cleanup('confirm'));
    root.querySelector('[data-modal-dismiss]')?.addEventListener('click', () => cleanup('dismiss'));
    root.querySelector('.modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) cleanup('dismiss');
    });
    document.addEventListener('keydown', onKey);
    root.querySelector(danger ? '[data-modal-cancel]' : '[data-modal-ok]')?.focus();
  });
}

export function renderActiveSessionBanner(state, bank) {
  const active = state?.activeSession;
  if (!active) return '';
  const answeredCount = active.items.filter((it) => isItemAnswered(active, bank.byId[it.questionId])).length;
  return `
    <div class="banner row between" data-active-session-banner>
      <div>
        <strong>Đang có bài chưa hoàn thành</strong><br>
        ${escapeHtml(active.title)} · ${answeredCount}/${active.items.length} câu
        ${active.mode === 'exam' ? ' · <em>Đồng hồ vẫn đang chạy</em>' : ''}
      </div>
      <div class="row">
        <button type="button" class="primary" data-resume-session>Tiếp tục bài cũ →</button>
        <button type="button" class="outline" data-discard-session>Hủy bài dở</button>
      </div>
    </div>
  `;
}

export function bindActiveSessionBanner(container, ctx) {
  container.querySelector('[data-resume-session]')?.addEventListener('click', () => ctx.resumeSession());
  container.querySelector('[data-discard-session]')?.addEventListener('click', () => ctx.discardActiveSession());
}

export function triggerDownload(content, filename, mimeType = 'application/json;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function renderEmptyState(title, desc, ctaHref = '#/home', ctaLabel = 'Về trang chủ') {
  return `
    <div class="card">
      <h2>${escapeHtml(title)}</h2>
      <p class="muted">${escapeHtml(desc)}</p>
      <div class="row mt-2">
        <a class="btn primary" href="${escapeHtml(ctaHref)}">${escapeHtml(ctaLabel)}</a>
      </div>
    </div>
  `;
}

export function renderAccuracyBadge(accuracy) {
  if (accuracy === null || accuracy === undefined) {
    return '<span class="badge">Chưa có mẫu</span>';
  }
  if (accuracy >= 80) return `<span class="badge green">✓ ${accuracy}%</span>`;
  if (accuracy >= 60) return `<span class="badge amber">! ${accuracy}%</span>`;
  return `<span class="badge red">⚠ ${accuracy}%</span>`;
}
