import React from 'react';
import { Play, Plus } from 'lucide-react';
import DataTable, { type DataTableColumn } from '../components/Common/DataTable';
import StatusBadge from '../components/Common/StatusBadge';
import { useAppMetadata } from '../hooks/useAppMetadata';
import { usePaginatedList } from '../hooks/usePaginatedList';
import { jobLogService } from '../services';
import type { JobLog } from '../types';
import { formatDateTime } from '../utils/format';
import {
  confirmDelete,
  extractErrorMessage,
  openDetailModal,
  openFormModal,
  showError,
  showToast,
} from '../utils/swal';

const COLUMNS: DataTableColumn<JobLog>[] = [
  { key: 'id', label: 'ID', render: (r) => `#${r.id}` },
  { key: 'job_type', label: 'Loại Job', render: (r) => <span className="mono">{r.job_type}</span> },
  { key: 'target_ref', label: 'Đối tượng', render: (r) => <span className="mono">{r.target_ref || '—'}</span> },
  { key: 'status', label: 'Trạng thái', render: (r) => <StatusBadge value={r.status} /> },
  { key: 'message', label: 'Thông điệp' },
  { key: 'triggered_by', label: 'Người chạy' },
  { key: 'started_at', label: 'Thời gian', render: (r) => formatDateTime(r.started_at) },
];

export default function JobLogsPage() {
  const { metadata } = useAppMetadata();
  const jobTypeOptions = metadata.job_logs.job_types;
  const statusOptions = metadata.job_logs.statuses;

  const { data, loading, search, setSearch, setPage, filters, setFilter, loadData } = usePaginatedList<JobLog>(
    jobLogService.list,
    { errorTitle: 'Không thể tải lịch sử chạy', initialFilters: { status: '', job_type: '' } }
  );

  const handleRunPipeline = async () => {
    const values = await openFormModal({
      title: 'Chạy Automation Pipeline',
      confirmText: 'Thực thi',
      fields: [
        { name: 'email_prefix', label: 'Tiền tố Email', value: 'picsart', required: true },
        { name: 'email_domain', label: 'Domain Email (tùy chọn)', placeholder: metadata.default_email_domain || '' },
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
      void showToast(res.message, res.status === 'success' ? 'success' : 'warning');
      void loadData();
    } catch (err) {
      void showError('Chạy pipeline thất bại', extractErrorMessage(err));
    }
  };

  const handleCreate = async () => {
    const values = await openFormModal({
      title: 'Thêm bản ghi Job Log thủ công',
      confirmText: 'Tạo mới',
      fields: [
        { name: 'job_type', label: 'Loại Job', type: 'select', value: 'full_pipeline', options: jobTypeOptions },
        { name: 'status', label: 'Trạng thái', type: 'select', value: 'success', options: statusOptions },
        { name: 'target_ref', label: 'Đối tượng (Email / Username)', placeholder: 'pa_user_01' },
        { name: 'message', label: 'Thông điệp', type: 'textarea', required: true },
        { name: 'detail_json', label: 'Chi tiết JSON (tùy chọn)', type: 'textarea', placeholder: '{"note": "..."}' },
      ],
    });
    if (!values) return;
    try {
      await jobLogService.create(values);
      void showToast('Đã thêm log mới!');
      void loadData();
    } catch (err) {
      void showError('Thêm log thất bại', extractErrorMessage(err));
    }
  };

  const handleEdit = async (row: JobLog) => {
    const values = await openFormModal({
      title: `Cập nhật Job Log #${row.id}`,
      confirmText: 'Cập nhật',
      fields: [
        { name: 'job_type', label: 'Loại Job', type: 'select', value: row.job_type, options: jobTypeOptions },
        { name: 'status', label: 'Trạng thái', type: 'select', value: row.status, options: statusOptions },
        { name: 'target_ref', label: 'Đối tượng', value: row.target_ref || '' },
        { name: 'message', label: 'Thông điệp', type: 'textarea', value: row.message, required: true },
        { name: 'detail_json', label: 'Chi tiết JSON', type: 'textarea', value: row.detail_json || '' },
      ],
    });
    if (!values) return;
    try {
      await jobLogService.update(row.id, values);
      void showToast('Đã cập nhật log!');
      void loadData();
    } catch (err) {
      void showError('Cập nhật thất bại', extractErrorMessage(err));
    }
  };

  const handleView = (row: JobLog) => {
    void openDetailModal(`Chi tiết Job Log #${row.id}`, [
      ['Loại Job', row.job_type],
      ['Trạng thái', row.status],
      ['Đối tượng', row.target_ref || '—'],
      ['Người kích hoạt', row.triggered_by],
      ['Thông điệp', row.message],
      ['Chi tiết JSON', row.detail_json || '—'],
      ['Bắt đầu', formatDateTime(row.started_at)],
      ['Kết thúc', formatDateTime(row.finished_at)],
    ]);
  };

  const handleDelete = async (row: JobLog) => {
    if (!(await confirmDelete(`Job Log #${row.id} (${row.job_type})`))) return;
    try {
      await jobLogService.remove(row.id);
      void showToast('Đã xóa job log!');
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
      searchPlaceholder="Tìm theo đối tượng, thông điệp, người chạy..."
      onPageChange={setPage}
      onView={handleView}
      onEdit={(r) => void handleEdit(r)}
      onDelete={(r) => void handleDelete(r)}
      filterSlot={
        <>
          <select
            className="form-input"
            style={{ width: 170 }}
            value={filters.job_type || ''}
            onChange={(e) => setFilter('job_type', e.target.value)}
          >
            <option value="">Tất cả loại Job</option>
            {jobTypeOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <select
            className="form-input"
            style={{ width: 150 }}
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
        </>
      }
      toolbarActions={
        <>
          <button type="button" className="btn btn-success" onClick={() => void handleRunPipeline()}>
            <Play size={15} />
            <span>Chạy Pipeline</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void handleCreate()}>
            <Plus size={15} />
            <span>Thêm Log</span>
          </button>
        </>
      }
    />
  );
}
