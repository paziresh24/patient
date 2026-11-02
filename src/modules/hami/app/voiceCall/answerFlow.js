/**
 * ترتیب پاسخ به تماسی که از اعلان باز شده:
 * اول قبول تماس به سرور می‌رود، بعد اجازه‌ی میکروفون گرفته می‌شود.
 * پرسش اجازه‌ی مرورگر ممکن است ثانیه‌ها منتظر کاربر بماند؛ اگر قبول تماس پشت آن بماند،
 * زنگ ۴۵ ثانیه‌ای تمام می‌شود و کاربر صفحه‌ی چت را می‌بیند.
 *
 * @returns {Promise<{ok: true, accepted: any} | {ok: false, micError: any}>}
 */
export async function answerAutoCall({ accept, preflight, connect }) {
  const accepted = await accept();
  try {
    await preflight();
  } catch (micError) {
    return { ok: false, micError };
  }
  await connect(accepted);
  return { ok: true, accepted };
}
