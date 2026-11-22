import { ShieldCheck } from 'lucide-react';

/**
 * Plain-text «تأییدشده» chip that sits on the same row as the council number. It takes the row's free space only:
 * the code line keeps its place and the chip is no taller than the code's own line, so its appearing after idle moves nothing.
 * No link (nothing for a crawler to follow); not part of the editable biography.
 */
export const CredentialBadge = () => (
  <span
    data-testid="credential-badge"
    title="مدرک با ثبت نظام تطبیق داده شده است"
    className="inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap text-xs font-medium leading-none text-primary"
  >
    <ShieldCheck size={16} strokeWidth={1.5} aria-hidden />
    تأییدشده
  </span>
);

export default CredentialBadge;
