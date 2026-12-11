import React from 'react';
import { KeyRound, Link2, Plus, RefreshCw, Wand2 } from 'lucide-react';
import DataTable, { type DataTableColumn } from '../components/Common/DataTable';
import StatusBadge from '../components/Common/StatusBadge';
import { useAppMetadata } from '../hooks/useAppMetadata';
import { usePaginatedList } from '../hooks/usePaginatedList';
import { openApiKeyBalanceModal, openCliRunModal } from '../modules/picsart';
import { emailService, picsartService } from '../services';
import type { PicsartAccount, SelectOption } from '../types';
import { formatDateTime } from '../utils/format';
import {
  confirmDelete,
  extractErrorMessage,
  openDetailModal,
  openFormModal,
  showError,
  showToast,
} from '../utils/swal';

const COLUMNS: DataTableColumn<PicsartAccount>[] = [
  { key: 'id', label: 'ID', render: (r) => `#${r.id}` },
  { key: 'picsart_username', label: 'Username', render: (r) => <span className="mono">{r.picsart_username}</span> },
  { key: 'email_address', label: 'Email liên kết', render: (r) => <span className="mono">{r.email_address || '—'}</span> },
  { key: 'current_credits', label: 'Credit còn lại', render: (r) => <strong>{r.current_credits}</strong> },
  { key: 'total_credits_used', label: 'Đã dùng' },
  { key: 'status', label: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
  { key: 'last_synced_at', label: 'Đồng bộ CLI', render: (r) => formatDateTime(r.last_synced_at, 'Chưa đồng bộ') },
];

async function fetchEmailOptions(): Promise<SelectOption[]> {
  try {
    const res = await emailService.list({ page: 1, page_size: 100 });
    return [
      { value: '', label: '-- Không liên kết --' },
      ...res.items.map((e) => ({ value: String(e.id), label: `${e.email_address} (${e.status})` })),
    ];
  } catch {
    return [{ value: '', label: '-- Không liên kết --' }];
  }
}

export default function PicsartAccountsPage() {
  const { metadata } = useAppMetadata();
  const statusOptions = metadata.picsart.statuses;
  const cliActions = metadata.picsart.cli_actions;

  const { data, loading, search, setSearch, setPage, filters, setFilter, loadData } =
    usePaginatedList<PicsartAccount>(picsartService.list, {
      errorTitle: 'Không thể tải tài khoản Picsart',
      initialFilters: { status: '' },
    });

  const handleCreate = async () => {
    const emailOptions = await fetchEmailOptions();
    const values = await openFormModal({
      title: 'Thêm tài khoản Picsart',
      confirmText: 'Tạo mới',
      fields: [
        { name: 'picsart_username', label: 'Picsart Username', required: true, placeholder: 'pa_user_001' },
        { name: 'email_account_id', label: 'Email liên kết', type: 'select', value: '', options: emailOptions },
        { name: 'cli_profile', label: 'CLI Profile', placeholder: 'profile-pa_user_001' },
        { name: 'current_credits', label: 'Credit hiện có', type: 'number', value: 100, min: 0 },
        { name: 'total_credits_used', label: 'Credit đã dùng', type: 'number', value: 0, min: 0 },
        { name: 'status', label: 'Trạng thái', type: 'select', value: 'active', options: statusOptions },
        { name: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    });
    if (!values) return;
    try {
      await picsartService.create({
        ...values,
        email_account_id: values.email_account_id ? Number(values.email_account_id) : null,
        current_credits: values.current_credits ?? 0,
        total_credits_used: values.total_credits_used ?? 0,
      });
      void showToast('Đã tạo tài khoản Picsart!');
      void loadData();
    } catch (err) {
      void showError('Tạo tài khoản thất bại', extractErrorMessage(err));
    }
  };

  const handleEdit = async (row: PicsartAccount) => {
    const emailOptions = await fetchEmailOptions();
    const values = await openFormModal({
      title: `Chỉnh sửa tài khoản #${row.id}`,
      confirmText: 'Cập nhật',
      fields: [
        { name: 'picsart_username', label: 'Picsart Username', value: row.picsart_username, required: true },
        {
          name: 'email_account_id',
          label: 'Email liên kết',
          type: 'select',
          value: row.email_account_id ? String(row.email_account_id) : '',
          options: emailOptions,
        },
        { name: 'cli_profile', label: 'CLI Profile', value: row.cli_profile || '' },
        { name: 'current_credits', label: 'Credit hiện có', type: 'number', value: row.current_credits, min: 0 },
        { name: 'total_credits_used', label: 'Credit đã dùng', type: 'number', value: row.total_credits_used, min: 0 },
        { name: 'status', label: 'Trạng thái', type: 'select', value: row.status, options: statusOptions },
        { name: 'notes', label: 'Ghi chú', type: 'textarea', value: row.notes || '' },
      ],
    });
    if (!values) return;
    try {
      await picsartService.update(row.id, {
        ...values,
        email_account_id: values.email_account_id ? Number(values.email_account_id) : null,
      });
      void showToast('Đã cập nhật tài khoản Picsart!');
      void loadData();
    } catch (err) {
      void showError('Cập nhật thất bại', extractErrorMessage(err));
    }
  };

  const handleView = (row: PicsartAccount) => {
    void openDetailModal(`Chi tiết Picsart #${row.id}`, [
      ['Picsart Username', row.picsart_username],
      ['Email liên kết', row.email_address || '—'],
      ['CLI Profile', row.cli_profile || '—'],
      ['Credit hiện có', row.current_credits],
      ['Credit đã dùng', row.total_credits_used],
      ['Trạng thái', row.status],
      ['Đồng bộ gần nhất', formatDateTime(row.last_synced_at)],
      ['Ghi chú', row.notes],
    ]);
  };

  const handleSyncCredits = async (row: PicsartAccount) => {
    try {
      const updated = await picsartService.syncCredits(row.id);
      void showToast(`Đã đồng bộ credit (${updated.picsart_username}): ${updated.current_credits}`);
      void loadData();
    } catch (err) {
      void showError('Đồng bộ credit thất bại', extractErrorMessage(err));
    }
  };

  const handleLinkCliSession = async () => {
    try {
      const linked = await picsartService.linkCliSession();
      void showToast(`Đã đồng bộ phiên CLI thật: ${linked.picsart_username} (${linked.current_credits} credits)`);
      void loadData();
    } catch (err) {
      void showError('Chưa kết nối được phiên Picsart CLI', extractErrorMessage(err));
    }
  };

  const handleDelete = async (row: PicsartAccount) => {
    if (!(await confirmDelete(row.picsart_username))) return;
    try {
      await picsartService.remove(row.id);
      void showToast('Đã xóa tài khoản Picsart!');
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
      searchPlaceholder="Tìm username, email, CLI profile..."
      onPageChange={setPage}
      onView={handleView}
      onEdit={(r) => void handleEdit(r)}
      onDelete={(r) => void handleDelete(r)}
      filterSlot={
        <select
          className="form-input"
          style={{ width: 190 }}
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
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => void openApiKeyBalanceModal(data.items, () => void loadData())}
          >
            <KeyRound size={15} />
            <span>Kiểm tra Credit (API Key)</span>
          </button>
          <button type="button" className="btn btn-success" onClick={() => void handleLinkCliSession()}>
            <Link2 size={15} />
            <span>Đồng bộ phiên gen-ai CLI</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void handleCreate()}>
            <Plus size={15} />
            <span>Thêm tài khoản</span>
          </button>
        </>
      }
      extraRowActions={(row) => (
        <>
          <button
            type="button"
            className="btn btn-outline btn-icon"
            title="Chạy AI dùng Credit qua Picsart CLI (image / remove-bg / upscale)"
            onClick={() => void openCliRunModal(row, cliActions, () => void loadData())}
          >
            <Wand2 size={14} color="#8b5cf6" />
          </button>
          <button
            type="button"
            className="btn btn-outline btn-icon"
            title="Đồng bộ credit từ Picsart gen-ai CLI"
            onClick={() => void handleSyncCredits(row)}
          >
            <RefreshCw size={14} color="#0ea5e9" />
          </button>
        </>
      )}
    />
  );
}
