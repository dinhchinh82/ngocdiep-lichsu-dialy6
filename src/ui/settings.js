import { escapeHtml } from '../utils/sanitize.js';
import { exportBackupJson, exportParentCsv, inspectBackupPayload, applyBackupImport } from '../storage/backup.js';
import { STORAGE_KEY, BACKUP_APP_ID, BROADCAST_CHANNEL } from '../storage/migration.js';
import { openConfirmModal, showToast, triggerDownload } from './components.js';

let pendingInspection = null;

export function renderSettings(container, ctx) {
  const { bank, state, repo, clock } = ctx;

  container.innerHTML = `
    <div class="eyebrow muted">Cài đặt &amp; Sao lưu dữ liệu cục bộ</div>
    <h1>⚙ Cài đặt &amp; Dữ liệu</h1>

    <section class="card mb-2">
      <h2>Thông tin học sinh</h2>
      <form id="settings-name-form" class="row mt-1">
        <label class="field" style="flex:1;min-width:220px">
          <span>Tên hiển thị</span>
          <input type="text" id="display-name-input" value="${escapeHtml(state.settings?.displayName || 'Ngọc Diệp')}" maxlength="40">
        </label>
        <div style="padding-top:22px">
          <button type="submit" class="primary">Lưu tên</button>
        </div>
      </form>
      <small class="muted mt-1" style="display:block">
        Không gian lưu trữ cô lập: <code>${escapeHtml(STORAGE_KEY)}</code> · Kênh đồng bộ: <code>${escapeHtml(BROADCAST_CHANNEL)}</code> · Mã ứng dụng sao lưu: <code>${escapeHtml(BACKUP_APP_ID)}</code> (không xung đột với môn Tiếng Anh).
      </small>
    </section>

    <section class="card mb-2">
      <h2>Sao lưu &amp; Báo cáo phụ huynh</h2>
      <p class="muted">Xuất toàn bộ tiến độ học tập dưới dạng JSON (để chuyển máy / lưu dự phòng) hoặc xuất bảng điểm CSV mở bằng Excel.</p>
      <div class="row mt-2">
        <button type="button" class="primary" id="btn-export-json">⬇ Tải file sao lưu JSON</button>
        <button type="button" class="outline" id="btn-export-csv">📊 Xuất báo cáo CSV (Excel)</button>
      </div>
    </section>

    <section class="card mb-2">
      <h2>Khôi phục từ bản sao lưu JSON</h2>
      <p class="muted">Hệ thống kiểm tra định danh <code>app: "${escapeHtml(BACKUP_APP_ID)}"</code> để chặn nhập nhầm dữ liệu từ môn học khác, đồng thời tự tạo bản dự phòng trước khi ghi đè.</p>
      <label class="field mt-1">
        <span>Chọn file JSON hoặc dán nội dung JSON sao lưu:</span>
        <input type="file" id="import-file" accept=".json,application/json">
      </label>
      <label class="field mt-1">
        <span>Hoặc dán trực tiếp nội dung JSON:</span>
        <textarea id="import-paste" placeholder='{"app":"${escapeHtml(BACKUP_APP_ID)}","schemaVersion":2,...}'></textarea>
      </label>
      <div class="row mt-1">
        <button type="button" class="outline" id="import-preview-btn">Kiểm tra file sao lưu</button>
      </div>
      <div id="import-result-area" class="mt-2">
        ${pendingInspection ? renderInspectionBox(pendingInspection) : ''}
      </div>
    </section>

    <section class="card">
      <h2 class="badtext">Vùng nguy hiểm</h2>
      <p class="muted">Xóa sạch tiến độ môn Lịch sử &amp; Địa lí 6 trên trình duyệt này (không ảnh hưởng môn Tiếng Anh hay môn khác).</p>
      <button type="button" class="danger mt-1" id="btn-reset-all">Xóa toàn bộ tiến độ môn này</button>
    </section>
  `;

  container.querySelector('#settings-name-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = container.querySelector('#display-name-input')?.value?.trim() || 'Ngọc Diệp';
    ctx.updateState((st) => ({ ...st, settings: { ...st.settings, displayName: raw.slice(0, 40) } }));
    showToast('Đã cập nhật tên hiển thị.');
  });

  container.querySelector('#btn-export-json')?.addEventListener('click', () => {
    const json = exportBackupJson(ctx.state, bank, clock);
    triggerDownload(json, `ngocdiep-lichsu-dialy6-backup-${new Date(clock.now()).toISOString().slice(0, 10)}.json`);
    showToast('Đã xuất file sao lưu JSON.');
  });

  container.querySelector('#btn-export-csv')?.addEventListener('click', () => {
    const csv = exportParentCsv(ctx.state);
    triggerDownload(csv, `ngocdiep-lichsu-dialy6-ketqua-${new Date(clock.now()).toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
    showToast('Đã xuất file CSV báo cáo phụ huynh.');
  });

  container.querySelector('#import-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ta = container.querySelector('#import-paste');
    if (ta) ta.value = text;
  });

  container.querySelector('#import-preview-btn')?.addEventListener('click', () => {
    const raw = container.querySelector('#import-paste')?.value || '';
    pendingInspection = inspectBackupPayload(raw, bank);
    renderSettings(container, ctx);
  });

  container.querySelector('#import-apply-replace')?.addEventListener('click', async () => {
    if (!pendingInspection?.ok) return;
    const ok = await openConfirmModal({
      title: 'Ghi đè toàn bộ tiến độ hiện tại?',
      message: 'Hệ thống sẽ tự động lưu bản dự phòng trước khi ghi đè bằng dữ liệu sao lưu mới.',
      confirmText: 'Xác nhận ghi đè',
      danger: true,
    });
    if (!ok) return;
    repo.savePreImportBackup(ctx.state);
    ctx.setState(applyBackupImport(ctx.state, pendingInspection, 'replace'));
    pendingInspection = null;
    showToast('Đã khôi phục dữ liệu thành công!');
    renderSettings(container, ctx);
  });

  container.querySelector('#import-apply-merge')?.addEventListener('click', async () => {
    if (!pendingInspection?.ok) return;
    repo.savePreImportBackup(ctx.state);
    ctx.setState(applyBackupImport(ctx.state, pendingInspection, 'merge'));
    pendingInspection = null;
    showToast('Đã gộp dữ liệu sao lưu thành công!');
    renderSettings(container, ctx);
  });

  container.querySelector('#btn-reset-all')?.addEventListener('click', async () => {
    const ok = await openConfirmModal({
      title: 'Xóa toàn bộ tiến độ Lịch sử & Địa lí 6?',
      message: 'Toàn bộ lịch sử làm bài, thống kê câu hỏi và thẻ nhớ của môn này sẽ bị đặt lại về 0.',
      confirmText: 'Xóa sạch tiến độ',
      danger: true,
    });
    if (!ok) return;
    const cleared = repo.clearAll(bank.contentVersion);
    ctx.setState(cleared.state);
    ctx.lastResult = null;
    showToast('Đã đặt lại tiến độ môn Lịch sử & Địa lí 6.');
    renderSettings(container, ctx);
  });
}

function renderInspectionBox(res) {
  if (!res.ok) {
    return `<div class="banner red" id="import-error-box"><strong>Không thể nhập:</strong> ${escapeHtml(res.error)}</div>`;
  }
  return `
    <div class="banner green" id="import-preview-box">
      <strong>✓ File sao lưu hợp lệ!</strong><br>
      Lịch sử: <strong>${res.preview.historyCount}</strong> bài ·
      Câu đã làm: <strong>${res.preview.seenCount}</strong> ·
      Thẻ nhớ: <strong>${res.preview.flashcardCount}</strong>
      ${res.warnings?.length ? `<br><small>${escapeHtml(res.warnings.join(' '))}</small>` : ''}
      <div class="row mt-1">
        <button type="button" class="primary small-btn" id="import-apply-replace">Thay thế toàn bộ</button>
        <button type="button" class="outline small-btn" id="import-apply-merge">Gộp với dữ liệu hiện tại</button>
      </div>
    </div>
  `;
}
