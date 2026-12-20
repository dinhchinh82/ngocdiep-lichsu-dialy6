import { escapeHtml, sanitizeHtml } from '../utils/sanitize.js';

let regionFilter = 'all'; // all | china | greece-rome

export function renderTimeline(container, ctx) {
  const { bank } = ctx;
  const events = bank.lessons.timeline || [];
  const filtered = regionFilter === 'all'
    ? events
    : events.filter((ev) => ev.region === regionFilter);

  const compTable = bank.lessons.historyComparison;

  container.innerHTML = `
    <div class="eyebrow muted">Module đặc thù Phân môn Lịch sử · Bài 9 &amp; Bài 10</div>
    <h1>⏳ Dòng thời gian Cổ đại (Trung Quốc · Hy Lạp · La Mã)</h1>
    <p class="muted mb-2">Lọc các mốc lịch sử theo khu vực và bấm mở từng mốc để xem <strong>Bối cảnh – Diễn biến – Kết quả – Ý nghĩa</strong> bám sát SGK KNTT lớp 6.</p>

    <div class="tabs">
      <button type="button" class="${regionFilter === 'all' ? 'primary' : 'outline'} small-btn" data-tl-filter="all">Tất cả (${events.length})</button>
      <button type="button" class="${regionFilter === 'china' ? 'primary' : 'outline'} small-btn" data-tl-filter="china">Bài 9 · Trung Quốc cổ đại</button>
      <button type="button" class="${regionFilter === 'greece-rome' ? 'primary' : 'outline'} small-btn" data-tl-filter="greece-rome">Bài 10 · Hy Lạp &amp; La Mã cổ đại</button>
    </div>

    <section class="timeline-track mb-2" aria-label="Trục thời gian sự kiện lịch sử">
      ${filtered.map((ev, idx) => `
        <article class="timeline-item">
          <span class="timeline-dot" aria-hidden="true"></span>
          <div class="row between mb-1">
            <span class="tag history">${escapeHtml(ev.era)}</span>
            <span class="badge">${ev.region === 'china' ? 'Bài 9 · Trung Quốc' : 'Bài 10 · Hy Lạp – La Mã'}</span>
          </div>
          <h3>${escapeHtml(ev.title)}</h3>
          <p class="muted" style="font-size:14px">${sanitizeHtml(ev.summary)}</p>
          <details class="mt-1" ${idx === 0 ? 'open' : ''}>
            <summary style="cursor:pointer;font-weight:700;color:var(--blue)">Xem Bối cảnh – Diễn biến – Kết quả – Ý nghĩa</summary>
            <div class="passage mt-1" style="margin-bottom:0">
              <strong>Bối cảnh:</strong> ${sanitizeHtml(ev.context)}<br>
              <strong>Diễn biến / Đặc điểm:</strong> ${sanitizeHtml(ev.development)}<br>
              <strong>Kết quả &amp; Ý nghĩa:</strong> ${sanitizeHtml(ev.significance)}
            </div>
          </details>
        </article>
      `).join('')}
    </section>

    ${compTable ? `
      <section class="card mb-2">
        <h2>${escapeHtml(compTable.title)}</h2>
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                ${compTable.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${compTable.rows.map((row) => `
                <tr>${row.map((cell, ci) => ci === 0 ? `<td><strong>${sanitizeHtml(cell)}</strong></td>` : `<td>${sanitizeHtml(cell)}</td>`).join('')}</tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    ` : ''}

    <div class="row">
      <a class="btn primary" href="#/practice?subject=lichsu&kind=reorder">Luyện sắp xếp niên đại Lịch sử →</a>
      <a class="btn outline" href="#/practice?subject=lichsu">Luyện toàn bộ câu Lịch sử</a>
    </div>
  `;

  container.querySelectorAll('[data-tl-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      regionFilter = btn.dataset.tlFilter;
      renderTimeline(container, ctx);
    });
  });
}
