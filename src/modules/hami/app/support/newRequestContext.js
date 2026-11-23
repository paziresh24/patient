/**
 * What the support site's simple forms (support-front: SimpleTicketForm, DoctorSimpleTicketForm, CenterSimpleTicketForm)
 * send with a new request, kept as plain functions so the native form files exactly the same ticket.
 *
 * The requester's context goes to the ticket sidebar («اطلاعات تکمیلی») as custom fields, never into the message:
 * 12 booking ref, 13 doctor name, 14 medical code, 15 centre name, 18 page url, 24 chosen patient, 25 origin centre, 26 device.
 */

export const FIELD = { ref: 12, name: 13, code: 14, centerName: 15, url: 18, patient: 24, center: 25, device: 26 };

/** The roles a request can be filed as. Doctors and their secretaries share the support site's doctors' department. */
export const ROLES = {
  patient: { id: "patient", label: "بیمار", department: 3 },
  doctor: { id: "doctor", label: "پزشک", department: 4 },
  secretary: { id: "secretary", label: "منشی پزشک", department: 4 },
  center: { id: "center", label: "مرکز درمانی", department: 5 },
};
export const ROLE_ORDER = ["patient", "doctor", "secretary", "center"];

/** Category, title and filing rules per department (as the support site's simple forms). */
export const PATIENT_FALLBACK_CATEGORY = 44; // «درخواست دیگری دارم»: when the engine is unsure
export const DOCTOR_FALLBACK_CATEGORY = 21; // the 5-minute categorisation job decides later
export const CENTER_CATEGORY = 31;
export const SERVICE = 1;

/**
 * The role the form opens with. A link that names a department wins (a menu that means a centre, …); then what the account
 * is: acting for a doctor → secretary; a centre's staff the support site already knows as a centre (its department
 * selector) → centre — the app counts anyone with centres on their profile as a doctor, centre staff included; a doctor →
 * doctor; then the support site's memory; a patient otherwise.
 */
export function pickDefaultRole({ paramDepartment, isSecretary, isDoctor, siteDepartment }) {
  const dep = Number(paramDepartment) || null;
  if (dep === 5) return "center";
  if (dep === 4) return isSecretary && !isDoctor ? "secretary" : "doctor";
  if (dep === 3) return "patient";
  if (isSecretary) return "secretary";
  if (Number(siteDepartment) === 5) return "center";
  if (isDoctor) return "doctor";
  if (Number(siteDepartment) === 4) return "doctor";
  return "patient";
}

const clip = (v) => String(v == null ? "" : v).trim().slice(0, 500);
const adder = (out) => (id, v) => {
  const t = clip(v);
  if (t) out.push({ id, value: t });
};

/** Short, readable device line, e.g. «Chrome 156 · Android · موبایل · 412×915» (support-front utils/deviceInfo). */
export function describeDevice(ua, screen) {
  const s = String(ua || "");
  let browser = "";
  const pick = (re, name) => {
    const m = s.match(re);
    if (m && !browser) browser = `${name} ${m[1].split(".")[0]}`;
  };
  pick(/Edg(?:e|A|iOS)?\/([\d.]+)/, "Edge");
  pick(/OPR\/([\d.]+)/, "Opera");
  pick(/SamsungBrowser\/([\d.]+)/, "Samsung Internet");
  pick(/(?:Chrome|CriOS)\/([\d.]+)/, "Chrome");
  pick(/(?:Firefox|FxiOS)\/([\d.]+)/, "Firefox");
  pick(/Version\/([\d.]+).*Safari/, "Safari");
  let os = "";
  if (/Windows NT/.test(s)) os = "Windows";
  else if (/Android/.test(s)) os = "Android";
  else if (/iPhone|iPad|iPod/.test(s)) os = "iOS";
  else if (/Mac OS X/.test(s)) os = "macOS";
  else if (/Linux/.test(s)) os = "Linux";
  const kind = /Mobi|Android|iPhone|iPod/.test(s) && !/iPad|Tablet/.test(s) ? "موبایل" : /iPad|Tablet/.test(s) ? "تبلت" : "دسکتاپ";
  const size = screen && screen.width ? `${screen.width}×${screen.height}` : "";
  return [browser, os, kind, size].filter(Boolean).join(" · ");
}

const currentDevice = () =>
  describeDevice(typeof navigator !== "undefined" ? navigator.userAgent : "", typeof window !== "undefined" ? window.screen : null);

export const readRef = (b) => String(b?.ref_id ?? b?.refId ?? b?.RefID ?? b?.RefId ?? "");
export const patientName = (b) => String(b?.display_name || `${b?.name || ""} ${b?.family || ""}`).trim() || "بدون نام";

/** «علی رضایی، ۲ آذر ۱۴۰۵ ساعت ۱۰:۳۰» — values are separated with «،»: a dash next to digits scrambles right-to-left text. */
export function patientWhen(b) {
  const name = patientName(b);
  if (!b?.from) return name;
  try {
    const d = new Date(b.from * 1000);
    return `${name}، ${d.toLocaleDateString("fa-IR", { dateStyle: "medium" })} ساعت ${d.toLocaleTimeString("fa-IR", {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
  } catch {
    return name;
  }
}

/**
 * Doctor / secretary fields. `share` is the one consent switch: with it on, the ticket also carries the page, the origin
 * centre and the device (what support would otherwise ask for), and support may log in to the account.
 */
export function doctorFields({ search, profile, actingDoctorName, picked, share, userName }) {
  const p = profile || {};
  const out = [];
  const add = adder(out);
  add(FIELD.name, actingDoctorName || `${p.name || ""} ${p.family || ""}`.trim() || userName);
  add(FIELD.code, p.medical_code);
  if (picked) {
    add(FIELD.patient, patientWhen(picked));
    add(FIELD.ref, readRef(picked));
  }
  if (!share) return out;
  const q = new URLSearchParams(search || "");
  add(FIELD.url, p.slug ? `https://www.paziresh24.com/dr/${p.slug}` : "");
  const centerBits = [picked && picked._center, q.get("center") || q.get("center_id"), q.get("page") || q.get("from") || q.get("url")].filter(
    Boolean
  );
  add(FIELD.center, centerBits.join("، "));
  add(FIELD.device, currentDevice());
  return out;
}

const yn = (v) => (v === true || v === 1 || v === "1" ? "بله" : v === false || v === 0 || v === "0" ? "خیر" : "");

export function centerDetails(c) {
  if (!c) return "";
  return [
    c.name,
    c.city,
    c.province,
    yn(c.is_active_booking) === "بله" ? "نوبت‌دهی فعال" : yn(c.is_active_booking) === "خیر" ? "نوبت‌دهی غیرفعال" : "",
    yn(c.active_online_payment) === "بله" ? "پرداخت آنلاین فعال" : "",
    c.local_base_url ? "سرور محلی" : "",
  ]
    .filter(Boolean)
    .join("، ");
}

/** Medical-centre fields: the (required) centre name, what the panel knows about it, the page, the device. */
export function centerFields({ search, centerName, center }) {
  const q = new URLSearchParams(search || "");
  const out = [];
  const add = adder(out);
  add(FIELD.centerName, centerName);
  const fromPanel = q.get("center") || q.get("center_id");
  add(FIELD.center, [centerDetails(center), fromPanel ? `از پنل: ${fromPanel}` : "", q.get("page") || q.get("from") || q.get("url")].filter(Boolean).join("، "));
  add(FIELD.device, currentDevice());
  return out;
}

/** Attachments: up to 5, 150 MB each, never the same file twice — and never dropped silently. */
export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 150 * 1024 * 1024;
export function mergeFiles(current, incoming) {
  const next = [...current];
  const notes = [];
  for (const f of Array.from(incoming || [])) {
    if (f.size > MAX_FILE_BYTES) {
      notes.push(`«${f.name}» بزرگ‌تر از ۱۵۰ مگابایت است.`);
      continue;
    }
    if (next.some((x) => x.name === f.name && x.size === f.size)) {
      notes.push(`«${f.name}» قبلاً اضافه شده است.`);
      continue;
    }
    if (next.length >= MAX_FILES) {
      notes.push(`حداکثر ${MAX_FILES.toLocaleString("fa-IR")} فایل می‌شود پیوست کرد؛ «${f.name}» اضافه نشد.`);
      continue;
    }
    next.push(f);
  }
  return { files: next, note: notes.join(" ") };
}

/** The account's centres from the public profile API the doctor panel uses (no credentials), legacy panel API as fallback. */
const DRPROFILE = "https://drprofile.paziresh24.com/api/users";
const LEGACY_CENTERS = "https://api.paziresh24.com/V1/doctor/centers";
const ONLINE = "5532";
const asList = (d) => (Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : Array.isArray(d?.centers) ? d.centers : []);
export async function loadCenterChoices(userId) {
  const norm = (c) => ({ ...c, name: c.name || c.title || "" });
  const keep = (list) => list.filter((c) => c && c.id && String(c.id) !== ONLINE).map(norm).filter((c) => c.name);
  if (userId) {
    try {
      const r = await fetch(`${DRPROFILE}/${userId}/centers?t=${Date.now()}`);
      if (r.ok) {
        const list = keep(asList(await r.json()));
        if (list.length) return list;
      }
    } catch {
      /* try the legacy API */
    }
  }
  try {
    const r = await fetch(LEGACY_CENTERS, { credentials: "include" });
    if (r.ok) return keep(asList(await r.json()));
  } catch {
    /* none: the name is typed */
  }
  return [];
}
