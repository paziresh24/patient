/**
 * بیمه‌ی پایه و تکمیلی بیمار، با نشست خودِ پزشک (همان مسیرِ پنل پزشک: luthuli/insurance-inquiries).
 * بک‌اندِ حامی نمی‌تواند این مسیر را با توکنِ جایگزین صدا بزند، پس مرورگر مستقیم صدا می‌زند.
 * خطا پرتاب می‌شود؛ «ثبت نشده» یعنی null.
 */
const INQUIRY_URL = "https://apigw.paziresh24.com/v1/luthuli/insurance-inquiries";
// ۲۴ ساعت، تا هر بار باز شدن پنجره دوباره استعلام نشود. فقط نتیجه‌ی موفق (حتی «ثبت نشده») نگه داشته می‌شود، نه خطا.
const CACHE_MS = 24 * 60 * 60 * 1000;
const STORAGE_PREFIX = "hami_insurance_";
const cache = new Map();

// کلید حافظه‌ی مرورگر از روی کد ملی ساخته نمی‌شود؛ فقط یک هش کوتاه
function storageKey(code) {
  let h = 5381;
  for (let i = 0; i < code.length; i += 1) h = ((h * 33) ^ code.charCodeAt(i)) >>> 0;
  return STORAGE_PREFIX + h.toString(36);
}

function readStored(code) {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(code)) || "null");
    if (raw && Date.now() - raw.at < CACHE_MS && raw.data) return raw;
  } catch (_) {}
  return null;
}

function writeStored(code, entry) {
  try {
    localStorage.setItem(storageKey(code), JSON.stringify(entry));
  } catch (_) {}
}

export function parseInsuranceInquiry(data) {
  const d = data && typeof data === "object" ? data : {};
  const inner = d.data && typeof d.data === "object" ? d.data : {};
  const primary = String(d.Insurance ?? d.name ?? d.type ?? inner.Insurance ?? inner.name ?? "").trim();
  const supplementary = String(d.insurername ?? inner.insurername ?? "").trim();
  return { primary: primary || null, supplementary: supplementary || null };
}

export async function fetchPatientInsurance(nationalCode) {
  const code = String(nationalCode ?? "")
    .replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
    .replace(/\D/g, "");
  if (!code) return { primary: null, supplementary: null };
  const hit = cache.get(code) || readStored(code);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    cache.set(code, hit);
    return hit.data;
  }
  const res = await fetch(INQUIRY_URL, {
    method: "POST",
    credentials: "include",
    headers: { accept: "application/json, text/plain, */*", "content-type": "application/json" },
    body: JSON.stringify({ national_code: code }),
  });
  if (!res.ok) throw new Error(`insurance inquiry ${res.status}`);
  const data = parseInsuranceInquiry(await res.json().catch(() => ({})));
  const entry = { at: Date.now(), data };
  cache.set(code, entry);
  writeStored(code, entry);
  return data;
}
