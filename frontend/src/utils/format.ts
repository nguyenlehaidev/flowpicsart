export function formatDateTime(value?: string | Date | null, fallback = '—'): string {
  if (!value) return fallback;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('vi-VN');
}

export function formatCurrencyVnd(value?: number | string | null): string {
  return `${Number(value || 0).toLocaleString('vi-VN')} đ`;
}
