/**
 * پیش‌نمایش لینک‌های خود پذیرش۲۴ — بدون باز کردن هیچ صفحه‌ای.
 * همه‌چیز از خود آدرس درمی‌آید، پس نه حریم خصوصی کسی به خطر می‌افتد و نه سرور به اینترنت می‌رود.
 */

const LINK_RE = /https?:\/\/(?:[a-z0-9-]+\.)*paziresh24\.com\/[^\s<>"')]*/i;

// ابزارک‌هایی که لینک «/_/<نام>/launcher» دارند
const LAUNCHERS = {
  nskhh_yar: "نسخه‌یار",
  khedmat: "خدمت",
  pasokhyar: "پاسخ‌یار",
  vitatalk: "ویتاتاک",
};

function decodeSafe(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** نام پزشک از روی آدرس صفحه‌اش: «دکتر-مینا-نوری-2» ← «دکتر مینا نوری» */
function nameFromDoctorSlug(slug) {
  return decodeSafe(slug)
    .replace(/-\d+$/, "")
    .replace(/[-_]+/g, " ")
    .trim();
}

/**
 * اولین لینک پذیرش۲۴ در متن پیام را به یک کارت تبدیل می‌کند.
 * @returns {{ url: string, kind: string, title: string, subtitle: string } | null}
 */
export function getPaziresh24LinkPreview(text) {
  const match = String(text || "").match(LINK_RE);
  if (!match) return null;
  const url = match[0].replace(/[.,،؛!?]+$/, "");
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  const parts = parsed.pathname.split("/").filter(Boolean);

  if ((host === "www.paziresh24.com" || host === "paziresh24.com") && parts[0] === "dr" && parts[1]) {
    const name = nameFromDoctorSlug(parts[1]);
    if (!name) return null;
    return { url, kind: "doctor", title: name, subtitle: "صفحه‌ی پزشک در پذیرش۲۴" };
  }
  if (parts[0] === "_" && parts[1]) {
    const name = LAUNCHERS[parts[1].toLowerCase()];
    return {
      url,
      kind: "app",
      title: name ? `ابزارک ${name}` : "ابزارک پذیرش۲۴",
      subtitle: "باز کردن در پذیرش۲۴",
    };
  }
  if (parts[0] === "dashboard") {
    return { url, kind: "dashboard", title: "داشبورد پذیرش۲۴", subtitle: "پنل پزشک" };
  }
  if (parts[0] === "factor") {
    return { url, kind: "invoice", title: "فاکتور پذیرش۲۴", subtitle: "مشاهده و پرداخت" };
  }
  return null;
}
