jest.mock("@/modules/doctorPanel/apis/myPatients", () => ({ fetchAppointmentsForDay: jest.fn(), getBookListCenters: jest.fn(), getDoctorProfile: jest.fn() }));
jest.mock("@/modules/login/store/userInfo", () => ({ useUserInfoStore: jest.fn() }));
jest.mock("../api/client", () => ({ apiFetch: jest.fn(), getApiUrl: (p) => p }));
jest.mock("../router", () => ({ useNavigate: () => jest.fn() }));
jest.mock("../utils/notifications", () => ({ showErrorToast: jest.fn() }));

import { describePatient, sortDoctorCategories } from "./DoctorNewRequest";

describe("doctor request", () => {
  it("writes the chosen patient for support to read", () => {
    const line = describePatient({ display_name: "علی رضایی", from: 1763370000, _center: "مطب", ref_id: "R9", type: "online" });
    expect(line).toContain("بیمار: علی رضایی");
    expect(line).toContain("مرکز: مطب");
    expect(line).toContain("ویزیت آنلاین");
    expect(line).toContain("کد پیگیری: R9");
    expect(describePatient(null)).toBe("");
  });
  it("offers the doctors' categories as the support site does", () => {
    const cats = [
      { id: 21, department_id: 4, status: 1, name: "سایر" },
      { id: 13, department_id: 4, status: 1, name: "پنهان" },
      { id: 50, department_id: 4, status: 1, name: "نوبت‌دهی" },
      { id: 51, department_id: 3, status: 1, name: "بیمار" },
      { id: 52, department_id: 4, status: 0, name: "خاموش" },
    ];
    expect(sortDoctorCategories(cats).map((c) => c.id)).toEqual([50, 21]);
  });
});
