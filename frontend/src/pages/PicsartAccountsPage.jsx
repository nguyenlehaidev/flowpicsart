import React, { useCallback, useEffect, useState } from 'react';
import { Link2, Plus, RefreshCw } from 'lucide-react';
import DataTable from '../components/Common/DataTable';
import StatusBadge from '../components/Common/StatusBadge';
import { emailService, picsartService } from '../services';
import {
  confirmDelete,
  extractErrorMessage,
  openDetailModal,
  openFormModal,
  showError,
  showToast,
} from '../utils/swal';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'active', label: 'Active (Sẵn sàng)' },
  { value: 'assigned', label: 'Assigned (Đã cấp khách)' },
  { value: 'exhausted', label: 'Exhausted (Hết credit)' },
  { value: 'suspended', label: 'Suspended (Khóa)' },
];

export default function PicsartAccountsPage() {
  const [data, setData] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await picsartService.list({
        page,
        page_size: 10,
        search: search || undefined,
        status: statusFilter || undefined,
      });
      setData(res);
    } catch (err) {
      showError('Không thể tải tài khoản Picsart', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const fetchEmailOptions = async () => {
    try {
      const res = await emailService.list({ page: 1, page_size: 100 });
      return [
        { value: '', label: '-- Không liên kết --' },
        ...res.items.map((e) => ({ value: String(e.id), label: `${e.email_address} (${e.status})` })),
      ];
    } catch {
      return [{ value: '', label: '-- Không liên kết --' }];
    }
  };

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
        { name: 'status', label: 'Trạng thái', type: 'select', value: 'active', options: STATUS_OPTIONS },
        { name: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    });
    if (!values) return;
    const payload = {
      ...values,
      email_account_id: values.email_account_id ? Number(values.email_account_id) : null,
      current_credits: values.current_credits ?? 0,
      total_credits_used: values.total_credits_used ?? 0,
    };
    try {
      await picsartService.create(payload);
      showToast('Đã tạo tài khoản Picsart!');
      loadData();
    } catch (err) {
      showError('Tạo tài khoản thất bại', extractErrorMessage(err));
    }
  };

  const handleEdit = async (row) => {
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
        { name: 'status', label: 'Trạng thái', type: 'select', value: row.status, options: STATUS_OPTIONS },
        { name: 'notes', label: 'Ghi chú', type: 'textarea', value: row.notes || '' },
      ],
    });
    if (!values) return;
    const payload = {
      ...values,
      email_account_id: values.email_account_id ? Number(values.email_account_id) : null,
    };
    try {
      await picsartService.update(row.id, payload);
      showToast('Đã cập nhật tài khoản Picsart!');
      loadData();
    } catch (err) {
      showError('Cập nhật thất bại', extractErrorMessage(err));
    }
  };

  const handleView = (row) => {
    openDetailModal(`Chi tiết Picsart #${row.id}`, [
      ['Picsart Username', row.picsart_username],
      ['Email liên kết', row.email_address || '—'],
      ['CLI Profile', row.cli_profile || '—'],
      ['Credit hiện có', row.current_credits],
      ['Credit đã dùng', row.total_credits_used],
      ['Trạng thái', row.status],
      ['Đồng bộ gần nhất', row.last_synced_at ? new Date(row.last_synced_at).toLocaleString('vi-VN') : '—'],
      ['Ghi chú', row.notes],
    ]);
  };

  const handleSyncCredits = async (row) => {
    try {
      const updated = await picsartService.syncCredits(row.id);
      showToast(`Đã đồng bộ credit (${updated.picsart_username}): ${updated.current_credits}`);
      loadData();
    } catch (err) {
      showError('Đồng bộ credit thất bại', extractErrorMessage(err));
    }
  };

  const handleLinkCliSession = async () => {
    try {
      const linked = await picsartService.linkCliSession();
      showToast(`Đã đồng bộ phiên CLI thật: ${linked.picsart_username} (${linked.current_credits} credits)`);
      loadData();
    } catch (err) {
      showError('Chưa kết nối được phiên Picsart CLI', extractErrorMessage(err));
    }
  };

  const handleDelete = async (row) => {
    const ok = await confirmDelete(row.picsart_username);
    if (!ok) return;
    try {
      await picsartService.remove(row.id);
      showToast('Đã xóa tài khoản Picsart!');
      loadData();
    } catch (err) {
      showError('Xóa thất bại', extractErrorMessage(err));
    }
  };

  const columns = [
    { key: 'id', label: 'ID', render: (r) => `#${r.id}` },
    { key: 'picsart_username', label: 'Username', render: (r) => <span className="mono">{r.picsart_username}</span> },
    { key: 'email_address', label: 'Email liên kết', render: (r) => <span className="mono">{r.email_address || '—'}</span> },
    { key: 'current_credits', label: 'Credit còn lại', render: (r) => <strong>{r.current_credits}</strong> },
    { key: 'total_credits_used', label: 'Đã dùng' },
    { key: 'status', label: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: 'last_synced_at',
      label: 'Đồng bộ CLI',
      render: (r) => (r.last_synced_at ? new Date(r.last_synced_at).toLocaleString('vi-VN') : 'Chưa đồng bộ'),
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
      searchPlaceholder="Tìm username, email, CLI profile..."
      onPageChange={setPage}
      onView={handleView}
      onEdit={handleEdit}
      onDelete={handleDelete}
      filterSlot={
        <select
          className="form-input"
          style={{ width: 190 }}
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
          <button type="button" className="btn btn-success" onClick={handleLinkCliSession}>
            <Link2 size={15} />
            <span>Đồng bộ phiên gen-ai CLI</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={handleCreate}>
            <Plus size={15} />
            <span>Thêm tài khoản</span>
          </button>
        </>
      }
      extraRowActions={(row) => (
        <button
          type="button"
          className="btn btn-outline btn-icon"
          title="Đồng bộ credit từ Picsart gen-ai CLI"
          onClick={() => handleSyncCredits(row)}
        >
          <RefreshCw size={14} color="#0ea5e9" />
        </button>
      )}
    />
  );
}
