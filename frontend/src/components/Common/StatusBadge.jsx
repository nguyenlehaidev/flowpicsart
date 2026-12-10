import React from 'react';

const STATUS_MAP = {
  new: 'badge-info',
  registered: 'badge-success',
  active: 'badge-success',
  assigned: 'badge-info',
  completed: 'badge-neutral',
  success: 'badge-success',
  pending: 'badge-warning',
  running: 'badge-info',
  exhausted: 'badge-warning',
  failed: 'badge-danger',
  disabled: 'badge-neutral',
  suspended: 'badge-danger',
  revoked: 'badge-danger',
};

export default function StatusBadge({ value }) {
  const cls = STATUS_MAP[value] || 'badge-neutral';
  return <span className={`badge ${cls}`}>{value || 'unknown'}</span>;
}
