import { samanClient } from '@/common/apis/client';

interface Params {
  book_id: string;
  center_id: string;
  pincode?: string;
}

/**
 * ساخت لینک کوتاهِ رسید فقط با درخواستِ کاربر (کلیکِ اشتراک‌گذاری) —
 * POST {SAMAN_BASE_URL}/v1/appointments/{book_id}/receipt-share-link → { share_url }
 * مستقیم به saman (نه از مسیر apigw).
 */
export const getReceiptShareUrl = ({ book_id, center_id, pincode }: Params) =>
  samanClient.post<{ share_url?: string; data?: { share_url?: string } }>(
    `/v1/appointments/${encodeURIComponent(book_id)}/receipt-share-link`,
    {
      center_id,
      ...(pincode ? { pincode } : {}),
    },
  );
