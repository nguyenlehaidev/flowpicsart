import React, { useEffect, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Eye, Pencil, Search, Trash2 } from 'lucide-react';

export interface DataTableColumn<T> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
}

export interface DataTableProps<T extends { id: number | string }> {
  columns: DataTableColumn<T>[];
  items: T[];
  loading: boolean;
  page: number;
  totalPages: number;
  total: number;
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  filterSlot?: ReactNode;
  toolbarActions?: ReactNode;
  onPageChange: (page: number) => void;
  onView?: (row: T) => void;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  extraRowActions?: (row: T) => ReactNode;
}

export default function DataTable<T extends { id: number | string }>({
  columns,
  items,
  loading,
  page,
  totalPages,
  total,
  search,
  onSearchChange,
  searchPlaceholder = 'Tìm kiếm...',
  filterSlot,
  toolbarActions,
  onPageChange,
  onView,
  onEdit,
  onDelete,
  extraRowActions,
}: DataTableProps<T>) {
  const [localSearch, setLocalSearch] = useState(search ?? '');

  useEffect(() => {
    setLocalSearch(search ?? '');
  }, [search]);

  useEffect(() => {
    if (localSearch === (search ?? '')) return;
    const timer = setTimeout(() => {
      onSearchChange(localSearch);
    }, 300);
    return () => clearTimeout(timer);
  }, [localSearch, search, onSearchChange]);

  return (
    <div>
      <div className="table-toolbar">
        <div className="table-filters">
          <div style={{ position: 'relative' }}>
            <Search
              size={15}
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
            />
            <input
              className="form-input"
              style={{ paddingLeft: 34, width: 260 }}
              placeholder={searchPlaceholder}
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
            />
          </div>
          {filterSlot}
        </div>
        <div className="table-actions">{toolbarActions}</div>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key}>{col.label}</th>
              ))}
              <th style={{ width: 170 }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columns.length + 1} style={{ textAlign: 'center', padding: 32, color: '#64748b' }}>
                  Đang tải dữ liệu...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 1} style={{ textAlign: 'center', padding: 36, color: '#94a3b8' }}>
                  Chưa có dữ liệu phù hợp.
                </td>
              </tr>
            ) : (
              items.map((row) => (
                <tr key={row.id}>
                  {columns.map((col) => (
                    <td key={col.key}>
                      {col.render
                        ? col.render(row)
                        : ((row as Record<string, unknown>)[col.key] as ReactNode) ?? '—'}
                    </td>
                  ))}
                  <td>
                    <div className="action-group">
                      {extraRowActions && extraRowActions(row)}
                      {onView && (
                        <button
                          type="button"
                          className="btn btn-outline btn-icon"
                          title="Xem chi tiết"
                          onClick={() => onView(row)}
                        >
                          <Eye size={14} />
                        </button>
                      )}
                      {onEdit && (
                        <button
                          type="button"
                          className="btn btn-outline btn-icon"
                          title="Chỉnh sửa"
                          onClick={() => onEdit(row)}
                        >
                          <Pencil size={14} />
                        </button>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-icon"
                          title="Xóa"
                          onClick={() => onDelete(row)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="pagination-bar">
          <div>
            Tổng cộng: <strong>{total}</strong> bản ghi • Trang <strong>{page}</strong> / {totalPages}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-outline btn-icon"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              className="btn btn-outline btn-icon"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
