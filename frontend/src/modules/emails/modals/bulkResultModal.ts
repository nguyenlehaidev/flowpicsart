import type { EmailBulkGenerateResponse } from '../../../types';
import { bindCopyButtonById } from '../../../utils/clipboard';
import { escapeHtml, openModal } from '../../../utils/swal';

export async function openBulkGenerateResultModal(res: EmailBulkGenerateResponse): Promise<void> {
  const rows = res.created || [];
  const copyLines = rows.map((r) => `${r.email_address}|${r.password}`).join('\n');
  const errBlock =
    res.errors && res.errors.length > 0
      ? `<div style="margin-top:10px;padding:8px 10px;border-radius:8px;background:#fef2f2;color:#b91c1c;font-size:12px;">
          <strong>Lưu ý (${res.errors.length} lỗi):</strong> ${escapeHtml(res.errors[0])}
        </div>`
      : '';

  await openModal({
    icon: rows.length > 0 ? 'success' : 'warning',
    title: `Đã sinh ${res.created_count}/${res.requested_count} email`,
    width: 760,
    html: `
      <div style="text-align:left;font-size:13px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span style="color:#475569;">Danh sách <code>email | mật khẩu</code> vừa tạo:</span>
          <button type="button" id="bulk-copy-all" style="background:#4f46e5;color:#fff;border:none;border-radius:6px;padding:5px 12px;font-size:12px;font-weight:600;cursor:pointer;">
            Copy tất cả (${rows.length})
          </button>
        </div>
        <div style="max-height:280px;overflow:auto;border:1px solid #e2e8f0;border-radius:8px;">
          <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
            <thead>
              <tr style="background:#f8fafc;border-bottom:1px solid #e2e8f0;">
                <th style="padding:6px 10px;text-align:left;">#</th>
                <th style="padding:6px 10px;text-align:left;">Email</th>
                <th style="padding:6px 10px;text-align:left;">Mật khẩu</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r, i) => `
                    <tr style="border-bottom:1px solid #f1f5f9;">
                      <td style="padding:6px 10px;color:#64748b;">${i + 1}</td>
                      <td style="padding:6px 10px;font-family:monospace;">${escapeHtml(r.email_address)}</td>
                      <td style="padding:6px 10px;font-family:monospace;">${escapeHtml(r.password)}</td>
                    </tr>
                  `
                )
                .join('')}
            </tbody>
          </table>
        </div>
        ${errBlock}
      </div>
    `,
    confirmButtonText: 'Đóng',
    didOpen: () => {
      bindCopyButtonById('bulk-copy-all', copyLines, { resetMs: 0 });
    },
  });
}
