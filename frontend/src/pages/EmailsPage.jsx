import React, { useCallback, useEffect, useState } from 'react';
import { Inbox, Plus, Sparkles, Wand2 } from 'lucide-react';
import Swal from 'sweetalert2';
import DataTable from '../components/Common/DataTable';
import StatusBadge from '../components/Common/StatusBadge';
import { emailService, picsartService } from '../services';
import { onboardingService } from '../services/onboardingService';
import {
  confirmDelete,
  escapeHtml,
  extractErrorMessage,
  openDetailModal,
  openFormModal,
  showError,
  showToast,
} from '../utils/swal';

const STATUS_OPTIONS = [
  { value: 'new', label: 'New (Mới tạo)' },
  { value: 'registered', label: 'Registered (Đã đăng ký Picsart)' },
  { value: 'failed', label: 'Failed (Lỗi)' },
  { value: 'disabled', label: 'Disabled (Vô hiệu hóa)' },
];

export default function EmailsPage() {
  const [data, setData] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await emailService.list({
        page,
        page_size: 10,
        search: search || undefined,
        status: statusFilter || undefined,
      });
      setData(res);
    } catch (err) {
      showError('Không thể tải danh sách email', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async () => {
    const values = await openFormModal({
      title: 'Thêm mới Email thủ công',
      confirmText: 'Tạo mới',
      fields: [
        { name: 'email_address', label: 'Địa chỉ Email', type: 'email', required: true, placeholder: 'user@domain.com' },
        { name: 'password', label: 'Mật khẩu', required: true, placeholder: 'Mật khẩu >= 4 ký tự' },
        { name: 'provider', label: 'Nhà cung cấp', value: 'custom', required: true },
        { name: 'status', label: 'Trạng thái', type: 'select', value: 'new', options: STATUS_OPTIONS },
        { name: 'recovery_email', label: 'Email khôi phục', type: 'email' },
        { name: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    });
    if (!values) return;
    try {
      await emailService.create(values);
      showToast('Đã tạo email mới!');
      loadData();
    } catch (err) {
      showError('Tạo email thất bại', extractErrorMessage(err));
    }
  };

  const openOnboardingWizard = async (row) => {
    let pollTimer = null;
    let cliPollTimer = null;
    let isPolling = false;
    let isCliPolling = false;
    let attempt = 0;
    let cliSyncedData = null;

    const wizardHtml = `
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

    const bindCopyBtn = (id, text) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(text);
          const old = btn.textContent;
          btn.textContent = 'Đã copy ✓';
          btn.style.background = '#10b981';
          setTimeout(() => {
            btn.textContent = old;
            btn.style.background = '#4f46e5';
          }, 1500);
        } catch {
          showToast(text, 'info');
        }
      });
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
          boxEl.innerHTML = `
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
                    const t = m.created_at ? new Date(m.created_at).toLocaleString('vi-VN') : '—';
                    return `
                      <tr style="border-bottom:1px solid #f1f5f9;">
                        <td style="padding:8px 10px;color:#64748b;white-space:nowrap;">${escapeHtml(t)}</td>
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
          boxEl.querySelectorAll('.wiz-copy-otp').forEach((btn) => {
            btn.addEventListener('click', async () => {
              const code = btn.getAttribute('data-otp') || '';
              try {
                await navigator.clipboard.writeText(code);
                btn.textContent = 'Đã copy ✓';
                btn.style.background = '#10b981';
              } catch {
                showToast(`OTP: ${code}`, 'info');
              }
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

    const result = await Swal.fire({
      title: 'Onboarding Picsart & Đồng bộ Credit thật',
      html: wizardHtml,
      width: 780,
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: 'Hoàn tất & Lưu (từ CLI)',
      denyButtonText: 'Lưu trực tiếp (không cần CLI)',
      cancelButtonText: 'Để sau',
      confirmButtonColor: '#10b981',
      denyButtonColor: '#4f46e5',
      didOpen: () => {
        bindCopyBtn('wiz-copy-email', row.email_address);
        bindCopyBtn('wiz-copy-pass', row.password);
        pollInboxOnce();
        pollTimer = setInterval(pollInboxOnce, 4000);
        pollCliStatusOnce();

        const startCliBtn = document.getElementById('wiz-start-cli-login');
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
              cliPollTimer = setInterval(pollCliStatusOnce, 3000);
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
      willClose: () => {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        if (cliPollTimer) {
          clearInterval(cliPollTimer);
          cliPollTimer = null;
        }
      },
      preConfirm: () => {
        if (!cliSyncedData || !cliSyncedData.authenticated) {
          Swal.showValidationMessage(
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
        showToast(`Đã lưu tài khoản Picsart: ${pa.picsart_username} (${pa.current_credits} credits)!`);
        loadData();
      } catch (err) {
        showError('Lưu tài khoản Picsart thất bại', extractErrorMessage(err));
      }
      return;
    }

    if (!result.isConfirmed) return;

    try {
      const pa = await onboardingService.complete(row.id, result.value);
      showToast(`Đã đồng bộ & lưu Picsart: ${pa.picsart_username} (${pa.current_credits} credits thật)!`);
      loadData();
    } catch (err) {
      showError('Lưu tài khoản Picsart thất bại', extractErrorMessage(err));
    }
  };

  const handleGenerate = async () => {
    const values = await openFormModal({
      title: 'Sinh Email Tự Động',
      confirmText: 'Sinh Email & Mở Wizard',
      fields: [
        { name: 'prefix', label: 'Tiền tố Email', value: 'picsart', required: true },
        {
          name: 'provider',
          label: 'Loại hộp thư',
          type: 'select',
          value: 'cloudflare_imap',
          options: [
            { value: 'cloudflare_imap', label: 'Domain riêng @nexoratech.com.vn (Cloudflare Routing + IMAP)' },
            { value: 'mail.tm', label: 'mail.tm (Mail tạm miễn phí)' },
            { value: 'mail.gw', label: 'mail.gw (Mail tạm dự phòng)' },
            { value: 'custom', label: 'custom (Domain tùy chọn)' },
          ],
        },
        { name: 'domain', label: 'Domain (để trống dùng mặc định nexoratech.com.vn)', placeholder: 'nexoratech.com.vn' },
        { name: 'recovery_email', label: 'Email khôi phục (tùy chọn)', type: 'email' },
        { name: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    });
    if (!values) return;
    try {
      const created = await emailService.generate(values);
      showToast(`Đã tạo email: ${created.email_address}`);
      await loadData();
      openOnboardingWizard(created);
    } catch (err) {
      showError('Sinh email thất bại', extractErrorMessage(err));
    }
  };

  const handleOpenInbox = async (row) => {
    Swal.fire({
      title: `Đang tải hộp thư...`,
      text: row.email_address,
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading(),
    });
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
                  <tbody>
                    ${msgs
                      .map((m, idx) => {
                        const mainOtp = (m.otp_codes || [])[0] || '';
                        const timeText = m.created_at
                          ? new Date(m.created_at).toLocaleString('vi-VN')
                          : '—';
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
                      .join('')}
                  </tbody>
                </table>
              </div>
            </div>
          `;
      const res = await Swal.fire({
        title: `Hộp thư: ${row.email_address}`,
        html,
        width: 860,
        showDenyButton: true,
        denyButtonText: 'Tải lại hộp thư',
        denyButtonColor: '#10b981',
        confirmButtonText: 'Đóng',
        confirmButtonColor: '#4f46e5',
        didOpen: () => {
          document.querySelectorAll('.swal-copy-otp-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
              const code = btn.getAttribute('data-otp') || '';
              try {
                await navigator.clipboard.writeText(code);
                btn.textContent = 'Đã copy ✓';
                btn.style.background = '#10b981';
                setTimeout(() => {
                  btn.textContent = 'Copy mã';
                  btn.style.background = '#4f46e5';
                }, 1800);
              } catch {
                showToast(`Mã OTP: ${code}`, 'info');
              }
            });
          });
          document.querySelectorAll('.swal-toggle-html-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              const idx = btn.getAttribute('data-idx');
              const previewRow = document.getElementById(`swal-mail-preview-${idx}`);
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
        handleOpenInbox(row);
      }
    } catch (err) {
      showError('Không thể đọc hộp thư', extractErrorMessage(err));
    }
  };

  const handleRegisterPicsart = async (row) => {
    try {
      const pa = await picsartService.registerFromEmail(row.id);
      showToast(`Đã đăng ký Picsart: ${pa.picsart_username} (${pa.current_credits} credits)`);
      loadData();
    } catch (err) {
      showError('Đăng ký Picsart thất bại', extractErrorMessage(err));
    }
  };

  const handleView = (row) => {
    openDetailModal(`Chi tiết Email #${row.id}`, [
      ['Địa chỉ Email', row.email_address],
      ['Mật khẩu', row.password],
      ['Nhà cung cấp', row.provider],
      ['Trạng thái', row.status],
      ['Email khôi phục', row.recovery_email],
      ['Ghi chú', row.notes],
      ['Ngày tạo', new Date(row.created_at).toLocaleString('vi-VN')],
    ]);
  };

  const handleEdit = async (row) => {
    const values = await openFormModal({
      title: `Cập nhật Email #${row.id}`,
      confirmText: 'Cập nhật',
      fields: [
        { name: 'email_address', label: 'Địa chỉ Email', type: 'email', value: row.email_address, required: true },
        { name: 'password', label: 'Mật khẩu', value: row.password, required: true },
        { name: 'provider', label: 'Nhà cung cấp', value: row.provider, required: true },
        { name: 'status', label: 'Trạng thái', type: 'select', value: row.status, options: STATUS_OPTIONS },
        { name: 'recovery_email', label: 'Email khôi phục', type: 'email', value: row.recovery_email || '' },
        { name: 'notes', label: 'Ghi chú', type: 'textarea', value: row.notes || '' },
      ],
    });
    if (!values) return;
    try {
      await emailService.update(row.id, values);
      showToast('Đã cập nhật email!');
      loadData();
    } catch (err) {
      showError('Cập nhật thất bại', extractErrorMessage(err));
    }
  };

  const handleDelete = async (row) => {
    const ok = await confirmDelete(row.email_address);
    if (!ok) return;
    try {
      await emailService.remove(row.id);
      showToast('Đã xóa email!');
      loadData();
    } catch (err) {
      showError('Xóa thất bại', extractErrorMessage(err));
    }
  };

  const columns = [
    { key: 'id', label: 'ID', render: (r) => `#${r.id}` },
    { key: 'email_address', label: 'Địa chỉ Email', render: (r) => <span className="mono">{r.email_address}</span> },
    { key: 'password', label: 'Mật khẩu', render: (r) => <span className="mono">{r.password}</span> },
    { key: 'provider', label: 'Provider' },
    { key: 'status', label: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: 'created_at',
      label: 'Ngày tạo',
      render: (r) => new Date(r.created_at).toLocaleString('vi-VN'),
    },
  ];

  return (
    <DataTable
      columns={columns}
      items={data.items}
      loading={loading}
      page={data.page}
      totalPages={data.total_pages}
      total={data.total}
      search={search}
      onSearchChange={(val) => {
        setSearch(val);
        setPage(1);
      }}
      searchPlaceholder="Tìm theo email, provider, ghi chú..."
      onPageChange={setPage}
      onView={handleView}
      onEdit={handleEdit}
      onDelete={handleDelete}
      filterSlot={
        <select
          className="form-input"
          style={{ width: 180 }}
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      }
      toolbarActions={
        <>
          <button type="button" className="btn btn-success" onClick={handleGenerate}>
            <Wand2 size={15} />
            <span>Sinh Email tự động</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={handleCreate}>
            <Plus size={15} />
            <span>Thêm mới</span>
          </button>
        </>
      }
      extraRowActions={(row) => (
        <>
          {['cloudflare_imap', 'imap', 'custom', 'mail.tm', 'mail.gw'].includes(row.provider) && (
            <button
              type="button"
              className="btn btn-outline btn-icon"
              title="Đọc & render hộp thư HTML thật (OTP / xác thực)"
              onClick={() => handleOpenInbox(row)}
            >
              <Inbox size={14} color="#10b981" />
            </button>
          )}
          {row.status !== 'registered' && (
            <button
              type="button"
              className="btn btn-outline btn-icon"
              title="Mở Wizard tự bắt OTP & liên kết tài khoản Picsart"
              onClick={() => openOnboardingWizard(row)}
            >
              <Sparkles size={14} color="#4f46e5" />
            </button>
          )}
        </>
      )}
    />
  );
}
