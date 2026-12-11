import React, { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Mail, Save, Server, Terminal } from 'lucide-react';
import { metadataService } from '../services/metadataService';
import { settingsService } from '../services/settingsService';
import type { SystemSettings } from '../types';
import { extractErrorMessage, showAlert, showError, showToast } from '../utils/swal';

interface SettingsFormState extends SystemSettings {
  imap_password: string;
}

export default function SettingsPage() {
  const [form, setForm] = useState<SettingsFormState>({
    database_type: 'sqlite',
    picsart_cli_mode: 'cli',
    picsart_cli_binary: 'gen-ai',
    picsart_default_email_domain: '',
    imap_host: 'imap.gmail.com',
    imap_port: 993,
    imap_username: '',
    imap_password: '',
    has_imap_password: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const data = await settingsService.get();
      setForm((prev) => ({
        ...prev,
        ...data,
        imap_password: '',
      }));
    } catch (err) {
      void showError('Không thể tải cấu hình hệ thống', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        picsart_cli_mode: form.picsart_cli_mode,
        picsart_default_email_domain: form.picsart_default_email_domain,
        imap_host: form.imap_host,
        imap_port: Number(form.imap_port) || 993,
        imap_username: form.imap_username,
      };
      if (form.imap_password.trim()) {
        payload.imap_password = form.imap_password.trim();
      }
      const updated = await settingsService.update(payload);
      metadataService.invalidate();
      setForm((prev) => ({ ...prev, ...updated, imap_password: '' }));
      void showToast('Đã lưu cấu hình hệ thống vào backend/.env!');
    } catch (err) {
      void showError('Lưu cấu hình thất bại', extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleTestImap = async () => {
    try {
      const res = await settingsService.testImap();
      void showAlert({
        icon: res.success ? 'success' : 'warning',
        title: res.success ? 'IMAP hoạt động tốt!' : 'Chưa kết nối được IMAP',
        text: res.message,
      });
    } catch (err) {
      void showError('Lỗi kiểm tra IMAP', extractErrorMessage(err));
    }
  };

  const handleTestCli = async () => {
    try {
      const res = await settingsService.testCli();
      const d = (res.details || {}) as Record<string, unknown>;
      void showAlert({
        icon: res.success ? 'success' : 'info',
        title: res.success ? 'Picsart CLI đã kết nối!' : 'Trạng thái Picsart CLI',
        html: `
          <div style="text-align:left;font-size:13.5px;line-height:1.6;">
            <div><strong>Mode:</strong> ${String(d.mode || '—')}</div>
            <div><strong>Version:</strong> ${String(d.version || '—')}</div>
            <div><strong>Authenticated:</strong> ${d.authenticated ? `Có (${String(d.authenticated_user)})` : 'Chưa đăng nhập'}</div>
            <div><strong>Live Credits:</strong> ${String(d.live_credits ?? '—')}</div>
            <div style="margin-top:8px;color:#475569;">${res.message}</div>
          </div>
        `,
      });
    } catch (err) {
      void showError('Lỗi kiểm tra Picsart CLI', extractErrorMessage(err));
    }
  };

  if (loading) {
    return <div className="card">Đang tải cấu hình hệ thống...</div>;
  }

  return (
    <div style={{ display: 'grid', gap: 20, maxWidth: 880 }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Server size={20} color="#4f46e5" />
          <div>
            <div style={{ fontWeight: 700 }}>Trạng thái hạ tầng</div>
            <div style={{ fontSize: 13, color: '#64748b' }}>
              Database: <strong>{form.database_type.toUpperCase()}</strong> • CLI Binary: <code>{form.picsart_cli_binary}</code> • Domain:{' '}
              <strong>{form.picsart_default_email_domain}</strong>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-outline" onClick={() => void handleTestCli()}>
            <Terminal size={14} />
            <span>Kiểm tra Picsart CLI</span>
          </button>
          <button type="button" className="btn btn-outline" onClick={() => void handleTestImap()}>
            <Mail size={14} />
            <span>Kiểm tra IMAP</span>
          </button>
        </div>
      </div>

      <form className="card" onSubmit={handleSave}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16 }}>
          Cấu hình Domain Email, Cloudflare IMAP & Picsart CLI
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div className="form-group">
            <label>Chế độ Picsart CLI</label>
            <select
              className="form-input"
              value={form.picsart_cli_mode}
              onChange={(e) => setForm({ ...form, picsart_cli_mode: e.target.value })}
            >
              <option value="cli">cli — Chạy Picsart gen-ai CLI thật</option>
              <option value="mock">mock — Chế độ giả lập test nhanh</option>
            </select>
          </div>

          <div className="form-group">
            <label>Domain sinh Email mặc định</label>
            <input
              className="form-input"
              value={form.picsart_default_email_domain}
              onChange={(e) => setForm({ ...form, picsart_default_email_domain: e.target.value })}
              placeholder="domain-cua-ban.com"
              required
            />
          </div>

          <div className="form-group">
            <label>IMAP Host (nhận thư Catch-all Cloudflare)</label>
            <input
              className="form-input"
              value={form.imap_host}
              onChange={(e) => setForm({ ...form, imap_host: e.target.value })}
              placeholder="imap.gmail.com"
            />
          </div>

          <div className="form-group">
            <label>IMAP Port (SSL)</label>
            <input
              type="number"
              className="form-input"
              value={form.imap_port}
              onChange={(e) => setForm({ ...form, imap_port: Number(e.target.value) || 993 })}
            />
          </div>

          <div className="form-group">
            <label>IMAP Username (Gmail nhận catch-all)</label>
            <input
              className="form-input"
              value={form.imap_username}
              onChange={(e) => setForm({ ...form, imap_username: e.target.value })}
              placeholder="your_gmail@gmail.com"
            />
          </div>

          <div className="form-group">
            <label>
              IMAP App Password{' '}
              {form.has_imap_password && (
                <span style={{ color: '#10b981', fontWeight: 500 }}>
                  <CheckCircle2 size={12} style={{ verticalAlign: 'middle' }} /> Đã lưu
                </span>
              )}
            </label>
            <input
              type="password"
              className="form-input"
              value={form.imap_password}
              onChange={(e) => setForm({ ...form, imap_password: e.target.value })}
              placeholder={form.has_imap_password ? 'Để trống nếu giữ nguyên mật khẩu cũ' : 'Nhập App Password 16 ký tự'}
            />
          </div>
        </div>

        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Save size={15} />
            <span>{saving ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
