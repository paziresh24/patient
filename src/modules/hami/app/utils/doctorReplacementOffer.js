/**
 * پیام «پیشنهاد جایگزینی پزشک» (بازیابی گفت‌وگو) را از متن پیام درمی‌آورد تا به‌جای متن خام، کارت نشان داده شود.
 * قالب متن (از سرویس chat-recovery):
 *   <دلیل>
 *   پیشنهاد پذیرش۲۴ — جایگزینی پزشک:
 *   <نام پزشک> · <تخصص>
 *   <زمان> · <قیمت> تومان · رضایت <n>٪
 *   [متن دکمه](لینک)  ...
 * اگر قالب نخواند null برمی‌گرداند و پیام مثل همیشه نشان داده می‌شود.
 */
import { toPersianDigits } from "./persianDate";

const isHeader = (l) => l.startsWith("پیشنهاد") && l.includes("جایگزینی پزشک");
const LINK_RE = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)\s*$/;

export function parseDoctorReplacementOffer(text) {
  if (!text || !text.includes("جایگزینی پزشک")) return null;
  const lines = String(text)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const headerIdx = lines.findIndex(isHeader);
  if (headerIdx < 0) return null;

  const actions = [];
  const info = [];
  for (const l of lines.slice(headerIdx + 1)) {
    const m = LINK_RE.exec(l);
    if (m) actions.push({ label: m[1].trim(), href: m[2] });
    else info.push(l);
  }
  if (!info.length || !actions.length) return null;

  const [name, ...specialtyParts] = info[0].split("·").map((s) => s.trim());
  const stats = (info[1] || "").split("·").map((s) => s.trim()).filter(Boolean);
  const time = stats.find((s) => !/تومان|رضایت/.test(s)) || null;
  const priceRaw = stats.find((s) => /تومان/.test(s)) || null;
  // ۷۰۰۰۰ تومان → ۷۰٬۰۰۰ تومان
  const price = priceRaw
    ? priceRaw.replace(/\d+/, (n) => n.replace(/\B(?=(\d{3})+(?!\d))/g, "٬"))
    : null;
  const rating = stats.find((s) => /رضایت/.test(s)) || null;

  const isPrimary = (a) => /saga\/(confirm|execute)\b/.test(a.href);
  const primary = actions.find(isPrimary) || null;
  const fa = (v) => (v ? toPersianDigits(v) : v);
  return {
    reason: lines.slice(0, headerIdx).join("\n"),
    name,
    specialty: specialtyParts.join(" · "),
    time: fa(time),
    price: fa(price),
    rating: fa(rating),
    primary,
    secondary: actions.filter((a) => a !== primary),
  };
}
