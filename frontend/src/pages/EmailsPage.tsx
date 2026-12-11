import React from 'react';
import { Inbox, Layers, Plus, Sparkles, Wand2 } from 'lucide-react';
import DataTable, { type DataTableColumn } from '../components/Common/DataTable';
import StatusBadge from '../components/Common/StatusBadge';
import { useAppMetadata } from '../hooks/useAppMetadata';
import { usePaginatedList } from '../hooks/usePaginatedList';
import {
  openBulkGenerateResultModal,
  openEmailInboxModal,
  openOnboardingWizardModal,
} from '../modules/emails';
import { emailService } from '../services';
import type { EmailAccount } from '../types';
import { formatDateTime } from '../utils/format';
import {
  confirmDelete,
  extractErrorMessage,
  openDetailModal,
  openFormModal,
  showError,
  showLoading,
  showToast,
} from '../utils/swal';

const COLUMNS: DataTableColumn<EmailAccount>[] = [
  { key: 'id', label: 'ID', render: (r) => `#${r.id}` },
  { key: 'email_address', label: 'Địa chỉ Email', render: (r) => <span className="mono">{r.email_address}</span> },
  { key: 'password', label: 'Mật khẩu', render: (r) => <span className="mono">{r.password}</span> },
  { key: 'provider', label: 'Provider' },
  { key: 'status', label: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
  { key: 'created_at', label: 'Ngày tạo', render: (r) => formatDateTime(r.created_at) },
];

export default function EmailsPage() {
  const { metadata } = useAppMetadata();
  const statusOptions = metadata.emails.statuses;
  const providerOptions = metadata.emails.providers;
  const inboxProviders = new Set(metadata.emails.inbox_supported_providers);
  const domainPlaceholder = metadata.default_email_domain
    ? `${metadata.default_email_domain}${metadata.imap_username ? ` hoặc ${metadata.imap_username}` : ''}`
    : 'Domain hoặc Gmail gốc';

  const { data, loading, search, setSearch, setPage, filters, setFilter, loadData } = usePaginatedList<EmailAccount>(
    emailService.list,
    { errorTitle: 'Không thể tải danh sách email', initialFilters: { status: '' } }
  );

  const handleCreate = async () => {
    const values = await openFormModal({
      title: 'Thêm mới Email thủ công',
      confirmText: 'Tạo mới',
      fields: [
        { name: 'email_address', label: 'Địa chỉ Email', type: 'email', required: true, placeholder: 'user@domain.com' },
        { name: 'password', label: 'Mật khẩu', required: true, placeholder: 'Mật khẩu >= 4 ký tự' },
        { name: 'provider', label: 'Nhà cung cấp', value: 'custom', required: true },
        { name: 'status', label: 'Trạng thái', type: 'select', value: statusOptions[0]?.value || 'new', options: statusOptions },
        { name: 'recovery_email', label: 'Email khôi phục', type: 'email' },
        { name: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    });
    if (!values) return;
    try {
      await emailService.create(values);
      void showToast('Đã tạo email mới!');
      void loadData();
    } catch (err) {
      void showError('Tạo email thất bại', extractErrorMessage(err));
    }
  };

  const handleGenerate = async () => {
    const values = await openFormModal({
      title: 'Sinh Email Tự Động',
      confirmText: 'Sinh Email & Mở Wizard',
      fields: [
        { name: 'prefix', label: 'Tiền tố Email', value: 'picsart', required: true },
        { name: 'provider', label: 'Loại hộp thư', type: 'select', value: providerOptions[0]?.value || 'cloudflare_imap', options: providerOptions },
        { name: 'domain', label: 'Domain hoặc Gmail gốc (để trống dùng mặc định)', placeholder: domainPlaceholder },
        { name: 'recovery_email', label: 'Email khôi phục (tùy chọn)', type: 'email' },
        { name: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    });
    if (!values) return;
    try {
      const created = await emailService.generate(values);
      void showToast(`Đã tạo email: ${created.email_address}`);
      await loadData();
      void openOnboardingWizardModal(created, () => void loadData());
    } catch (err) {
      void showError('Sinh email thất bại', extractErrorMessage(err));
    }
  };

  const handleBulkGenerate = async () => {
    const values = await openFormModal({
      title: 'Sinh Email Hàng Loạt (Random)',
      confirmText: 'Sinh hàng loạt',
      fields: [
        { name: 'count', label: 'Số lượng Email cần sinh (1 - 50)', type: 'number', value: 10, min: 1, max: 50, required: true },
        { name: 'provider', label: 'Loại hộp thư', type: 'select', value: providerOptions[0]?.value || 'cloudflare_imap', options: providerOptions },
        { name: 'prefix', label: 'Tiền tố Email (để trống để random tên tự nhiên)', value: '', placeholder: 'Để trống = random (vd: alex, mia, lucas...)' },
        { name: 'domain', label: 'Domain hoặc Gmail gốc (để trống dùng mặc định)', placeholder: domainPlaceholder },
        { name: 'notes', label: 'Ghi chú chung (tùy chọn)', type: 'textarea' },
      ],
    });
    if (!values) return;

    void showLoading(`Đang sinh ${values.count} email...`);
    try {
      const res = await emailService.generateBulk({
        ...values,
        count: Number(values.count) || 5,
        prefix: values.prefix ? String(values.prefix).trim() : null,
        domain: values.domain ? String(values.domain).trim() : null,
      });
      await loadData();
      await openBulkGenerateResultModal(res);
    } catch (err) {
      void showError('Sinh email hàng loạt thất bại', extractErrorMessage(err));
    }
  };

  const handleView = (row: EmailAccount) => {
    void openDetailModal(`Chi tiết Email #${row.id}`, [
      ['Địa chỉ Email', row.email_address],
      ['Mật khẩu', row.password],
      ['Nhà cung cấp', row.provider],
      ['Trạng thái', row.status],
      ['Email khôi phục', row.recovery_email],
      ['Ghi chú', row.notes],
      ['Ngày tạo', formatDateTime(row.created_at)],
    ]);
  };

  const handleEdit = async (row: EmailAccount) => {
    const values = await openFormModal({
      title: `Cập nhật Email #${row.id}`,
      confirmText: 'Cập nhật',
      fields: [
        { name: 'email_address', label: 'Địa chỉ Email', type: 'email', value: row.email_address, required: true },
        { name: 'password', label: 'Mật khẩu', value: row.password, required: true },
        { name: 'provider', label: 'Nhà cung cấp', value: row.provider, required: true },
        { name: 'status', label: 'Trạng thái', type: 'select', value: row.status, options: statusOptions },
        { name: 'recovery_email', label: 'Email khôi phục', type: 'email', value: row.recovery_email || '' },
        { name: 'notes', label: 'Ghi chú', type: 'textarea', value: row.notes || '' },
      ],
    });
    if (!values) return;
    try {
      await emailService.update(row.id, values);
      void showToast('Đã cập nhật email!');
      void loadData();
    } catch (err) {
      void showError('Cập nhật thất bại', extractErrorMessage(err));
    }
  };

  const handleDelete = async (row: EmailAccount) => {
    if (!(await confirmDelete(row.email_address))) return;
    try {
      await emailService.remove(row.id);
      void showToast('Đã xóa email!');
      void loadData();
    } catch (err) {
      void showError('Xóa thất bại', extractErrorMessage(err));
    }
  };

  return (
    <DataTable
      columns={COLUMNS}
      items={data.items}
      loading={loading}
      page={data.page}
      totalPages={data.total_pages}
      total={data.total}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder="Tìm theo email, provider, ghi chú..."
      onPageChange={setPage}
      onView={handleView}
      onEdit={(r) => void handleEdit(r)}
      onDelete={(r) => void handleDelete(r)}
      filterSlot={
        <select
          className="form-input"
          style={{ width: 180 }}
          value={filters.status || ''}
          onChange={(e) => setFilter('status', e.target.value)}
        >
          <option value="">Tất cả trạng thái</option>
          {statusOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      }
      toolbarActions={
        <>
          <button type="button" className="btn btn-success" onClick={() => void handleGenerate()}>
            <Wand2 size={15} />
            <span>Sinh Email tự động</span>
          </button>
          <button type="button" className="btn btn-outline" onClick={() => void handleBulkGenerate()}>
            <Layers size={15} />
            <span>Sinh hàng loạt</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void handleCreate()}>
            <Plus size={15} />
            <span>Thêm mới</span>
          </button>
        </>
      }
      extraRowActions={(row) => (
        <>
          {inboxProviders.has(row.provider) && (
            <button
              type="button"
              className="btn btn-outline btn-icon"
              title="Đọc & render hộp thư HTML thật (OTP / xác thực)"
              onClick={() => void openEmailInboxModal(row)}
            >
              <Inbox size={14} color="#10b981" />
            </button>
          )}
          {row.status !== 'registered' && (
            <button
              type="button"
              className="btn btn-outline btn-icon"
              title="Mở Wizard tự bắt OTP & liên kết tài khoản Picsart"
              onClick={() => void openOnboardingWizardModal(row, () => void loadData())}
            >
              <Sparkles size={14} color="#4f46e5" />
            </button>
          )}
        </>
      )}
    />
  );
}
