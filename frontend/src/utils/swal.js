import Swal from 'sweetalert2';

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function showToast(title, icon = 'success') {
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

export function showError(title, text) {
  return Swal.fire({
    icon: 'error',
    title: title || 'Đã xảy ra lỗi',
    text: text || 'Vui lòng thử lại sau.',
    confirmButtonColor: '#4f46e5',
  });
}

export async function confirmDelete(itemLabel) {
  const result = await Swal.fire({
    title: 'Xác nhận xóa?',
    html: `Bạn có chắc chắn muốn xóa <strong>${escapeHtml(itemLabel)}</strong>? Thao tác này không thể hoàn tác.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#ef4444',
    cancelButtonColor: '#64748b',
    confirmButtonText: 'Xóa ngay',
    cancelButtonText: 'Hủy',
  });
  return result.isConfirmed;
}

/**
 * Reusable SweetAlert2 form modal generator.
 * fields: [{ name, label, type: 'text'|'email'|'number'|'select'|'textarea', value, required, placeholder, options: [{value, label}] }]
 */
export async function openFormModal({ title, confirmText = 'Lưu', fields = [] }) {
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
                ${field.step !== undefined ? `step="${field.step}"` : ''}
              />
            </div>
          `;
        })
        .join('')}
    </div>
  `;

  const result = await Swal.fire({
    title,
    html,
    width: 540,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: 'Hủy',
    confirmButtonColor: '#4f46e5',
    focusConfirm: false,
    preConfirm: () => {
      const values = {};
      for (const field of fields) {
        const el = document.getElementById(`swal-field-${field.name}`);
        const raw = el ? el.value.trim() : '';
        if (field.required && raw === '') {
          Swal.showValidationMessage(`Vui lòng nhập "${field.label}"`);
          return false;
        }
        if (field.type === 'number') {
          values[field.name] = raw === '' ? null : Number(raw);
        } else {
          values[field.name] = raw === '' ? null : raw;
        }
      }
      return values;
    },
  });

  return result.isConfirmed ? result.value : null;
}

export function openDetailModal(title, rows) {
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
  return Swal.fire({
    title,
    html,
    width: 580,
    confirmButtonText: 'Đóng',
    confirmButtonColor: '#4f46e5',
  });
}

export function extractErrorMessage(err) {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((d) => d.msg || JSON.stringify(d)).join('; ');
  }
  return err?.message || 'Đã xảy ra lỗi không xác định';
}
