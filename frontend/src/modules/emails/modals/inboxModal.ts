import { emailService } from '../../../services';
import type { EmailAccount, EmailMessage } from '../../../types';
import { copyWithFeedback } from '../../../utils/clipboard';
import { formatDateTime } from '../../../utils/format';
import { escapeHtml, extractErrorMessage, openModal, showError, showLoading } from '../../../utils/swal';

function renderInboxRows(messages: EmailMessage[]): string {
  return messages
    .map((m, idx) => {
      const mainOtp = (m.otp_codes || [])[0] || '';
      const timeText = formatDateTime(m.created_at);
      return `
        <tr style="border-bottom:1px solid #f1f5f9;">
          <td style="padding:10px 12px;white-space:nowrap;color:#64748b;font-size:12px;">${escapeHtml(timeText)}</td>
          <td style="padding:10px 12px;">
            <div style="font-weight:700;color:#0f172a;">${escapeHtml(m.subject)}</div>
            <div style="font-size:12px;color:#64748b;">${escapeHtml(m.from_address)}</div>
          </td>
          <td style="padding:10px 12px;text-align:center;">
            ${
              mainOtp
                ? `<span style="display:inline-block;background:#eef2ff;color:#3730a3;font-weight:800;font-size:15px;letter-spacing:1.5px;padding:4px 12px;border-radius:8px;font-family:monospace;">${escapeHtml(
                    mainOtp
                  )}</span>`
                : '<span style="color:#94a3b8;">—</span>'
            }
          </td>
          <td style="padding:10px 12px;text-align:center;white-space:nowrap;">
            ${
              mainOtp
                ? `<button type="button" class="swal-copy-otp-btn" data-otp="${escapeHtml(
                    mainOtp
                  )}" style="background:#4f46e5;color:#fff;border:none;border-radius:6px;padding:5px 10px;font-size:12px;font-weight:600;cursor:pointer;margin-right:6px;">Copy mã</button>`
                : ''
            }
            <button type="button" class="swal-toggle-html-btn" data-idx="${idx}" style="background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:6px;padding:5px 10px;font-size:12px;font-weight:600;cursor:pointer;">Xem thư</button>
          </td>
        </tr>
        <tr id="swal-mail-preview-${idx}" style="display:none;background:#f8fafc;">
          <td colspan="4" style="padding:10px 12px;">
            ${
              m.html
                ? `<iframe sandbox="" style="width:100%;height:240px;border:1px solid #e2e8f0;border-radius:6px;background:#fff;" srcdoc="${escapeHtml(
                    m.html
                  )}"></iframe>`
                : `<pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;margin:0;color:#0f172a;">${escapeHtml(
                    m.text || m.intro
                  )}</pre>`
            }
          </td>
        </tr>
      `;
    })
    .join('');
}

export async function openEmailInboxModal(row: EmailAccount): Promise<void> {
  void showLoading('Đang tải hộp thư...', row.email_address);

  try {
    const inbox = await emailService.inbox(row.id);
    const msgs = inbox.messages || [];
    const html =
      msgs.length === 0
        ? `<div style="color:#64748b;padding:16px 0;">Hộp thư <strong>${escapeHtml(
            inbox.email_address
          )}</strong> hiện chưa có thư mới. Hãy bấm <strong>Tải lại hộp thư</strong> sau vài giây.</div>`
        : `
          <div style="text-align:left;">
            <div style="border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;margin-bottom:14px;">
              <table style="width:100%;border-collapse:collapse;font-size:13px;">
                <thead>
                  <tr style="background:#f8fafc;color:#475569;border-bottom:1px solid #e2e8f0;">
                    <th style="padding:10px 12px;text-align:left;">Thời gian</th>
                    <th style="padding:10px 12px;text-align:left;">Người gửi & Tiêu đề</th>
                    <th style="padding:10px 12px;text-align:center;">Mã OTP</th>
                    <th style="padding:10px 12px;text-align:center;">Thao tác</th>
                  </tr>
                </thead>
                <tbody>${renderInboxRows(msgs)}</tbody>
              </table>
            </div>
          </div>
        `;

    const res = await openModal({
      title: `Hộp thư: ${row.email_address}`,
      html,
      width: 860,
      showDenyButton: true,
      denyButtonText: 'Tải lại hộp thư',
      denyButtonColor: '#10b981',
      confirmButtonText: 'Đóng',
      didOpen: () => {
        document.querySelectorAll<HTMLElement>('.swal-copy-otp-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            void copyWithFeedback(btn, btn.getAttribute('data-otp') || '', {
              resetMs: 1800,
              fallbackPrefix: 'Mã OTP: ',
            });
          });
        });
        document.querySelectorAll<HTMLElement>('.swal-toggle-html-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = btn.getAttribute('data-idx');
            const previewRow = idx ? document.getElementById(`swal-mail-preview-${idx}`) : null;
            if (previewRow) {
              const hidden = previewRow.style.display === 'none';
              previewRow.style.display = hidden ? 'table-row' : 'none';
              btn.textContent = hidden ? 'Ẩn thư' : 'Xem thư';
            }
          });
        });
      },
    });

    if (res.isDenied) {
      await openEmailInboxModal(row);
    }
  } catch (err) {
    await showError('Không thể đọc hộp thư', extractErrorMessage(err));
  }
}
