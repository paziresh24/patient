import { describeDevice, doctorFields, centerFields, mergeFiles, pickDefaultRole, FIELD } from "./newRequestContext";

describe("the role a new request opens with", () => {
  it("follows the link's department first", () => {
    expect(pickDefaultRole({ paramDepartment: 5, isDoctor: true })).toBe("center");
    expect(pickDefaultRole({ paramDepartment: 3, isDoctor: true })).toBe("patient");
    expect(pickDefaultRole({ paramDepartment: 4 })).toBe("doctor");
    expect(pickDefaultRole({ paramDepartment: 4, isSecretary: true })).toBe("secretary");
  });
  it("then what the account is: secretary acting for a doctor, doctor, the support site's memory, patient", () => {
    expect(pickDefaultRole({ isSecretary: true, isDoctor: false })).toBe("secretary");
    expect(pickDefaultRole({ isDoctor: true, siteDepartment: 3 })).toBe("doctor");
    // centre staff have centres on their profile, so the app also calls them doctors: the support site's «centre» wins
    expect(pickDefaultRole({ isDoctor: true, siteDepartment: 5 })).toBe("center");
    expect(pickDefaultRole({ siteDepartment: 5 })).toBe("center");
    expect(pickDefaultRole({ siteDepartment: 4 })).toBe("doctor");
    expect(pickDefaultRole({ siteDepartment: 3 })).toBe("patient");
    expect(pickDefaultRole({})).toBe("patient");
  });
});

describe("what a doctor's request carries (as the support site's doctor form)", () => {
  const picked = { display_name: "علی رضایی", ref_id: "R9", from: 1763370000, _center: "مطب ونک" };
  it("always the doctor and the picked patient; page, centre and device only with consent", () => {
    const off = doctorFields({ search: "", profile: { name: "سینا", family: "محسنی", medical_code: 123 }, picked, share: false });
    expect(off.map((f) => f.id)).toEqual([FIELD.name, FIELD.code, FIELD.patient, FIELD.ref]);
    expect(off[0].value).toBe("سینا محسنی");
    expect(off[2].value).toContain("علی رضایی، ");
    const on = doctorFields({ search: "?page=/dashboard", profile: { slug: "dr-x" }, picked, share: true, userName: "کاربر" });
    expect(on.find((f) => f.id === FIELD.name).value).toBe("کاربر");
    expect(on.find((f) => f.id === FIELD.url).value).toBe("https://www.paziresh24.com/dr/dr-x");
    expect(on.find((f) => f.id === FIELD.center).value).toBe("مطب ونک، /dashboard");
    expect(on.some((f) => f.id === FIELD.device)).toBe(true);
  });
  it("a secretary files under the doctor she works for", () => {
    const f = doctorFields({ profile: { name: "خود", family: "منشی" }, actingDoctorName: "دکتر اصلی", picked: null, share: false });
    expect(f[0]).toEqual({ id: FIELD.name, value: "دکتر اصلی" });
  });
});

it("a centre's request carries the centre name and what the panel knows about it", () => {
  const f = centerFields({ search: "?center_id=77", centerName: "درمانگاه نمونه", center: { name: "درمانگاه نمونه", city: "تهران", is_active_booking: 1 } });
  expect(f[0]).toEqual({ id: FIELD.centerName, value: "درمانگاه نمونه" });
  expect(f[1].value).toBe("درمانگاه نمونه، تهران، نوبت‌دهی فعال، از پنل: 77");
});

it("device line is short and readable", () => {
  const ua = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.1 Mobile Safari/537.36";
  expect(describeDevice(ua, { width: 412, height: 915 })).toBe("Chrome 130 · Android · موبایل · 412×915");
});

it("never drops a file silently: too big, twice, more than five", () => {
  const f = (name, size = 10) => ({ name, size });
  const big = f("big.mp4", 151 * 1024 * 1024);
  const r = mergeFiles([f("a"), f("b"), f("c"), f("d")], [f("a"), big, f("e"), f("g")]);
  expect(r.files.map((x) => x.name)).toEqual(["a", "b", "c", "d", "e"]);
  expect(r.note).toContain("«a» قبلاً");
  expect(r.note).toContain("«big.mp4» بزرگ‌تر");
  expect(r.note).toContain("«g» اضافه نشد");
});
