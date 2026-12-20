/**
 * Ngọc Diệp · Lịch sử & Địa lí 6 (HK I · KNTT) — V2 Application Bootstrap & Controller.
 * Zero external dependencies, strictly relative `./` paths for GitHub Pages subpath hosting.
 */

import { createQuestionBank } from './domain/question-bank.js';
import { createSession, recordAnswer, isSessionExpired, submitSession } from './domain/session.js';
import { buildFixedExam } from './domain/exam-generator.js';
import { createStorageRepository } from './storage/repository.js';
import { defaultClock } from './utils/time.js';
import { parseHash, navigate, getNavHighlight } from './router.js';
import { openConfirmModal, showToast, triggerDownload } from './ui/components.js';
import { renderHome } from './ui/home.js';
import { renderUnitsOverview, renderUnitDetail } from './ui/units.js';
import { renderTimeline } from './ui/timeline.js';
import { renderAtlas } from './ui/atlas.js';
import { renderFlashcards } from './ui/flashcards.js';
import { renderConcepts } from './ui/concepts.js';
import { renderPractice } from './ui/practice.js';
import { renderExam } from './ui/exam.js';
import { renderSession, updateSessionTimerDisplay } from './ui/session.js';
import { renderResult } from './ui/result.js';
import { renderReview } from './ui/review.js';
import { renderProgress } from './ui/progress.js';
import { renderSettings } from './ui/settings.js';
import { escapeHtml } from './utils/sanitize.js';

const appEl = document.getElementById('app');

async function fetchJson(relPath) {
  const res = await fetch(relPath, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status} khi tải ${relPath}`);
  return res.json();
}

async function loadBankBundle() {
  const manifest = await fetchJson('./data/manifest.json');
  const [curriculum, topics, groups, flashcards, lessons, blueprints, exams, pending, ...questionChunks] = await Promise.all([
    fetchJson(manifest.files.curriculum),
    fetchJson(manifest.files.topics),
    fetchJson(manifest.files.groups),
    fetchJson(manifest.files.flashcards),
    fetchJson(manifest.files.lessons),
    fetchJson(manifest.files.blueprints),
    fetchJson(manifest.files.exams),
    fetchJson(manifest.files.pending),
    ...manifest.files.questions.map((f) => fetchJson(f)),
  ]);
  return createQuestionBank({
    manifest,
    curriculum,
    topics,
    groups,
    flashcards,
    lessons,
    blueprints,
    exams,
    pending,
    questions: questionChunks.flat(),
  });
}

function renderFatalError(message, rawBackup = null) {
  appEl.innerHTML = `
    <div class="card">
      <h1 class="badtext">Không thể khởi động ứng dụng</h1>
      <p>${escapeHtml(message)}</p>
      <p class="muted">Lưu ý: nếu mở trực tiếp bằng <code>file://</code>, hãy chạy máy chủ tĩnh (<code>python3 -m http.server 8000</code>) rồi mở <code>http://localhost:8000/</code>.</p>
      <div class="row mt-2">
        <button type="button" class="primary" id="btn-retry-boot">Thử tải lại</button>
        ${rawBackup ? '<button type="button" class="outline" id="btn-dl-corrupt">Tải dữ liệu lỗi để sao lưu</button>' : ''}
      </div>
    </div>
  `;
  document.getElementById('btn-retry-boot')?.addEventListener('click', () => window.location.reload());
  document.getElementById('btn-dl-corrupt')?.addEventListener('click', () => {
    triggerDownload(rawBackup, 'ngocdiep-lsdl6-corrupt-backup.json');
  });
}

async function bootstrap() {
  let bank;
  try {
    bank = await loadBankBundle();
  } catch (err) {
    renderFatalError(err.message);
    return;
  }

  const clock = defaultClock;
  const repo = createStorageRepository({ clock });
  const loadRes = repo.load(bank);

  if (!loadRes.ok && loadRes.corruptKey) {
    renderFatalError(loadRes.error, loadRes.rawBackup);
    return;
  }

  let currentState = loadRes.state;

  const ctx = {
    bank,
    clock,
    repo,
    get state() { return currentState; },
    lastResult: null,
    query: {},
    setState(next) {
      currentState = next;
      const saveRes = repo.save(currentState);
      if (!saveRes.ok && saveRes.error) showToast(saveRes.error, 4000);
    },
    updateState(fn) {
      ctx.setState(fn(currentState));
    },
    async confirmReplaceActiveSession() {
      if (!currentState.activeSession) return true;
      const choice = await openConfirmModal({
        title: 'Bỏ bài đang làm?',
        message: `Bạn đang làm dở “<strong>${escapeHtml(currentState.activeSession.title)}</strong>”. Bắt đầu bài mới sẽ hủy bài hiện tại.`,
        confirmText: 'Bỏ bài cũ & Bắt đầu mới',
        cancelText: 'Quay lại bài cũ',
        danger: true,
        detailed: true,
      });
      if (choice === 'confirm') return true;
      if (choice === 'cancel') {
        ctx.resumeSession();
      }
      return false;
    },
    async discardActiveSession() {
      if (!currentState.activeSession) return false;
      const s = currentState.activeSession;
      const ok = await openConfirmModal({
        title: 'Hủy bài đang làm?',
        message: `Bạn có chắc muốn hủy bài “<strong>${escapeHtml(s.title)}</strong>” không?${s.mode === 'exam' ? ' Bài thi này sẽ không được chấm điểm.' : ' Các câu đã kiểm tra trong chế độ luyện tập vẫn được giữ trong thống kê.'}`,
        confirmText: 'Hủy bài đang làm',
        cancelText: 'Giữ lại',
        danger: true,
      });
      if (!ok) return false;
      ctx.updateState((st) => ({ ...st, activeSession: null }));
      showToast('Đã hủy bài đang làm dở.');
      renderCurrentRoute();
      return true;
    },
    async startBuiltSession(built) {
      if (!built?.ok) {
        showToast(built?.error || 'Không thể tạo phiên học.');
        return;
      }
      const ok = await ctx.confirmReplaceActiveSession();
      if (!ok) return;
      ctx.updateState((st) => ({
        ...st,
        activeSession: createSession({
          mode: built.mode,
          isFullExam: built.isFullExam,
          blueprintId: built.blueprintId,
          title: built.title,
          items: built.items,
          durationSeconds: built.durationSeconds,
          seed: built.seed,
        }, clock),
      }));
      navigate('#/session');
    },
    async startSessionFromQuestions(title, questions, mode = 'practice') {
      if (!questions || !questions.length) {
        showToast('Không có câu hỏi phù hợp.');
        return;
      }
      const ok = await ctx.confirmReplaceActiveSession();
      if (!ok) return;
      ctx.updateState((st) => ({
        ...st,
        activeSession: createSession({
          mode,
          isFullExam: false,
          title,
          items: questions.map((q) => ({ questionId: q.id, revision: q.revision || 1, optionOrder: null, sectionSkill: q.skill })),
          durationSeconds: null,
        }, clock),
      }));
      navigate('#/session');
    },
    startFixedExam(examId) {
      const built = buildFixedExam(examId, bank);
      ctx.startBuiltSession(built);
    },
    resumeSession() {
      if (!currentState.activeSession) { navigate('#/home'); return; }
      if (isSessionExpired(currentState.activeSession, clock)) {
        ctx.performSubmit({ auto: true });
        return;
      }
      navigate('#/session');
    },
    answerCurrentQuestion(questionId, response) {
      const res = recordAnswer(currentState, questionId, response, bank, clock);
      if (res.expired) {
        ctx.performSubmit({ auto: true });
        return;
      }
      if (res.changed) {
        ctx.setState(res.state);
        renderSession(appEl, ctx);
      }
    },
    saveDraftResponse(questionId, response, { silent = false } = {}) {
      const s = currentState.activeSession;
      if (!s) return;
      if (isSessionExpired(s, clock)) {
        ctx.performSubmit({ auto: true });
        return;
      }
      ctx.updateState((st) => ({
        ...st,
        activeSession: {
          ...st.activeSession,
          responses: { ...st.activeSession.responses, [questionId]: response },
        },
      }));
      if (!silent) renderSession(appEl, ctx);
    },
    performSubmit({ auto = false, interrupted = false } = {}) {
      if (!currentState.activeSession) return;
      const sub = submitSession(currentState, bank, { auto, interrupted }, clock);
      ctx.setState(sub.state);
      if (sub.result) {
        ctx.lastResult = sub.result;
      }
      if (auto && !sub.alreadySubmitted) {
        showToast('Hết giờ! Bài thi đã được tự động nộp.', 4000);
      }
      navigate('#/result');
    },
  };

  function renderCurrentRoute() {
    const route = parseHash();
    ctx.query = { ...route.query };

    const highlight = getNavHighlight(route.name);
    document.querySelectorAll('#main-nav a').forEach((a) => {
      a.classList.toggle('active', a.dataset.route === highlight);
    });

    switch (route.name) {
      case 'home': renderHome(appEl, ctx); break;
      case 'units': renderUnitsOverview(appEl, ctx); break;
      case 'unit': renderUnitDetail(appEl, ctx, route.param); break;
      case 'timeline': renderTimeline(appEl, ctx); break;
      case 'atlas': renderAtlas(appEl, ctx); break;
      case 'flashcards': renderFlashcards(appEl, ctx); break;
      case 'concepts': renderConcepts(appEl, ctx, route.param); break;
      case 'practice': renderPractice(appEl, ctx); break;
      case 'exam': renderExam(appEl, ctx); break;
      case 'session': renderSession(appEl, ctx); break;
      case 'result': renderResult(appEl, ctx); break;
      case 'review': renderReview(appEl, ctx); break;
      case 'progress': renderProgress(appEl, ctx); break;
      case 'settings': renderSettings(appEl, ctx); break;
      default: renderHome(appEl, ctx);
    }

    if (currentState.activeSession && isSessionExpired(currentState.activeSession, clock)) {
      ctx.performSubmit({ auto: true });
    }
  }

  setInterval(() => {
    const s = currentState.activeSession;
    if (!s || !s.deadlineAt) return;
    if (isSessionExpired(s, clock)) {
      ctx.performSubmit({ auto: true });
      return;
    }
    if (parseHash().name === 'session') {
      updateSessionTimerDisplay(ctx);
    }
  }, 500);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && currentState.activeSession && isSessionExpired(currentState.activeSession, clock)) {
      ctx.performSubmit({ auto: true });
    }
  });

  repo.subscribe(() => {
    const raw = repo.readRaw();
    if (!raw) return;
    try {
      const remote = JSON.parse(raw);
      if (remote && remote.schemaVersion === 2) {
        currentState = remote;
        const route = parseHash();
        if (['home', 'progress', 'review', 'session'].includes(route.name)) {
          renderCurrentRoute();
        }
      }
    } catch { /* ignore */ }
  });

  document.addEventListener('keydown', (e) => {
    if (parseHash().name !== 'session') return;
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag)) return;
    if (document.getElementById('modal-root')?.innerHTML.trim()) return;

    const s = currentState.activeSession;
    if (!s) return;
    if (e.altKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      document.getElementById('q-prev')?.click();
    } else if (e.altKey && e.key === 'ArrowRight') {
      e.preventDefault();
      document.getElementById('q-next')?.click();
    } else if (/^[1-4]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const idx = Number(e.key) - 1;
      const btns = appEl.querySelectorAll('[data-opt-id]');
      if (btns[idx] && !btns[idx].disabled) {
        btns[idx].click();
      }
    }
  });

  window.addEventListener('hashchange', () => {
    renderCurrentRoute();
    window.scrollTo(0, 0);
  });

  renderCurrentRoute();
}

bootstrap();
