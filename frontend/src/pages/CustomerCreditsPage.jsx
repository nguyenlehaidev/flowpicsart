import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import DataTable from '../components/Common/DataTable';
import StatusBadge from '../components/Common/StatusBadge';
import { customerCreditService, picsartService } from '../services';
import {
  confirmDelete,
  extractErrorMessage,
  openDetailModal,
  openFormModal,
  showError,
  showToast,
} from '../utils/swal';

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active (Đang hoạt động)' },
  { value: 'completed', label: 'Completed (Hoàn tất)' },
  { value: 'revoked', label: 'Revoked (Thu hồi)' },
];

export default function CustomerCreditsPage() {
  const [data, setData] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await customerCreditService.list({
        page,
        page_size: 10,
        search: search || undefined,
        status: statusFilter || undefined,
      });
      setData(res);
    } catch (err) {
      showError('Không thể tải danh sách cấp credit', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const fetchPicsartOptions = async () => {
    try {
      const res = await picsartService.list({ page: 1, page_size: 100 });
      return [
        { value: '', label: '-- Chưa gán tài khoản --' },
        ...res.items.map((a) => ({
          value: String(a.id),
          label: `${a.picsart_username} (${a.current_credits} credits • ${a.status})`,
        })),
      ];
    } catch {
      return [{ value: '', label: '-- Chưa gán tài khoản --' }];
    }
  };

  const handleCreate = async () => {
    const accountOptions = await fetchPicsartOptions();
    const values = await openFormModal({
      title: 'Cấp Credit cho khách hàng',
      confirmText: 'Xác nhận cấp',
      fields: [
        { name: 'customer_name', label: 'Tên khách hàng', required: true, placeholder: 'Nguyễn Văn A' },
        { name: 'customer_contact', label: 'Liên hệ (SĐT / Email / Zalo)', required: true, placeholder: '0909123456' },
        { name: 'package_name', label: 'Tên gói', value: 'Pro 100 Credits', required: true },
        { name: 'picsart_account_id', label: 'Tài khoản Picsart cấp kèm', type: 'select', value: '', options: accountOptions },
        { name: 'credits_granted', label: 'Số Credit cấp', type: 'number', value: 100, min: 0, required: true },
        { name: 'amount_paid', label: 'Số tiền thanh toán (VNĐ)', type: 'number', value: 200000, min: 0 },
        { name: 'status', label: 'Trạng thái', type: 'select', value: 'active', options: STATUS_OPTIONS },
        { name: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    });
    if (!values) return;
    const payload = {
      ...values,
      picsart_account_id: values.picsart_account_id ? Number(values.picsart_account_id) : null,
      credits_granted: values.credits_granted ?? 0,
      amount_paid: values.amount_paid ?? 0,
    };
    try {
      await customerCreditService.create(payload);
      showToast('Đã cấp credit cho khách hàng!');
      loadData();
    } catch (err) {
      showError('Cấp credit thất bại', extractErrorMessage(err));
    }
  };

  const handleEdit = async (row) => {
    const accountOptions = await fetchPicsartOptions();
    const values = await openFormModal({
      title: `Chỉnh sửa cấp Credit #${row.id}`,
      confirmText: 'Cập nhật',
      fields: [
        { name: 'customer_name', label: 'Tên khách hàng', value: row.customer_name, required: true },
        { name: 'customer_contact', label: 'Liên hệ', value: row.customer_contact, required: true },
        { name: 'package_name', label: 'Tên gói', value: row.package_name, required: true },
        {
          name: 'picsart_account_id',
          label: 'Tài khoản Picsart',
          type: 'select',
          value: row.picsart_account_id ? String(row.picsart_account_id) : '',
          options: accountOptions,
        },
        { name: 'credits_granted', label: 'Số Credit cấp', type: 'number', value: row.credits_granted, min: 0 },
        { name: 'amount_paid', label: 'Số tiền thanh toán (VNĐ)', type: 'number', value: row.amount_paid, min: 0 },
        { name: 'status', label: 'Trạng thái', type: 'select', value: row.status, options: STATUS_OPTIONS },
        { name: 'notes', label: 'Ghi chú', type: 'textarea', value: row.notes || '' },
      ],
    });
    if (!values) return;
    const payload = {
      ...values,
      picsart_account_id: values.picsart_account_id ? Number(values.picsart_account_id) : null,
    };
    try {
      await customerCreditService.update(row.id, payload);
      showToast('Đã cập nhật thông tin cấp credit!');
      loadData();
    } catch (err) {
      showError('Cập nhật thất bại', extractErrorMessage(err));
    }
  };

  const handleView = (row) => {
    openDetailModal(`Chi tiết cấp Credit #${row.id}`, [
      ['Khách hàng', row.customer_name],
      ['Liên hệ', row.customer_contact],
      ['Gói', row.package_name],
      ['Tài khoản Picsart', row.picsart_username || '—'],
      ['Số Credit cấp', row.credits_granted],
      ['Thanh toán', `${Number(row.amount_paid || 0).toLocaleString('vi-VN')} VNĐ`],
      ['Trạng thái', row.status],
      ['Thời gian cấp', new Date(row.granted_at).toLocaleString('vi-VN')],
      ['Ghi chú', row.notes],
    ]);
  };

  const handleDelete = async (row) => {
    const ok = await confirmDelete(`${row.customer_name} (${row.package_name})`);
    if (!ok) return;
    try {
      await customerCreditService.remove(row.id);
      showToast('Đã xóa bản ghi cấp credit!');
      loadData();
    } catch (err) {
      showError('Xóa thất bại', extractErrorMessage(err));
    }
  };

  const columns = [
    { key: 'id', label: 'ID', render: (r) => `#${r.id}` },
    { key: 'customer_name', label: 'Khách hàng', render: (r) => <strong>{r.customer_name}</strong> },
    { key: 'customer_contact', label: 'Liên hệ' },
    { key: 'package_name', label: 'Gói' },
    { key: 'picsart_username', label: 'TK Picsart', render: (r) => <span className="mono">{r.picsart_username || '—'}</span> },
    { key: 'credits_granted', label: 'Credit cấp', render: (r) => <strong>{r.credits_granted}</strong> },
    {
      key: 'amount_paid',
      label: 'Thanh toán',
      render: (r) => `${Number(r.amount_paid || 0).toLocaleString('vi-VN')} đ`,
    },
    { key: 'status', label: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: 'granted_at',
      label: 'Thời gian cấp',
      render: (r) => new Date(r.granted_at).toLocaleString('vi-VN'),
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
      searchPlaceholder="Tìm khách hàng, SĐT, gói, tài khoản..."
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
        <button type="button" className="btn btn-primary" onClick={handleCreate}>
          <Plus size={15} />
          <span>Cấp Credit mới</span>
        </button>
      }
    />
  );
}
