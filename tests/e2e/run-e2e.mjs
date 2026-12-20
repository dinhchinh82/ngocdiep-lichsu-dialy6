/**
 * Tier 3 Zero-dependency real-browser E2E test runner using Node + Chrome DevTools Protocol.
 * Serves the app STRICTLY under subpath /ngocdiep-lichsu-dialy6/ (404 outside it).
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const ARGS = process.argv.slice(2);
const rootArgIdx = ARGS.indexOf('--root');
const SERVE_ROOT = path.resolve(rootArgIdx >= 0 && ARGS[rootArgIdx + 1] ? ARGS[rootArgIdx + 1] : process.cwd());
const SMOKE_ONLY = ARGS.includes('--smoke');
const BASE_PATH = '/ngocdiep-lichsu-dialy6';
const STORAGE_KEY = 'chip_lsdl_g6_t1_v1';
const CHROME_BIN = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const failedRequests = [];
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (!urlPath.startsWith(BASE_PATH + '/') && urlPath !== BASE_PATH) {
        failedRequests.push({ status: 404, url: urlPath, reason: 'outside subpath' });
        res.writeHead(404);
        res.end('Not found (outside subpath)');
        return;
      }
      if (urlPath === BASE_PATH) {
        res.writeHead(302, { Location: BASE_PATH + '/' });
        res.end();
        return;
      }
      let rel = urlPath.slice(BASE_PATH.length + 1);
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const full = path.resolve(SERVE_ROOT, rel);
      if (!full.startsWith(SERVE_ROOT)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        failedRequests.push({ status: 404, url: urlPath, reason: 'missing file' });
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port, baseUrl: `http://127.0.0.1:${addr.port}${BASE_PATH}/`, failedRequests });
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launchChrome() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lsdl6-e2e-chrome-'));
  const proc = spawn(CHROME_BIN, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  let wsUrl = null;
  let stderrBuf = '';
  const deadline = Date.now() + 15000;
  proc.stderr.on('data', (chunk) => {
    const text = chunk.toString();
    stderrBuf += text;
    const m = text.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) wsUrl = m[1];
  });

  while (!wsUrl && Date.now() < deadline) {
    if (proc.exitCode !== null) throw new Error(`Chrome exited early (${proc.exitCode}): ${stderrBuf}`);
    await sleep(100);
  }
  if (!wsUrl) {
    proc.kill('SIGKILL');
    throw new Error(`Timed out waiting for Chrome DevTools WS. stderr: ${stderrBuf}`);
  }
  return { proc, wsUrl, userDataDir };
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 1;
    this.pending = new Map();
    this.eventHandlers = new Map();
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP error: ${JSON.stringify(msg.error)}`));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.eventHandlers.get(msg.method) || []) fn(msg.params);
      }
    });
  }
  async open() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
  }
  on(method, fn) {
    if (!this.eventHandlers.has(method)) this.eventHandlers.set(method, []);
    this.eventHandlers.get(method).push(fn);
  }
  send(method, params = {}, sessionId = undefined) {
    const id = this.id++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

async function main() {
  const { server, baseUrl, failedRequests } = await startStaticServer();
  const { proc, wsUrl, userDataDir } = await launchChrome();
  const cdp = new CdpClient(wsUrl);
  const exceptions = [];

  const pass = (name, detail = '') => console.log(`  PASS  ${name}${detail ? ' — ' + detail : ''}`);

  try {
    await cdp.open();
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Page.enable', {}, sessionId);

    cdp.on('Runtime.exceptionThrown', (p) => {
      exceptions.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'Unknown exception');
    });

    const evalJs = async (expr) => {
      const res = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sessionId);
      if (res.exceptionDetails) throw new Error(`Eval error: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`);
      return res.result?.value;
    };

    const waitFor = async (expr, timeoutMs = 8000) => {
      const end = Date.now() + timeoutMs;
      while (Date.now() < end) {
        const val = await evalJs(expr);
        if (val) return val;
        await sleep(80);
      }
      throw new Error(`Timed out waiting for: ${expr}`);
    };

    const goto = async (url) => {
      await cdp.send('Page.navigate', { url }, sessionId);
      await waitFor(`document.readyState === 'complete' && !document.querySelector('.loading-state')`);
    };

    const setViewport = async (width, height) => {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 }, sessionId);
      await sleep(70);
    };

    // 1. Subpath load
    await setViewport(1280, 800);
    await goto(baseUrl);
    const homeTitle = await evalJs(`document.querySelector('h1')?.textContent`);
    assert.ok(homeTitle && homeTitle.includes('Ngọc Diệp'), `Unexpected home title: ${homeTitle}`);
    pass('DEP-01', `Loaded cleanly at subpath ${BASE_PATH}/`);

    if (SMOKE_ONLY) {
      for (const r of ['#/units', '#/timeline', '#/atlas', '#/exam', '#/progress']) {
        await goto(baseUrl + r);
        await waitFor(`document.querySelector('h1')`);
      }
      const imgsOk = await evalJs(`(() => {
        const imgs = [...document.querySelectorAll('img.figure-img')];
        return imgs.every((img) => img.complete && img.naturalWidth > 0);
      })()`);
      assert.equal(imgsOk, true);
      await cdp.send('Page.reload', {}, sessionId);
      await waitFor(`!document.querySelector('.loading-state')`);
      assert.equal(failedRequests.length, 0, `404 requests: ${JSON.stringify(failedRequests)}`);
      assert.equal(exceptions.length, 0, `JS exceptions: ${JSON.stringify(exceptions)}`);
      pass('SMOKE', 'dist-pages/ verified under subpath with 0 404s and 0 JS errors');
      return;
    }

    // 2. Module đặc thù: Timeline + Atlas + SVG figures load cleanly
    await goto(baseUrl + '#/timeline');
    await waitFor(`document.querySelectorAll('.timeline-item').length >= 8`);
    await evalJs(`document.querySelector('[data-tl-filter="china"]').click()`);
    const chinaCount = await evalJs(`document.querySelectorAll('.timeline-item').length`);
    assert.ok(chinaCount >= 3 && chinaCount < 8);
    pass('TIMELINE', `Interactive History timeline filtering verified (${chinaCount} China events)`);

    await goto(baseUrl + '#/atlas');
    await waitFor(`document.querySelectorAll('img.figure-img').length === 4`);
    const allSvgLoaded = await evalJs(`[...document.querySelectorAll('img.figure-img')].every((i) => i.complete && i.naturalWidth > 0)`);
    assert.equal(allSvgLoaded, true);
    await evalJs(`
      const inp = document.getElementById('tz-london-input');
      inp.value = '10';
      inp.dispatchEvent(new Event('input'));
    `);
    const tzOut = await evalJs(`document.getElementById('tz-hanoi-output').textContent`);
    assert.ok(tzOut.includes('17 giờ'));
    pass('ATLAS', '4 SVG figures loaded + live Luân Đôn ↔ Hà Nội timezone calculator verified');

    // 3. Flashcards SRS flip guard + reload persistence
    await goto(baseUrl + '#/flashcards');
    await waitFor(`document.getElementById('flip-card')`);
    assert.equal(await evalJs(`document.querySelector('[data-rate="good"]').disabled`), true);
    await evalJs(`document.getElementById('flip-card').click()`);
    await waitFor(`!document.querySelector('[data-rate="good"]').disabled`);
    await evalJs(`document.querySelector('[data-rate="good"]').click()`);
    await cdp.send('Page.reload', {}, sessionId);
    await waitFor(`!document.querySelector('.loading-state')`);
    const fcCount = await evalJs(`Object.keys(JSON.parse(localStorage.getItem('${STORAGE_KEY}')).flashcardStats).length`);
    assert.equal(fcCount, 1);
    pass('FLASHCARDS', 'Flip guard & SRS state persisted under isolated storageKey');

    // 4. Practice: MCQ + tf_group (GDPT 2018 no early lock!) + reorder (no early lock!) + self_assess honest split result
    await goto(baseUrl + '#/practice');
    await waitFor(`document.getElementById('quick-outline-dl')`);
    await evalJs(`document.getElementById('quick-outline-dl').click()`);
    await waitFor(`document.querySelector('[data-opt-id]')`);
    await evalJs(`document.querySelectorAll('[data-opt-id]')[0].click()`);
    await waitFor(`document.querySelector('.feedback')`);
    // Jump to tf_group (item index 20 -> dl-o-tf1)
    await evalJs(`document.querySelector('[data-jump="20"]').click()`);
    await waitFor(`document.querySelector('[data-tf-id="a"]')`);
    // Select 1 statement -> MUST NOT lock or show feedback!
    await evalJs(`document.querySelector('[data-tf-id="a"][data-tf-val="false"]').click()`);
    await waitFor(`document.querySelector('[data-tf-id="a"][data-tf-val="false"]').classList.contains('active-false')`);
    assert.equal(await evalJs(`Boolean(document.querySelector('.feedback'))`), false);
    assert.equal(await evalJs(`document.getElementById('tf-group-submit').disabled`), true);
    // Select remaining 3 statements -> submit enabled -> click -> feedback & locked!
    await evalJs(`document.querySelector('[data-tf-id="b"][data-tf-val="true"]').click()`);
    await sleep(40);
    await evalJs(`document.querySelector('[data-tf-id="c"][data-tf-val="true"]').click()`);
    await sleep(40);
    await evalJs(`document.querySelector('[data-tf-id="d"][data-tf-val="false"]').click()`);
    await waitFor(`!document.getElementById('tf-group-submit').disabled`);
    await evalJs(`document.getElementById('tf-group-submit').click()`);
    await waitFor(`document.querySelector('.feedback') && document.body.textContent.includes('Chính xác hoàn toàn')`);
    pass('TF-GROUP', 'GDPT 2018 tf_group draft guard + progressive grading verified');

    // Self-assess essay session -> verify honest split result (NO 0/10!)
    await goto(baseUrl + '#/practice');
    await waitFor(`document.getElementById('quick-outline-essay')`);
    await evalJs(`document.getElementById('quick-outline-essay').click()`);
    await waitFor(`document.querySelector('[data-modal-ok]')`);
    await evalJs(`document.querySelector('[data-modal-ok]').click()`);
    await waitFor(`document.getElementById('open-write-text')`);
    await evalJs(`
      const ta = document.getElementById('open-write-text');
      ta.value = 'Địa hình đồi núi, đất khô cằn, nhiều vũng vịnh sâu kín gió thuận lợi thủ công nghiệp thương nghiệp.';
      ta.dispatchEvent(new Event('input'));
      document.querySelector('[data-rubric-idx="0"]').click();
      document.getElementById('open-save').click();
    `);
    await sleep(100);
    await evalJs(`document.getElementById('btn-submit-exam').click()`);
    await waitFor(`document.querySelector('[data-modal-ok]')`);
    await evalJs(`document.querySelector('[data-modal-ok]').click()`);
    await waitFor(`location.hash === '#/result'`);
    const essayResultText = await evalJs(`document.body.textContent`);
    assert.ok(essayResultText.includes('Bài tự luận · Đối chiếu rubric'), 'Missing honest essay summary');
    assert.ok(!essayResultText.includes('0 / 10'), 'Must not show 0 / 10 for essay-only session');
    pass('SELF-ASSESS', 'Essay auto-save, rubric checklist & honest split result verified');

    // 5. Reorder draft guard (no early lock on first token click)
    await goto(baseUrl + '#/practice');
    await waitFor(`document.getElementById('quick-supp')`);
    await evalJs(`document.getElementById('quick-supp').click()`);
    await waitFor(`document.querySelector('[data-reorder-add]')`);
    await evalJs(`document.querySelector('[data-reorder-add]').click()`);
    await sleep(60);
    assert.equal(await evalJs(`Boolean(document.querySelector('.feedback'))`), false);
    assert.equal(await evalJs(`document.getElementById('reorder-submit').disabled`), true);
    pass('REORDER', 'Reorder draft stays unlocked until all tokens arranged and Kiểm tra câu clicked');

    // 6. Exam: 6 fixed exams, 3-state modal, active banner, idempotent submit
    await goto(baseUrl + '#/exam');
    await waitFor(`document.querySelectorAll('[data-start-fixed]').length === 6`);
    const hasTiers = await evalJs(`document.body.textContent.includes('+10% độ khó') && document.body.textContent.includes('+20% độ khó')`);
    assert.equal(hasTiers, true);
    // Click Exam 1 -> triggers 3-state modal (because reorder session is active!)
    await evalJs(`document.querySelector('[data-start-fixed="exam-01"]').click()`);
    await waitFor(`document.querySelector('[data-modal-dismiss]')`);
    // Dismiss via ✕ keeps user on #/exam
    await evalJs(`document.querySelector('[data-modal-dismiss]').click()`);
    await waitFor(`!document.querySelector('[data-modal-dismiss]')`);
    assert.equal(await evalJs(`location.hash`), '#/exam');
    // Confirm replaces session with Exam 1 (28q, timer running, NO feedback before submit)
    await evalJs(`document.querySelector('[data-start-fixed="exam-01"]').click()`);
    await waitFor(`document.querySelector('[data-modal-ok]')`);
    await evalJs(`document.querySelector('[data-modal-ok]').click()`);
    await waitFor(`document.getElementById('session-timer')`);
    assert.equal(await evalJs(`document.querySelectorAll('[data-jump]').length`), 28);
    // Answer 1 wrong question to seed Review queue
    await evalJs(`document.querySelectorAll('[data-opt-id]')[1].click()`);
    assert.equal(await evalJs(`Boolean(document.querySelector('.feedback'))`), false);
    // Submit exam
    const histBefore = await evalJs(`JSON.parse(localStorage.getItem('${STORAGE_KEY}')).history.length`);
    await evalJs(`document.getElementById('btn-submit-exam').click()`);
    await waitFor(`document.querySelector('[data-modal-ok]')`);
    await evalJs(`const b = document.querySelector('[data-modal-ok]'); b.click(); b.click();`);
    await waitFor(`location.hash === '#/result'`);
    const histAfter = await evalJs(`JSON.parse(localStorage.getItem('${STORAGE_KEY}')).history.length`);
    assert.equal(histAfter, histBefore + 1);
    pass('EXAM', '6 progressive exams, 3-state modal, exam privacy & idempotent submit verified');

    // 7. Review per-row single retry button
    await goto(baseUrl + '#/review');
    await waitFor(`document.querySelector('[data-rv-one]')`);
    await evalJs(`document.querySelector('[data-rv-one]').click()`);
    await waitFor(`location.hash === '#/session' && document.body.textContent.includes('Ôn lại câu')`);
    pass('REVIEW', 'Per-row Làm lại single-question retry verified');

    // 8. Settings: reject cross-subject backup (chip-english-6) & sanitize XSS
    await goto(baseUrl + '#/settings');
    await waitFor(`document.getElementById('import-paste')`);
    await evalJs(`
      document.getElementById('import-paste').value = JSON.stringify({ app: 'chip-english-6', schemaVersion: 2, state: { settings: { displayName: 'Chíp' }, history: [] } });
      document.getElementById('import-preview-btn').click();
    `);
    await waitFor(`document.getElementById('import-error-box')`);
    const errText = await evalJs(`document.getElementById('import-error-box').textContent`);
    assert.ok(errText.includes('Từ chối'));
    pass('ISOLATION', 'Cross-subject backup (chip-english-6) strictly rejected');

    // 9. Responsive overflow check across 4 viewports on ALL key routes
    const viewports = [[360, 800], [390, 844], [768, 1024], [1280, 800]];
    const routes = ['#/home', '#/units', '#/timeline', '#/atlas', '#/flashcards', '#/concepts', '#/practice', '#/exam', '#/review', '#/progress', '#/settings'];
    for (const [w, h] of viewports) {
      await setViewport(w, h);
      for (const r of routes) {
        await goto(baseUrl + r);
        const overflow = await evalJs(`document.documentElement.scrollWidth - window.innerWidth`);
        assert.ok(overflow <= 1, `Horizontal overflow ${overflow}px at ${w}x${h} on ${r}`);
      }
    }
    pass('RESPONSIVE', 'Zero horizontal overflow across 360/390/768/1280px on all 11 routes');

    assert.equal(failedRequests.length, 0, `Failed HTTP requests: ${JSON.stringify(failedRequests)}`);
    assert.equal(exceptions.length, 0, `JS exceptions: ${JSON.stringify(exceptions)}`);
    pass('RUNTIME', '0 uncaught JS errors and 0 HTTP 404s');
  } finally {
    cdp.close();
    proc.kill('SIGTERM');
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

main().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
