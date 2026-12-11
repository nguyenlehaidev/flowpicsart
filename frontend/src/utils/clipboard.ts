import { showToast } from './swal';

export interface CopyFeedbackOptions {
  copiedLabel?: string;
  resetMs?: number;
  fallbackPrefix?: string;
}

export async function copyWithFeedback(
  btn: HTMLElement | null,
  text: string,
  { copiedLabel = 'Đã copy ✓', resetMs = 1500, fallbackPrefix = '' }: CopyFeedbackOptions = {}
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    if (btn) {
      const prevLabel = btn.textContent;
      const prevBg = btn.style.background;
      btn.textContent = copiedLabel;
      btn.style.background = '#10b981';
      if (resetMs > 0) {
        setTimeout(() => {
          btn.textContent = prevLabel;
          btn.style.background = prevBg || '#4f46e5';
        }, resetMs);
      }
    }
    return true;
  } catch {
    showToast(fallbackPrefix ? `${fallbackPrefix}${text}` : text, 'info');
    return false;
  }
}

export function bindCopyButtonById(
  elementId: string,
  text: string,
  options: CopyFeedbackOptions = {}
): void {
  const btn = document.getElementById(elementId);
  if (!btn) return;
  btn.addEventListener('click', () => {
    void copyWithFeedback(btn, text, options);
  });
}
