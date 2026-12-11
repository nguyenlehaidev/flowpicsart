import React, { useCallback, useEffect, useState } from 'react';
import { Play, RefreshCw, Terminal } from 'lucide-react';
import { dashboardService, jobLogService } from '../services';
import StatusBadge from '../components/Common/StatusBadge';
import { useAppMetadata } from '../hooks/useAppMetadata';
import type { DashboardSummary } from '../types';
import { extractErrorMessage, openFormModal, showError, showToast } from '../utils/swal';

export default function DashboardPage() {
  const { metadata } = useAppMetadata();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const data = await dashboardService.getSummary();
      setSummary(data);
    } catch (err) {
      void showError('Không thể tải tổng quan', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleRunPipeline = async () => {
    const values = await openFormModal({
      title: 'Chạy quy trình tự động (Full Pipeline)',
      confirmText: 'Chạy ngay',
      fields: [
        { name: 'email_prefix', label: 'Tiền tố Email', value: 'picsart', required: true },
        {
          name: 'email_provider',
          label: 'Loại Email',
          type: 'select',
          value: metadata.emails.providers[0]?.value || 'cloudflare_imap',
          options: metadata.emails.providers,
        },
        {
          name: 'email_domain',
          label: 'Domain hoặc Gmail gốc (để trống tự lấy mặc định)',
          placeholder: metadata.default_email_domain || '',
        },
        { name: 'customer_name', label: 'Tên khách hàng (tùy chọn để cấp ngay)', placeholder: 'Nguyễn Văn A' },
        { name: 'customer_contact', label: 'Liên hệ khách hàng (SĐT / Email)', placeholder: '0909123456' },
        { name: 'package_name', label: 'Gói Credit', value: 'Starter 100' },
        { name: 'credits_to_grant', label: 'Số Credit cấp', type: 'number', value: 100, min: 0 },
        { name: 'amount_paid', label: 'Số tiền thanh toán (VNĐ)', type: 'number', value: 0, min: 0 },
      ],
    });
    if (!values) return;

    try {
      const res = await jobLogService.runPipeline(values);
      void showToast(res.message || 'Chạy pipeline thành công!', res.status === 'success' ? 'success' : 'warning');
      void loadSummary();
    } catch (err) {
      void showError('Lỗi chạy pipeline', extractErrorMessage(err));
    }
  };

  if (loading && !summary) {
    return <div className="card">Đang tải dữ liệu tổng quan...</div>;
  }

  const m = summary?.metrics;
  const cli = summary?.cli_status;
  const recentJobs = summary?.recent_jobs || [];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className={`badge ${cli?.installed && cli?.authenticated ? 'badge-success' : 'badge-warning'}`}>
            <Terminal size={12} style={{ marginRight: 6 }} />
            Picsart CLI: {cli?.mode?.toUpperCase()} •{' '}
            {cli?.authenticated ? `Đã đăng nhập (${cli.authenticated_user})` : 'Chưa đăng nhập'}
          </span>
          <span style={{ fontSize: 12.5, color: '#64748b' }}>{cli?.message}</span>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-outline" onClick={() => void loadSummary()}>
            <RefreshCw size={14} />
            <span>Làm mới</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void handleRunPipeline()}>
            <Play size={14} />
            <span>Chạy Automation Pipeline</span>
          </button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="card">
          <div className="kpi-label">Tổng số Email</div>
          <div className="kpi-value">{m?.total_emails ?? 0}</div>
          <div className="kpi-sub">Đã đăng ký Picsart: {m?.registered_emails ?? 0}</div>
        </div>
        <div className="card">
          <div className="kpi-label">Tài khoản Picsart</div>
          <div className="kpi-value">{m?.total_picsart_accounts ?? 0}</div>
          <div className="kpi-sub">Credit khả dụng: {m?.available_credits ?? 0}</div>
        </div>
        <div className="card">
          <div className="kpi-label">Lượt cấp Credit khách</div>
          <div className="kpi-value">{m?.total_customer_grants ?? 0}</div>
          <div className="kpi-sub">Tổng Credit đã cấp: {m?.total_credits_granted ?? 0}</div>
        </div>
        <div className="card">
          <div className="kpi-label">Lịch sử Job</div>
          <div className="kpi-value">{m?.total_jobs ?? 0}</div>
          <div className="kpi-sub">Thất bại: {m?.failed_jobs ?? 0}</div>
        </div>
      </div>

      <div className="card">
        <div style={{ fontWeight: 700, marginBottom: 14 }}>Lịch sử thực thi gần đây</div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Loại Job</th>
                <th>Đối tượng</th>
                <th>Trạng thái</th>
                <th>Thông điệp</th>
                <th>Người chạy</th>
              </tr>
            </thead>
            <tbody>
              {recentJobs.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#94a3b8' }}>
                    Chưa có job nào được chạy. Hãy nhấn "Chạy Automation Pipeline" để bắt đầu!
                  </td>
                </tr>
              ) : (
                recentJobs.map((job) => (
                  <tr key={job.id}>
                    <td>#{job.id}</td>
                    <td className="mono">{job.job_type}</td>
                    <td className="mono">{job.target_ref || '—'}</td>
                    <td>
                      <StatusBadge value={job.status} />
                    </td>
                    <td>{job.message}</td>
                    <td>{job.triggered_by}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
