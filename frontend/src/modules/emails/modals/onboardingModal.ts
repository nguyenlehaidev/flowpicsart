import { emailService } from '../../../services';
import { onboardingService } from '../../../services/onboardingService';
import type { CLIStatus, EmailAccount, EmailMessage } from '../../../types';
import { bindCopyButtonById, copyWithFeedback } from '../../../utils/clipboard';
import { formatDateTime } from '../../../utils/format';
import {
  escapeHtml,
  extractErrorMessage,
  openFormModal,
  openModal,
  showError,
  showToast,
  showValidationError,
} from '../../../utils/swal';

function buildWizardHtml(row: EmailAccount): string {
  return `
    <div style="text-align:left;font-size:13.5px;display:flex;flex-direction:column;gap:14px;">
      <div style="border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;background:#f8fafc;">
        <div style="font-weight:700;color:#0f172a;margin-bottom:8px;">Bước 1: Dùng thông tin này để đăng ký tài khoản Picsart</div>
        <div style="display:grid;grid-template-columns:90px 1fr auto;gap:8px;align-items:center;">
          <span style="color:#64748b;font-weight:600;">Email:</span>
          <code style="background:#fff;border:1px solid #e2e8f0;padding:4px 8px;border-radius:6px;">${escapeHtml(row.email_address)}</code>
          <button type="button" id="wiz-copy-email" style="background:#4f46e5;color:#fff;border:none;border-radius:6px;padding:5px 10px;font-size:12px;font-weight:600;cursor:pointer;">Copy</button>

          <span style="color:#64748b;font-weight:600;">Mật khẩu:</span>
          <code style="background:#fff;border:1px solid #e2e8f0;padding:4px 8px;border-radius:6px;">${escapeHtml(row.password)}</code>
          <button type="button" id="wiz-copy-pass" style="background:#4f46e5;color:#fff;border:none;border-radius:6px;padding:5px 10px;font-size:12px;font-weight:600;cursor:pointer;">Copy</button>
        </div>
        <div style="margin-top:10px;">
          <a href="https://picsart.com" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#0f172a;color:#fff;padding:6px 12px;border-radius:6px;font-size:12.5px;font-weight:600;text-decoration:none;">Mở trang đăng ký Picsart ↗</a>
        </div>
      </div>

      <div style="border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;background:#fff;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <div style="font-weight:700;color:#0f172a;">Bước 2: Tự động bắt mã OTP (Auto-poll mỗi 4 giây)</div>
          <span id="wiz-poll-status" style="font-size:12px;color:#0ea5e9;font-weight:600;">Đang quét hộp thư...</span>
        </div>
        <div id="wiz-otp-box" style="color:#64748b;font-size:13px;">
          Chờ thư xác minh từ Picsart gửi tới <strong>${escapeHtml(row.email_address)}</strong>...
        </div>
      </div>

      <div style="border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;background:#f8fafc;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;">
          <div style="font-weight:700;color:#0f172a;">Bước 3: Đồng bộ Credit thật từ Picsart CLI (profile riêng: <code>email_${row.id}</code>)</div>
          <span id="wiz-cli-status" style="font-size:12px;color:#f59e0b;font-weight:600;">Chưa kết nối CLI</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          <button type="button" id="wiz-start-cli-login" style="background:#4f46e5;color:#fff;border:none;border-radius:6px;padding:7px 14px;font-size:12.5px;font-weight:600;cursor:pointer;">
            Đăng nhập Picsart CLI &amp; Lấy Credit thật
          </button>
          <span id="wiz-cli-link-wrap"></span>
        </div>
        <div id="wiz-cli-result" style="margin-top:8px;font-size:12.5px;color:#475569;">
          Sau khi đăng ký xong ở Bước 1–2, bấm nút trên để xác thực OAuth <code>gen-ai login</code> cho riêng tài khoản này — hệ thống sẽ tự lấy số dư Credit thật từ Picsart.
        </div>
      </div>
    </div>
  `;
}

function renderOtpTable(msgs: EmailMessage[]): string {
  return `
    <table style="width:100%;border-collapse:collapse;font-size:12.5px;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
      <thead>
        <tr style="background:#f8fafc;color:#475569;border-bottom:1px solid #e2e8f0;">
          <th style="padding:8px 10px;text-align:left;">Thời gian</th>
          <th style="padding:8px 10px;text-align:left;">Tiêu đề</th>
          <th style="padding:8px 10px;text-align:center;">Mã OTP</th>
          <th style="padding:8px 10px;text-align:center;">Thao tác</th>
        </tr>
      </thead>
      <tbody>
        ${msgs
          .map((m) => {
            const otp = (m.otp_codes || [])[0] || '';
            return `
              <tr style="border-bottom:1px solid #f1f5f9;">
                <td style="padding:8px 10px;color:#64748b;white-space:nowrap;">${escapeHtml(formatDateTime(m.created_at))}</td>
                <td style="padding:8px 10px;font-weight:600;color:#0f172a;">${escapeHtml(m.subject)}</td>
                <td style="padding:8px 10px;text-align:center;">
                  ${
                    otp
                      ? `<span style="background:#eef2ff;color:#3730a3;font-weight:800;font-size:14px;letter-spacing:1.5px;padding:3px 10px;border-radius:6px;font-family:monospace;">${escapeHtml(otp)}</span>`
                      : '—'
                  }
                </td>
                <td style="padding:8px 10px;text-align:center;">
                  ${
                    otp
                      ? `<button type="button" class="wiz-copy-otp" data-otp="${escapeHtml(otp)}" style="background:#4f46e5;color:#fff;border:none;border-radius:6px;padding:4px 10px;font-size:12px;font-weight:600;cursor:pointer;">Copy mã</button>`
                      : ''
                  }
                </td>
              </tr>
            `;
          })
          .join('')}
      </tbody>
    </table>
  `;
}

export async function openOnboardingWizardModal(row: EmailAccount, onCompleted?: () => void): Promise<void> {
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let cliPollTimer: ReturnType<typeof setInterval> | null = null;
  let isPolling = false;
  let isCliPolling = false;
  let attempt = 0;
  let cliSyncedData: CLIStatus | null = null;

  const stopTimers = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (cliPollTimer) {
      clearInterval(cliPollTimer);
      cliPollTimer = null;
    }
  };

  const pollCliStatusOnce = async () => {
    if (isCliPolling) return;
    isCliPolling = true;
    const statusEl = document.getElementById('wiz-cli-status');
    const resultEl = document.getElementById('wiz-cli-result');
    try {
      const st = await onboardingService.getCliLoginStatus(row.id);
      if (st.authenticated) {
        cliSyncedData = st;
        if (cliPollTimer) {
          clearInterval(cliPollTimer);
          cliPollTimer = null;
        }
        if (statusEl) {
          statusEl.textContent = 'Đã đồng bộ CLI ✓';
          statusEl.style.color = '#10b981';
        }
        if (resultEl) {
          resultEl.innerHTML = `
            <div style="background:#dcfce7;color:#166534;padding:8px 12px;border-radius:8px;font-weight:600;">
              Tài khoản Picsart: <code>${escapeHtml(st.authenticated_user)}</code> • Credit thật hiện có: <strong style="font-size:15px;">${escapeHtml(st.live_credits ?? 0)}</strong> credits
            </div>
          `;
        }
      }
    } catch {
      // Ignore transient polling errors
    } finally {
      isCliPolling = false;
    }
  };

  const pollInboxOnce = async () => {
    if (isPolling) return;
    isPolling = true;
    attempt += 1;
    const statusEl = document.getElementById('wiz-poll-status');
    const boxEl = document.getElementById('wiz-otp-box');
    if (statusEl) statusEl.textContent = `Đang kiểm tra (lần ${attempt})...`;

    try {
      const inbox = await emailService.inbox(row.id);
      const msgs = inbox.messages || [];
      if (msgs.length > 0 && boxEl) {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        if (statusEl) {
          statusEl.textContent = `Đã nhận ${msgs.length} thư ✓`;
          statusEl.style.color = '#10b981';
        }
        boxEl.innerHTML = renderOtpTable(msgs);
        boxEl.querySelectorAll<HTMLElement>('.wiz-copy-otp').forEach((btn) => {
          btn.addEventListener('click', () => {
            void copyWithFeedback(btn, btn.getAttribute('data-otp') || '', {
              resetMs: 0,
              fallbackPrefix: 'OTP: ',
            });
          });
        });
      }
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = `Lỗi quét IMAP: ${extractErrorMessage(err)}`;
        statusEl.style.color = '#ef4444';
      }
    } finally {
      isPolling = false;
    }
  };

  const result = await openModal<{ picsart_username: string | null | undefined; sync_from_cli: boolean }>({
    title: 'Onboarding Picsart & Đồng bộ Credit thật',
    html: buildWizardHtml(row),
    width: 780,
    showCancelButton: true,
    showDenyButton: true,
    confirmButtonText: 'Hoàn tất & Lưu (từ CLI)',
    denyButtonText: 'Lưu trực tiếp (không cần CLI)',
    cancelButtonText: 'Để sau',
    confirmButtonColor: '#10b981',
    denyButtonColor: '#4f46e5',
    didOpen: () => {
      bindCopyButtonById('wiz-copy-email', row.email_address);
      bindCopyButtonById('wiz-copy-pass', row.password);
      void pollInboxOnce();
      pollTimer = setInterval(() => void pollInboxOnce(), 4000);
      void pollCliStatusOnce();

      const startCliBtn = document.getElementById('wiz-start-cli-login') as HTMLButtonElement | null;
      if (startCliBtn) {
        startCliBtn.addEventListener('click', async () => {
          const statusEl = document.getElementById('wiz-cli-status');
          const linkWrap = document.getElementById('wiz-cli-link-wrap');
          startCliBtn.disabled = true;
          startCliBtn.textContent = 'Đang khởi tạo OAuth...';
          try {
            const started = await onboardingService.startCliLogin(row.id);
            if (statusEl) {
              statusEl.textContent = 'Đang chờ xác nhận OAuth trên trình duyệt...';
              statusEl.style.color = '#0ea5e9';
            }
            if (started.auth_url) {
              window.open(started.auth_url, '_blank', 'noopener,noreferrer');
              if (linkWrap) {
                linkWrap.innerHTML = `<a href="${escapeHtml(
                  started.auth_url
                )}" target="_blank" rel="noopener noreferrer" style="font-size:12.5px;color:#4f46e5;font-weight:600;text-decoration:underline;">Mở lại link OAuth Picsart ↗</a>`;
              }
            }
            if (cliPollTimer) clearInterval(cliPollTimer);
            cliPollTimer = setInterval(() => void pollCliStatusOnce(), 3000);
          } catch (err) {
            if (statusEl) {
              statusEl.textContent = extractErrorMessage(err);
              statusEl.style.color = '#ef4444';
            }
          } finally {
            startCliBtn.disabled = false;
            startCliBtn.textContent = 'Đăng nhập Picsart CLI & Lấy Credit thật';
          }
        });
      }
    },
    willClose: stopTimers,
    preConfirm: () => {
      if (!cliSyncedData || !cliSyncedData.authenticated) {
        showValidationError(
          'Chưa đồng bộ được CLI. Nếu Picsart trả lỗi 403, hãy bấm nút "Lưu trực tiếp (không cần CLI)" bên cạnh.'
        );
        return false;
      }
      return {
        picsart_username: cliSyncedData.authenticated_user,
        sync_from_cli: true,
      };
    },
  });

  if (result.isDenied) {
    const manual = await openFormModal({
      title: `Lưu tài khoản Picsart cho ${row.email_address}`,
      confirmText: 'Lưu ngay',
      fields: [
        {
          name: 'picsart_username',
          label: 'Picsart Username',
          value: (row.email_address || '').split('@')[0],
          required: true,
        },
        {
          name: 'current_credits',
          label: 'Số Credit hiện thấy trên tài khoản Picsart',
          type: 'number',
          value: 0,
          min: 0,
          required: true,
        },
        { name: 'notes', label: 'Ghi chú', type: 'textarea', value: 'Lưu thủ công do CLI nhận 403 từ Picsart' },
      ],
    });
    if (!manual) return;
    try {
      const pa = await onboardingService.complete(row.id, {
        picsart_username: manual.picsart_username,
        current_credits: manual.current_credits ?? 0,
        sync_from_cli: false,
        notes: manual.notes,
      });
      void showToast(`Đã lưu tài khoản Picsart: ${pa.picsart_username} (${pa.current_credits} credits)!`);
      if (onCompleted) onCompleted();
    } catch (err) {
      await showError('Lưu tài khoản Picsart thất bại', extractErrorMessage(err));
    }
    return;
  }

  if (!result.isConfirmed || !result.value) return;

  try {
    const pa = await onboardingService.complete(row.id, result.value);
    void showToast(`Đã đồng bộ & lưu Picsart: ${pa.picsart_username} (${pa.current_credits} credits thật)!`);
    if (onCompleted) onCompleted();
  } catch (err) {
    await showError('Lưu tài khoản Picsart thất bại', extractErrorMessage(err));
  }
}
