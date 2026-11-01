import { ENV } from "../../env";
/**
 * داده‌ی نمایشی پرونده‌ی سلامت — فقط برای اجرای محلی (?hrmock=1).
 * فقط از شاخه‌ی ENV.DEV بارگذاری می‌شود، پس در نسخه‌ی ساخته‌شده نیست.
 */

const svg = (bg, label) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="100%" height="100%" fill="${bg}"/><text x="50%" y="50%" font-size="40" text-anchor="middle" fill="#fff" font-family="sans-serif">${label}</text></svg>`
  )}`;

const day = (n) => new Date(Date.now() - n * 86400000).toISOString();

let state = {
  family_labels: ["مادر"],
  folders: {
    lab: [
      { id: 1, kind: "lab", record_date: day(2), doctor_name: "سارا احمدی", attachment_id: 9001, thumbnail_url: svg("#3861fb", "CBC"), subject_label: null },
      { id: 2, kind: "lab", record_date: day(40), doctor_name: "علی رضایی", attachment_id: 9002, thumbnail_url: svg("#0ea5a0", "TSH"), subject_label: "مادر" },
    ],
    imaging: [{ id: 6, kind: "imaging", record_date: day(20), doctor_name: "علی رضایی", attachment_id: 9006, mimetype: "application/pdf", subject_label: null }, { id: 3, kind: "imaging", record_date: day(12), doctor_name: "علی رضایی", attachment_id: 9003, thumbnail_url: svg("#475569", "MRI"), subject_label: null }],
    prescription: [{ id: 4, kind: "prescription", record_date: day(5), doctor_name: "سارا احمدی", attachment_id: 9004, thumbnail_url: svg("#7c3aed", "Rx"), subject_label: null }],
    body_photo: [{ id: 5, kind: "body_photo", record_date: day(9), doctor_name: null, attachment_id: 9005, thumbnail_url: svg("#f59e0b", "IMG"), subject_label: null }],
  },
  summaries: [
    {
      id: 11,
      ticket_id: 501,
      date: day(2),
      doctor_name: "سارا احمدی",
      edited_by_doctor: true,
      summary: {
        chief_complaint: "سردرد و خستگی از دو هفته پیش",
        history: { onset: "تدریجی", duration: "۲ هفته", course: "رو به بدتر شدن" },
        symptoms: [
          { name: "سردرد", present: true, detail: "بیشتر صبح‌ها" },
          { name: "تب", present: false, detail: "" },
          { name: "تاری دید", present: false, detail: "" },
        ],
        relevant_history: { conditions: ["کم‌کاری تیروئید"], allergies: ["پنی‌سیلین"], current_meds: ["لووتیروکسین ۵۰"] },
        patient_shared_files: ["آزمایش خون"],
        doctor_assessment: "احتمالاً سردرد تنشی، تیروئید باید دوباره بررسی شود.",
        plan: { tests: ["TSH", "CBC"], meds_prescribed: ["استامینوفن"], referrals: [], advice: ["خواب منظم"], follow_up: "دو هفته‌ی دیگر" },
        red_flags: ["اگر سردرد ناگهانی و شدید شد، فوراً به اورژانس بروید"],
        open_issues: ["نتیجه‌ی TSH هنوز نیامده"],
        insights: ["سردردها با کم‌خوابی بیشتر می‌شوند"],
        subject: "patient",
        confidence: 0.8,
      },
    },
    {
      id: 12,
      ticket_id: 480,
      date: day(40),
      doctor_name: "علی رضایی",
      member_label: "مادر",
      summary: {
        is_clinical: true,
        subject: "parent",
        subject_label: "مادر",
        chief_complaint: "پیگیری تیروئید",
        lab_findings: [{ test: "TSH", value: "۴٫۲", unit: "mIU/L", flag: "طبیعی" }],
        events: [{ type: "hospitalization", description: "دو روز بستری برای بررسی" }],
        doctor_assessment: "پایدار",
        plan: { meds_prescribed: ["لووتیروکسین ۷۵ روزانه"], follow_up: "سه ماه دیگر" },
      },
    },
    {
      id: 15,
      ticket_id: 495,
      date: day(18),
      doctor_name: "نرگس موسوی",
      summary: {
        is_clinical: true,
        chief_complaint: "درد زیر شکم سمت راست",
        symptoms: [
          { name: "درد شکم", present: true, detail: "بعد از غذا" },
          { name: "تهوع", present: false },
          { name: "تب", present: false },
        ],
        doctor_assessment: "احتمال کیست تخمدان کم است، سونو برای اطمینان.",
        plan: { tests: ["سونوگرافی شکم و لگن"], advice: ["غذای سبک"], follow_up: "بعد از جواب سونو" },
        red_flags: ["اگر درد شدید شد یا تب آمد، اورژانس"],
      },
    },
    {
      id: 16,
      ticket_id: 460,
      date: day(95),
      doctor_name: "علی رضایی",
      summary: {
        is_clinical: true,
        chief_complaint: "قند ناشتای بالا در آزمایش",
        lab_findings: [
          { test: "FBS", value: "۱۱۸", unit: "mg/dL", flag: "بالا" },
          { test: "HbA1c", value: "۶٫۱", unit: "%", flag: "مرزی" },
        ],
        doctor_assessment: "پیش‌دیابت.",
        plan: { meds_prescribed: ["متفورمین ۵۰۰ شب‌ها"], advice: ["پیاده‌روی روزانه"], follow_up: "سه ماه دیگر HbA1c" },
        open_issues: ["کاهش وزن ۳ کیلوگرم"],
      },
    },
    {
      id: 13,
      ticket_id: 480,
      date: day(41),
      doctor_name: "علی رضایی",
      summary: { chief_complaint: "نسخه‌ی قدیمی همین گفت‌وگو", is_clinical: true },
    },
    {
      id: 14,
      ticket_id: 470,
      date: day(50),
      summary: { is_clinical: false },
    },
  ],
  grants: [
    { id: 21, grantee_name: "سارا احمدی", status: "granted", last_viewed_at: day(1) },
    { id: 22, grantee_name: "علی رضایی", status: "requested", last_viewed_at: null, ticket_id: 501 },
  ],
};

const entry = (id, kind, n, data, source = { type: "self" }) => ({ id, kind, record_date: day(n), data, source });

const patientEntries = [
  entry(31, "condition", 400, { name: "کم‌کاری تیروئید" }),
  entry(32, "condition", 30, { name: "میگرن" }, { type: "chat", doctor_name: "سارا احمدی" }),
  entry(33, "allergy", 900, { name: "پنی‌سیلین" }),
  entry(34, "medication", 200, { name: "لووتیروکسین", dose: "۵۰ میکروگرم", frequency: "روزانه", start_date: day(200) }, { type: "doctor_rx", doctor_name: "علی رضایی" }),
  entry(35, "medication", 2, { name: "استامینوفن", dose: "۵۰۰", frequency: "هر ۸ ساعت", start_date: day(2) }, { type: "doctor_rx", doctor_name: "سارا احمدی" }),
  entry(36, "medication", 120, { name: "متفورمین", dose: "۵۰۰", frequency: "شب‌ها", start_date: day(120) }),
  entry(37, "medication", 25, { name: "پروپرانولول", dose: "۱۰", frequency: "روزی دو بار", start_date: day(25) }, { type: "chat", doctor_name: "سارا احمدی" }),
  entry(38, "medication", 300, { name: "آموکسی‌سیلین", dose: "۵۰۰", frequency: "هر ۸ ساعت", start_date: day(300), end_date: day(290), active: false }, { type: "doctor_rx", doctor_name: "علی رضایی" }),
  entry(39, "medication", 500, { name: "آهن", dose: "۵۰", frequency: "روزانه", start_date: day(500), end_date: day(400), active: false }),
  entry(70, "condition", 120, { name: "پیش‌دیابت" }),
  ...[[60, 132, 86], [45, 128, 84], [30, 135, 88], [14, 126, 82], [3, 122, 80]].map(([n, a, b], i) =>
    entry(40 + i, "measurement", n, { type: "blood_pressure", systolic: a, diastolic: b })
  ),
  ...[[50, 104], [25, 98], [6, 101]].map(([n, v], i) => entry(50 + i, "measurement", n, { type: "blood_sugar", value: v })),
  ...[[90, 74], [40, 72.5], [4, 71]].map(([n, v], i) => entry(60 + i, "measurement", n, { type: "weight", value: v })),
];

// جلسه‌های روان‌درمانی (طرح تازه‌ی خلاصه برای گفت‌وگو با روانشناس).
const therapySession = (id, ticket, n, name, extra) => ({
  id,
  ticket_id: ticket,
  date: day(n),
  doctor_name: name,
  is_therapy: true,
  summary: { is_clinical: true, is_therapy: true, ...extra },
});
const therapySessions = [
  therapySession(81, 601, 3, "نیلوفر صادقی", {
    presenting_concern: "اضطراب و بی‌خوابی بعد از تغییر شغل",
    chief_complaint: "اضطراب و بی‌خوابی بعد از تغییر شغل",
    mood_affect: "خودش گفت این هفته آرام‌تر است ولی شب‌ها هنوز دیر خوابش می‌برد",
    topics: ["فشار کاری", "خواب", "رابطه با مدیر"],
    interventions: ["تمرین تنفس ۴-۷-۸", "بازسازی فکرهای نگران‌کننده"],
    homework: ["ثبت فکرهای قبل از خواب، هر شب", "تمرین تنفس دو بار در روز"],
    goals: ["خوابیدن قبل از ساعت ۱۲", "کم شدن نگرانی سر کار"],
    progress: "حمله‌های اضطراب از سه بار در هفته به یک بار رسیده",
    risk: { level: "none", notes: "پرسیده شد، فکر آسیب به خود را رد کرد" },
    next_step: "جلسه‌ی بعد، یک هفته‌ی دیگر",
  }),
  therapySession(82, 590, 10, "نیلوفر صادقی", {
    presenting_concern: "اضطراب و بی‌خوابی بعد از تغییر شغل",
    chief_complaint: "اضطراب و بی‌خوابی بعد از تغییر شغل",
    mood_affect: "گفت بیشتر روزها نگران است",
    topics: ["شروع کار تازه", "خواب"],
    interventions: ["آموزش بهداشت خواب"],
    homework: ["ساعت ثابت برای خواب"],
    goals: ["خوابیدن قبل از ساعت ۱۲"],
    progress: null,
    risk: { level: "unknown", notes: null },
    next_step: "جلسه‌ی بعد، یک هفته‌ی دیگر",
  }),
  therapySession(83, 575, 17, "نیلوفر صادقی", {
    presenting_concern: "اضطراب و بی‌خوابی بعد از تغییر شغل",
    chief_complaint: "اضطراب و بی‌خوابی بعد از تغییر شغل",
    mood_affect: "گفت خسته و بی‌حوصله است",
    topics: ["تغییر شغل", "نگرانی مالی"],
    interventions: ["گوش دادن و روشن کردن مسئله"],
    homework: [],
    goals: [],
    progress: null,
    risk: { level: "unknown", notes: null },
    next_step: null,
  }),
];
state.summaries.push(...therapySessions);

const initialDoctorStatus = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("hrdoc") : null;
let doctorStatus = initialDoctorStatus || "none";

const clone = (x) => JSON.parse(JSON.stringify(x));

export async function getRecord() {
  const prescriptions = [
    { drug: "استامینوفن ۵۰۰ هر ۸ ساعت", date: day(2), doctor_name: "سارا احمدی", ticket_id: 501, member_label: null },
    { drug: "لووتیروکسین ۷۵ روزانه", date: day(40), doctor_name: "علی رضایی", ticket_id: 480, member_label: "مادر" },
  ];
  return clone({ ...state, prescriptions });
}

export async function patchItem(id, body) {
  for (const kind of Object.keys(state.folders)) {
    const idx = state.folders[kind].findIndex((i) => i.id === Number(id));
    if (idx === -1) continue;
    const [item] = state.folders[kind].splice(idx, 1);
    if (body.remove) return { id, removed: true };
    item.kind = body.kind;
    state.folders[body.kind].push(item);
    return item;
  }
  return {};
}

export async function revokeGrant(id) {
  state.grants = state.grants.map((g) => (g.id === Number(id) ? { ...g, status: "revoked" } : g));
  return {};
}

export async function decideGrant(id, decision, scope) {
  state.grants = state.grants.map((g) =>
    g.id === Number(id) ? { ...g, status: decision === "grant" ? "granted" : "denied", ...(scope ? { scope } : {}) } : g
  );
  return {};
}

export async function setGrantScope(id, scope) {
  state.grants = state.grants.map((g) => (g.id === Number(id) ? { ...g, scope } : g));
  return state.grants.find((g) => g.id === Number(id)) || {};
}

const previewParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();

export async function doctorView() {
  if (doctorStatus !== "granted") {
    return { status: doctorStatus, item_count: 0, summaries: [], folders: {} };
  }
  const partial = previewParams.get("scope") === "partial";
  const medical = state.summaries.filter((x) => !x.is_therapy && !(partial && x.ticket_id === 495));
  if (previewParams.get("viewer") === "psych") {
    return {
      status: "granted",
      viewer_type: "psychologist",
      partial,
      sessions: clone(therapySessions),
      session_number: 4,
      risk: { level: "none", notes: "پرسیده شد، فکر آسیب به خود را رد کرد", date: day(3), ticket_id: 601 },
      summaries: [],
      folders: {},
      prescriptions: [{ drug: "استامینوفن ۵۰۰ هر ۸ ساعت", date: day(2) }, { drug: "لووتیروکسین ۷۵ روزانه", date: day(40) }],
      patient_entries: clone(patientEntries.filter((e) => ["medication", "condition", "allergy"].includes(e.kind))),
      patient: { name: "مریم کاظمی", age: 34, gender: "female", relation: "self" },
      patient_brief:
        "برای اضطراب و بی‌خوابی بعد از تغییر شغل آمده. در سه جلسه از فشار کاری به تمرین خواب و ثبت فکرها رسیده است. حمله‌های اضطراب از سه بار در هفته به یک بار رسیده ولی خواب هنوز دیر می‌آید.",
    };
  }
  return {
    status: "granted",
    partial,
    summaries: clone(medical),
    folders: clone(state.folders),
    patient_entries: clone(patientEntries),
    patient: { name: "مریم کاظمی", age: 34, gender: "female", relation: "self" },
    patient_brief:
      "کم‌کاری تیروئید و پیش‌دیابت دارد و لووتیروکسین ۵۰ و متفورمین ۵۰۰ مصرف می‌کند. آخرین ویزیت ۲ روز پیش برای سردرد و خستگی بوده. فشارش در دو ماه اخیر کمی پایین آمده.",
  };
}

export async function requestAccess() {
  doctorStatus = "requested";
  // در حالت نمایشی، بعد از چند ثانیه بیمار اجازه می‌دهد.
  setTimeout(() => {
    doctorStatus = "granted";
  }, 4000);
  return { status: "requested" };
}
