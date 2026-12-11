import React from 'react';
import { Plus } from 'lucide-react';
import DataTable, { type DataTableColumn } from '../components/Common/DataTable';
import StatusBadge from '../components/Common/StatusBadge';
import { useAppMetadata } from '../hooks/useAppMetadata';
import { usePaginatedList } from '../hooks/usePaginatedList';
import { customerCreditService, picsartService } from '../services';
import type { CustomerCredit, SelectOption } from '../types';
import { formatCurrencyVnd, formatDateTime } from '../utils/format';
import {
  confirmDelete,
  extractErrorMessage,
  openDetailModal,
  openFormModal,
  showError,
  showToast,
} from '../utils/swal';

const COLUMNS: DataTableColumn<CustomerCredit>[] = [
  { key: 'id', label: 'ID', render: (r) => `#${r.id}` },
  { key: 'customer_name', label: 'Khách hàng', render: (r) => <strong>{r.customer_name}</strong> },
  { key: 'customer_contact', label: 'Liên hệ' },
  { key: 'package_name', label: 'Gói' },
  { key: 'picsart_username', label: 'TK Picsart', render: (r) => <span className="mono">{r.picsart_username || '—'}</span> },
  { key: 'credits_granted', label: 'Credit cấp', render: (r) => <strong>{r.credits_granted}</strong> },
  { key: 'amount_paid', label: 'Thanh toán', render: (r) => formatCurrencyVnd(r.amount_paid) },
  { key: 'status', label: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
  { key: 'granted_at', label: 'Thời gian cấp', render: (r) => formatDateTime(r.granted_at) },
];

async function fetchPicsartOptions(): Promise<SelectOption[]> {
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
}

export default function CustomerCreditsPage() {
  const { metadata } = useAppMetadata();
  const statusOptions = metadata.customer_credits.statuses;

  const { data, loading, search, setSearch, setPage, filters, setFilter, loadData } =
    usePaginatedList<CustomerCredit>(customerCreditService.list, {
      errorTitle: 'Không thể tải danh sách cấp credit',
      initialFilters: { status: '' },
    });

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
        { name: 'status', label: 'Trạng thái', type: 'select', value: 'active', options: statusOptions },
        { name: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    });
    if (!values) return;
    try {
      await customerCreditService.create({
        ...values,
        picsart_account_id: values.picsart_account_id ? Number(values.picsart_account_id) : null,
        credits_granted: values.credits_granted ?? 0,
        amount_paid: values.amount_paid ?? 0,
      });
      void showToast('Đã cấp credit cho khách hàng!');
      void loadData();
    } catch (err) {
      void showError('Cấp credit thất bại', extractErrorMessage(err));
    }
  };

  const handleEdit = async (row: CustomerCredit) => {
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
        { name: 'status', label: 'Trạng thái', type: 'select', value: row.status, options: statusOptions },
        { name: 'notes', label: 'Ghi chú', type: 'textarea', value: row.notes || '' },
      ],
    });
    if (!values) return;
    try {
      await customerCreditService.update(row.id, {
        ...values,
        picsart_account_id: values.picsart_account_id ? Number(values.picsart_account_id) : null,
      });
      void showToast('Đã cập nhật thông tin cấp credit!');
      void loadData();
    } catch (err) {
      void showError('Cập nhật thất bại', extractErrorMessage(err));
    }
  };

  const handleView = (row: CustomerCredit) => {
    void openDetailModal(`Chi tiết cấp Credit #${row.id}`, [
      ['Khách hàng', row.customer_name],
      ['Liên hệ', row.customer_contact],
      ['Gói', row.package_name],
      ['Tài khoản Picsart', row.picsart_username || '—'],
      ['Số Credit cấp', row.credits_granted],
      ['Thanh toán', formatCurrencyVnd(row.amount_paid)],
      ['Trạng thái', row.status],
      ['Thời gian cấp', formatDateTime(row.granted_at)],
      ['Ghi chú', row.notes],
    ]);
  };

  const handleDelete = async (row: CustomerCredit) => {
    if (!(await confirmDelete(`${row.customer_name} (${row.package_name})`))) return;
    try {
      await customerCreditService.remove(row.id);
      void showToast('Đã xóa bản ghi cấp credit!');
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
      searchPlaceholder="Tìm khách hàng, SĐT, gói, tài khoản..."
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
        <button type="button" className="btn btn-primary" onClick={() => void handleCreate()}>
          <Plus size={15} />
          <span>Cấp Credit mới</span>
        </button>
      }
    />
  );
}
