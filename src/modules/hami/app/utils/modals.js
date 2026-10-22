/**
 * Helper برای Mantine modals – تأیید و نمایش پیام
 */
import { modals } from "@mantine/modals";
import "./betaComposer"; // ظاهر طرح تازه از همان اول (صفحه‌ی ورود هم)
import { showErrorToast } from "./notifications";

export { modals };

export function openConfirmModal(options) {
  return modals.openConfirmModal({
    centered: true,
    dir: "rtl",
    labels: { confirm: "تأیید", cancel: "انصراف" },
    ...options,
    // طرح تازه: دکمه‌ی کارِ خطرناک (حذف، بستن) قرمزِ متنی است، نه جعبه‌ی قرمز.
    ...(options?.confirmProps?.color === "red"
      ? { confirmProps: { ...options.confirmProps, "data-tg-danger": true } }
      : {}),
  });
}

/** جایگزین alert – modal ساده با دکمه بستن */
export function showAlert({ title = "توجه", message }) {
  // طرح تازه: خطا مثل تلگرام یک نوار کوتاه پایین صفحه است، نه پنجره.
  if (title === "خطا" && typeof message === "string") {
    return showErrorToast(message);
  }
  return modals.open({
    title,
    dir: "rtl",
    centered: true,
    children: message,
    withCloseButton: true,
  });
}
