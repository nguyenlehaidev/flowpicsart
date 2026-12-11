import Swal, { type SweetAlertIcon, type SweetAlertOptions, type SweetAlertResult } from 'sweetalert2';
import type { SelectOption } from '../types';

const PRIMARY_COLOR = '#4f46e5';
const SECONDARY_COLOR = '#64748b';
const DANGER_COLOR = '#ef4444';

export interface FormModalField {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'number' | 'password' | 'select' | 'textarea';
  value?: string | number | null;
  required?: boolean;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: SelectOption[];
}

export interface OpenFormModalOptions {
  title: string;
  confirmText?: string;
  fields: FormModalField[];
  width?: number;
}

export type FormModalValues = Record<string, string | number | null>;

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function extractErrorMessage(err: unknown): string {
  const axiosErr = err as {
    response?: { data?: { detail?: string | Array<{ msg?: string }> } };
    message?: string;
  };
  const detail = axiosErr?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((d) => d.msg || JSON.stringify(d)).join('; ');
  }
  return axiosErr?.message || 'Đã xảy ra lỗi không xác định';
}

export function openModal<T = unknown>(options: SweetAlertOptions = {}) {
  return Swal.fire<T>({
    confirmButtonColor: PRIMARY_COLOR,
    cancelButtonColor: SECONDARY_COLOR,
    ...options,
  });
}

export function showValidationError(message: string): void {
  Swal.showValidationMessage(message);
}

export function closeModal(): void {
  Swal.close();
}

export function showLoading(title = 'Đang xử lý...', text?: string): Promise<SweetAlertResult> {
  return Swal.fire({
    title,
    text,
    allowOutsideClick: false,
    didOpen: () => Swal.showLoading(),
  });
}

export function showToast(title: string, icon: SweetAlertIcon = 'success'): Promise<SweetAlertResult> {
  return Swal.fire({
    toast: true,
    position: 'top-end',
    icon,
    title,
    showConfirmButton: false,
    timer: 2600,
    timerProgressBar: true,
  });
}

export function showAlert({
  title,
  text,
  html,
  icon = 'info',
  width,
  confirmText = 'Đóng',
}: {
  title: string;
  text?: string;
  html?: string;
  icon?: SweetAlertIcon;
  width?: number;
  confirmText?: string;
}): Promise<SweetAlertResult> {
  return openModal({
    icon,
    title,
    text,
    html,
    width,
    confirmButtonText: confirmText,
  });
}

export function showError(title?: string, text?: string): Promise<SweetAlertResult> {
  return openModal({
    icon: 'error',
    title: title || 'Đã xảy ra lỗi',
    text: text || 'Vui lòng thử lại sau.',
  });
}

export function showJsonModal({
  title,
  data,
  icon = 'success',
  width = 680,
}: {
  title: string;
  data: unknown;
  icon?: SweetAlertIcon;
  width?: number;
}): Promise<SweetAlertResult> {
  const formatted = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  return openModal({
    icon,
    title,
    width,
    html: `<pre style="text-align:left;background:#f8fafc;border:1px solid #e2e8f0;padding:10px;border-radius:8px;font-size:12px;max-height:300px;overflow:auto;">${escapeHtml(
      formatted
    )}</pre>`,
    confirmButtonText: 'Đóng',
  });
}

export async function confirmAction({
  title,
  text,
  html,
  icon = 'question',
  confirmText = 'Xác nhận',
  cancelText = 'Hủy',
  confirmColor = PRIMARY_COLOR,
}: {
  title: string;
  text?: string;
  html?: string;
  icon?: SweetAlertIcon;
  confirmText?: string;
  cancelText?: string;
  confirmColor?: string;
}): Promise<boolean> {
  const result = await openModal({
    title,
    text,
    html,
    icon,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    confirmButtonColor: confirmColor,
  });
  return result.isConfirmed;
}

export function confirmDelete(itemLabel: string): Promise<boolean> {
  return confirmAction({
    title: 'Xác nhận xóa?',
    html: `Bạn có chắc chắn muốn xóa <strong>${escapeHtml(itemLabel)}</strong>? Thao tác này không thể hoàn tác.`,
    icon: 'warning',
    confirmText: 'Xóa ngay',
    cancelText: 'Hủy',
    confirmColor: DANGER_COLOR,
  });
}

export async function openFormModal({
  title,
  confirmText = 'Lưu',
  fields = [],
  width = 540,
}: OpenFormModalOptions): Promise<FormModalValues | null> {
  const html = `
    <div class="swal-form">
      ${fields
        .map((field) => {
          const id = `swal-field-${field.name}`;
          const val = field.value ?? '';
          if (field.type === 'select') {
            const opts = (field.options || [])
              .map(
                (opt) =>
                  `<option value="${escapeHtml(opt.value)}" ${
                    String(opt.value) === String(val) ? 'selected' : ''
                  }>${escapeHtml(opt.label)}</option>`
              )
              .join('');
            return `
              <div class="swal-field">
                <label for="${id}">${escapeHtml(field.label)}${field.required ? ' *' : ''}</label>
                <select id="${id}">${opts}</select>
              </div>
            `;
          }
          if (field.type === 'textarea') {
            return `
              <div class="swal-field">
                <label for="${id}">${escapeHtml(field.label)}${field.required ? ' *' : ''}</label>
                <textarea id="${id}" rows="3" placeholder="${escapeHtml(field.placeholder || '')}">${escapeHtml(val)}</textarea>
              </div>
            `;
          }
          return `
            <div class="swal-field">
              <label for="${id}">${escapeHtml(field.label)}${field.required ? ' *' : ''}</label>
              <input
                id="${id}"
                type="${field.type || 'text'}"
                value="${escapeHtml(val)}"
                placeholder="${escapeHtml(field.placeholder || '')}"
                ${field.min !== undefined ? `min="${field.min}"` : ''}
                ${field.max !== undefined ? `max="${field.max}"` : ''}
                ${field.step !== undefined ? `step="${field.step}"` : ''}
              />
            </div>
          `;
        })
        .join('')}
    </div>
  `;

  const result = await openModal<FormModalValues>({
    title,
    html,
    width,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: 'Hủy',
    focusConfirm: false,
    preConfirm: () => {
      const values: FormModalValues = {};
      for (const field of fields) {
        const el = document.getElementById(`swal-field-${field.name}`) as
          | HTMLInputElement
          | HTMLSelectElement
          | HTMLTextAreaElement
          | null;
        const raw = el ? el.value.trim() : '';
        if (field.required && raw === '') {
          showValidationError(`Vui lòng nhập "${field.label}"`);
          return false;
        }
        if (field.type === 'number') {
          if (raw === '') {
            values[field.name] = null;
          } else {
            const num = Number(raw);
            if (Number.isNaN(num)) {
              showValidationError(`"${field.label}" phải là số hợp lệ`);
              return false;
            }
            if (field.min !== undefined && num < field.min) {
              showValidationError(`"${field.label}" tối thiểu là ${field.min}`);
              return false;
            }
            if (field.max !== undefined && num > field.max) {
              showValidationError(`"${field.label}" tối đa là ${field.max}`);
              return false;
            }
            values[field.name] = num;
          }
        } else {
          values[field.name] = raw === '' ? null : raw;
        }
      }
      return values;
    },
  });

  return result.isConfirmed && result.value ? result.value : null;
}

export function openDetailModal(title: string, rows: Array<[string, unknown]>): Promise<SweetAlertResult> {
  const html = `
    <div class="swal-detail-grid">
      ${rows
        .map(
          ([key, val]) => `
            <div class="swal-detail-key">${escapeHtml(key)}</div>
            <div class="swal-detail-val">${escapeHtml(val ?? '—')}</div>
          `
        )
        .join('')}
    </div>
  `;
  return openModal({
    title,
    html,
    width: 580,
    confirmButtonText: 'Đóng',
  });
}
