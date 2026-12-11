import { picsartService } from '../../../services';
import type { PicsartAccount } from '../../../types';
import {
  extractErrorMessage,
  openFormModal,
  showError,
  showJsonModal,
  showLoading,
} from '../../../utils/swal';

export async function openApiKeyBalanceModal(accounts: PicsartAccount[], onSynced?: () => void): Promise<void> {
  const accountOptions = [
    { value: '', label: '-- Chỉ kiểm tra (không lưu vào tài khoản nào) --' },
    ...accounts.map((a) => ({
      value: String(a.id),
      label: `#${a.id} ${a.picsart_username} (${a.current_credits} credits)`,
    })),
  ];

  const values = await openFormModal({
    title: 'Kiểm tra & Đồng bộ Credit qua Picsart API Key',
    confirmText: 'Kiểm tra ngay',
    fields: [
      {
        name: 'api_key',
        label: 'Picsart API Key (X-Picsart-API-Key)',
        required: true,
        placeholder: 'Dán X-Picsart-API-Key từ console.picsart.io...',
      },
      {
        name: 'account_id',
        label: 'Đồng bộ số dư vào tài khoản (tùy chọn)',
        type: 'select',
        value: '',
        options: accountOptions,
      },
    ],
  });
  if (!values) return;

  void showLoading('Đang gọi Picsart REST API...');

  try {
    const res = await picsartService.checkApiKeyBalance({
      api_key: String(values.api_key || '').trim(),
      account_id: values.account_id ? Number(values.account_id) : null,
    });
    await showJsonModal({
      title: `Số dư Credit: ${res.credits ?? '—'}`,
      data: res.raw || res,
    });
    if (res.synced_account && onSynced) {
      onSynced();
    }
  } catch (err) {
    await showError('Kiểm tra API Key thất bại', extractErrorMessage(err));
  }
}
