import { picsartService } from '../../../services';
import type { PicsartAccount, SelectOption } from '../../../types';
import {
  extractErrorMessage,
  openFormModal,
  showError,
  showJsonModal,
  showLoading,
} from '../../../utils/swal';

export async function openCliRunModal(
  row: PicsartAccount,
  cliActions: SelectOption[] = [],
  onFinished?: () => void
): Promise<void> {
  const defaultAction = cliActions[0]?.value || 'image';
  const values = await openFormModal({
    title: `Chạy AI bằng Credit của ${row.picsart_username}`,
    confirmText: 'Chạy ngay',
    fields: [
      {
        name: 'action',
        label: 'Lệnh Picsart gen-ai CLI',
        type: 'select',
        value: defaultAction,
        options: cliActions,
      },
      {
        name: 'prompt',
        label: 'Prompt (dùng cho lệnh image)',
        type: 'textarea',
        placeholder: 'a minimalist cloud logo, clean vector style',
      },
      {
        name: 'image_input',
        label: 'Đường dẫn file ảnh hoặc URL (dùng cho remove-bg / upscale)',
        placeholder: 'https://... hoặc D:\\images\\photo.jpg',
      },
      {
        name: 'model',
        label: 'Model (tùy chọn — để trống dùng mặc định)',
        placeholder: 'vd: flux-2-pro',
      },
      {
        name: 'max_cost',
        label: 'Giới hạn Credit tối đa (tùy chọn)',
        type: 'number',
        min: 0,
      },
    ],
  });
  if (!values) return;

  void showLoading(`Đang chạy gen-ai ${String(values.action)}...`, `Profile: ${row.cli_profile || 'default'}`);

  try {
    const payload = {
      action: values.action,
      prompt: values.prompt ? String(values.prompt).trim() : null,
      image_input: values.image_input ? String(values.image_input).trim() : null,
      model: values.model ? String(values.model).trim() : null,
      max_cost: values.max_cost !== '' && values.max_cost != null ? Number(values.max_cost) : null,
    };
    const res = await picsartService.runCliAction(row.id, payload);
    await showJsonModal({
      title: `Chạy ${res.action} thành công! (Còn ${res.current_credits} credits)`,
      data: res.result,
      width: 720,
    });
    if (onFinished) onFinished();
  } catch (err) {
    await showError('Chạy lệnh Picsart CLI thất bại', extractErrorMessage(err));
  }
}
