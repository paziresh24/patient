import axios from 'axios';
import { notificationsApiBase, sessionRequest } from './inbox';

/**
 * چیزی که ویجت صفحهٔ اصلی گوشی نشان می‌دهد عوض شد (مثلاً کلید ویزیت آنلاین): سرویس اعلان‌ها همین حالا
 * به گوشی‌های این کاربر که ویجت دارند می‌گوید دوباره بخوانند — نه در تازه‌سازی ۱۵ دقیقه‌ای بعدی.
 * بی‌صدا: شکستش هیچ اثری روی خود کار ندارد.
 */
export function refreshMyWidgets(): void {
  if (typeof window === 'undefined') return;
  axios.post(`${notificationsApiBase()}/me/widget/refresh`, undefined, sessionRequest()).catch(() => undefined);
}
