import { escapeHtml, sanitizeHtml } from '../utils/sanitize.js';

let londonHour = 9;

export function renderAtlas(container, ctx) {
  const { bank } = ctx;
  const earthLayers = bank.lessons.earthLayersTable;
  const mountainTable = bank.lessons.mountainComparison;
  const plates = bank.lessons.tectonicPlates || [];
  const hanoiHour = (londonHour + 7) % 24;

  const figLayers = bank.assetsById['fig-cau-tao-trai-dat.svg'];
  const figPlates = bank.assetsById['fig-cac-dia-mang.svg'];
  const figRotation = bank.assetsById['fig-tu-quay-trai-dat.svg'];
  const figMountains = bank.assetsById['fig-nui-tre-nui-gia.svg'];

  container.innerHTML = `
    <div class="eyebrow muted">Module đặc thù Phân môn Địa lí · 4 Chủ đề HK I</div>
    <h1>🌍 Bảng tra Trái Đất, Múi giờ &amp; 7 Địa mảng</h1>
    <p class="muted mb-2">Tổng hợp số liệu chuẩn SGK KNTT Địa lí 6, công cụ tính giờ Luân Đôn ↔ Hà Nội và bộ 4 lược đồ trực quan.</p>

    <section class="card mb-2">
      <h2>1. Chuyển động tự quay quanh trục &amp; Công cụ tính múi giờ</h2>
      <div class="grid cols-2">
        <div>
          <p>Trái Đất hình cầu, tự quay quanh trục từ <strong>Tây sang Đông</strong> (24 giờ / vòng), sinh ra 3 hệ quả: <strong>ngày đêm luân phiên</strong>, <strong>giờ trên Trái Đất</strong> (24 múi giờ), và <strong>sự lệch hướng chuyển động</strong>.</p>
          <div class="banner neutral mt-1">
            <strong>Thử tính giờ nhanh (Hà Nội múi +7, Luân Đôn múi 0):</strong>
            <div class="row mt-1">
              <label class="field" style="flex:1">
                <span>Giờ tại Luân Đôn (0–23h):</span>
                <input type="number" id="tz-london-input" min="0" max="23" value="${londonHour}">
              </label>
              <div style="padding-top:20px">
                <span class="badge green" id="tz-hanoi-output" style="font-size:15px;padding:8px 14px">Hà Nội: ${hanoiHour} giờ (${hanoiHour >= 12 && hanoiHour < 18 ? 'chiều' : hanoiHour >= 18 ? 'tối' : 'sáng'})</span>
              </div>
            </div>
            <small class="muted">Công thức: Giờ Hà Nội = (Giờ Luân Đôn + 7) mod 24. Ví dụ đề cương Câu 3: Luân Đôn 9 giờ → Hà Nội 16 giờ chiều.</small>
          </div>
        </div>
        ${figRotation ? `
          <div class="figure-box" style="margin:0">
            <img class="figure-img" src="${escapeHtml(figRotation.path)}" alt="${escapeHtml(figRotation.alt)}">
            <div class="figure-caption">${escapeHtml(figRotation.alt)}</div>
          </div>
        ` : ''}
      </div>
    </section>

    <section class="card mb-2">
      <h2>2. Bảng tra 3 lớp cấu tạo bên trong Trái Đất</h2>
      <div class="grid cols-2">
        ${earthLayers ? `
          <div class="table-scroll">
            <table>
              <thead>
                <tr>${earthLayers.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${earthLayers.rows.map((r) => `<tr>${r.map((c, i) => i === 0 ? `<td><strong>${sanitizeHtml(c)}</strong></td>` : `<td>${sanitizeHtml(c)}</td>`).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>
        ` : ''}
        ${figLayers ? `
          <div class="figure-box" style="margin:0">
            <img class="figure-img" src="${escapeHtml(figLayers.path)}" alt="${escapeHtml(figLayers.alt)}">
            <div class="figure-caption">${escapeHtml(figLayers.alt)}</div>
          </div>
        ` : ''}
      </div>
    </section>

    <section class="card mb-2">
      <h2>3. Lược đồ 7 Địa mảng lớn &amp; Hướng dịch chuyển</h2>
      ${figPlates ? `
        <div class="figure-box">
          <img class="figure-img" src="${escapeHtml(figPlates.path)}" alt="${escapeHtml(figPlates.alt)}">
          <div class="figure-caption">${escapeHtml(figPlates.alt)}</div>
        </div>
      ` : ''}
      <div class="table-scroll mt-1">
        <table>
          <thead>
            <tr><th>Địa mảng lớn</th><th>Vị trí / Ghi nhớ nổi bật</th><th>Tương tác tiêu biểu</th></tr>
          </thead>
          <tbody>
            ${plates.map((p) => `
              <tr>
                <td><strong>${escapeHtml(p.name)}</strong></td>
                <td>${sanitizeHtml(p.note)}</td>
                <td>${sanitizeHtml(p.interaction)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>

    <section class="card mb-2">
      <h2>4. Quá trình Nội sinh – Ngoại sinh: Núi trẻ vs Núi già</h2>
      <div class="grid cols-2">
        ${mountainTable ? `
          <div class="table-scroll">
            <table>
              <thead>
                <tr>${mountainTable.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${mountainTable.rows.map((r) => `<tr>${r.map((c, i) => i === 0 ? `<td><strong>${sanitizeHtml(c)}</strong></td>` : `<td>${sanitizeHtml(c)}</td>`).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>
        ` : ''}
        ${figMountains ? `
          <div class="figure-box" style="margin:0">
            <img class="figure-img" src="${escapeHtml(figMountains.path)}" alt="${escapeHtml(figMountains.alt)}">
            <div class="figure-caption">${escapeHtml(figMountains.alt)}</div>
          </div>
        ` : ''}
      </div>
    </section>

    <div class="row">
      <a class="btn primary" href="#/practice?subject=dialy">Luyện bài tập Địa lí →</a>
      <a class="btn outline" href="#/practice?subject=dialy&kind=tf_group">Luyện Đúng/Sai 4 ý Địa lí</a>
    </div>
  `;

  const input = container.querySelector('#tz-london-input');
  const out = container.querySelector('#tz-hanoi-output');
  input?.addEventListener('input', () => {
    const val = Math.max(0, Math.min(23, Math.floor(Number(input.value) || 0)));
    londonHour = val;
    const hn = (val + 7) % 24;
    const period = hn >= 18 ? 'tối' : hn >= 12 ? 'chiều' : 'sáng';
    const nextDay = val + 7 >= 24 ? ' (ngày hôm sau)' : '';
    if (out) out.textContent = `Hà Nội: ${hn} giờ ${period}${nextDay}`;
  });
}
