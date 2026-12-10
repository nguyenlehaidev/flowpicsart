import React, { useCallback, useEffect, useState } from 'react';
import { Play, Plus } from 'lucide-react';
import DataTable from '../components/Common/DataTable';
import StatusBadge from '../components/Common/StatusBadge';
import { jobLogService } from '../services';
import {
  confirmDelete,
  extractErrorMessage,
  openDetailModal,
  openFormModal,
  showError,
  showToast,
} from '../utils/swal';

const JOB_TYPE_OPTIONS = [
  { value: 'generate_email', label: 'generate_email' },
  { value: 'register_picsart', label: 'register_picsart' },
  { value: 'sync_credits', label: 'sync_credits' },
  { value: 'grant_credit', label: 'grant_credit' },
  { value: 'full_pipeline', label: 'full_pipeline' },
];

const STATUS_OPTIONS = [
  { value: 'pending', label: 'pending' },
  { value: 'running', label: 'running' },
  { value: 'success', label: 'success' },
  { value: 'failed', label: 'failed' },
];

export default function JobLogsPage() {
  const [data, setData] = useState({ items: [], total: 0, page: 1, total_pages: 1 });
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await jobLogService.list({
        page,
        page_size: 10,
        search: search || undefined,
        status: statusFilter || undefined,
        job_type: typeFilter || undefined,
      });
      setData(res);
    } catch (err) {
      showError('Không thể tải lịch sử chạy', extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, typeFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRunPipeline = async () => {
    const values = await openFormModal({
      title: 'Chạy Automation Pipeline',
      confirmText: 'Thực thi',
      fields: [
        { name: 'email_prefix', label: 'Tiền tố Email', value: 'picsart', required: true },
        { name: 'email_domain', label: 'Domain Email (tùy chọn)', placeholder: 'flowmail.picsart.local' },
        { name: 'customer_name', label: 'Tên khách hàng (tùy chọn)', placeholder: 'Trần Thị B' },
        { name: 'customer_contact', label: 'Liên hệ khách hàng', placeholder: '0988112233' },
        { name: 'package_name', label: 'Gói Credit', value: 'Starter Pack' },
        { name: 'credits_to_grant', label: 'Credit cấp', type: 'number', value: 100, min: 0 },
        { name: 'amount_paid', label: 'Thanh toán (VNĐ)', type: 'number', value: 0, min: 0 },
      ],
    });
    if (!values) return;
    try {
      const res = await jobLogService.runPipeline(values);
      showToast(res.message, res.status === 'success' ? 'success' : 'warning');
      loadData();
    } catch (err) {
      showError('Chạy pipeline thất bại', extractErrorMessage(err));
    }
  };

  const handleCreate = async () => {
    const values = await openFormModal({
      title: 'Thêm bản ghi Job Log thủ công',
      confirmText: 'Tạo mới',
      fields: [
        { name: 'job_type', label: 'Loại Job', type: 'select', value: 'full_pipeline', options: JOB_TYPE_OPTIONS },
        { name: 'status', label: 'Trạng thái', type: 'select', value: 'success', options: STATUS_OPTIONS },
        { name: 'target_ref', label: 'Đối tượng (Email / Username)', placeholder: 'pa_user_01' },
        { name: 'message', label: 'Thông điệp', type: 'textarea', required: true },
        { name: 'detail_json', label: 'Chi tiết JSON (tùy chọn)', type: 'textarea', placeholder: '{"note": "..."}' },
      ],
    });
    if (!values) return;
    try {
      await jobLogService.create(values);
      showToast('Đã thêm log mới!');
      loadData();
    } catch (err) {
      showError('Thêm log thất bại', extractErrorMessage(err));
    }
  };

  const handleEdit = async (row) => {
    const values = await openFormModal({
      title: `Cập nhật Job Log #${row.id}`,
      confirmText: 'Cập nhật',
      fields: [
        { name: 'job_type', label: 'Loại Job', type: 'select', value: row.job_type, options: JOB_TYPE_OPTIONS },
        { name: 'status', label: 'Trạng thái', type: 'select', value: row.status, options: STATUS_OPTIONS },
        { name: 'target_ref', label: 'Đối tượng', value: row.target_ref || '' },
        { name: 'message', label: 'Thông điệp', type: 'textarea', value: row.message, required: true },
        { name: 'detail_json', label: 'Chi tiết JSON', type: 'textarea', value: row.detail_json || '' },
      ],
    });
    if (!values) return;
    try {
      await jobLogService.update(row.id, values);
      showToast('Đã cập nhật log!');
      loadData();
    } catch (err) {
      showError('Cập nhật thất bại', extractErrorMessage(err));
    }
  };

  const handleView = (row) => {
    openDetailModal(`Chi tiết Job Log #${row.id}`, [
      ['Loại Job', row.job_type],
      ['Trạng thái', row.status],
      ['Đối tượng', row.target_ref || '—'],
      ['Người kích hoạt', row.triggered_by],
      ['Thông điệp', row.message],
      ['Chi tiết JSON', row.detail_json || '—'],
      ['Bắt đầu', new Date(row.started_at).toLocaleString('vi-VN')],
      ['Kết thúc', row.finished_at ? new Date(row.finished_at).toLocaleString('vi-VN') : '—'],
    ]);
  };

  const handleDelete = async (row) => {
    const ok = await confirmDelete(`Job Log #${row.id} (${row.job_type})`);
    if (!ok) return;
    try {
      await jobLogService.remove(row.id);
      showToast('Đã xóa job log!');
      loadData();
    } catch (err) {
      showError('Xóa thất bại', extractErrorMessage(err));
    }
  };

  const columns = [
    { key: 'id', label: 'ID', render: (r) => `#${r.id}` },
    { key: 'job_type', label: 'Loại Job', render: (r) => <span className="mono">{r.job_type}</span> },
    { key: 'target_ref', label: 'Đối tượng', render: (r) => <span className="mono">{r.target_ref || '—'}</span> },
    { key: 'status', label: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
    { key: 'message', label: 'Thông điệp' },
    { key: 'triggered_by', label: 'Người chạy' },
    {
      key: 'started_at',
      label: 'Thời gian',
      render: (r) => new Date(r.started_at).toLocaleString('vi-VN'),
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
      searchPlaceholder="Tìm theo đối tượng, thông điệp, người chạy..."
      onPageChange={setPage}
      onView={handleView}
      onEdit={handleEdit}
      onDelete={handleDelete}
      filterSlot={
        <>
          <select
            className="form-input"
            style={{ width: 170 }}
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả loại Job</option>
            {JOB_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <select
            className="form-input"
            style={{ width: 150 }}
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
        </>
      }
      toolbarActions={
        <>
          <button type="button" className="btn btn-success" onClick={handleRunPipeline}>
            <Play size={15} />
            <span>Chạy Pipeline</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={handleCreate}>
            <Plus size={15} />
            <span>Thêm Log</span>
          </button>
        </>
      }
    />
  );
}
