/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import SupportNewRequest from "./SupportNewRequest";

const mockApiFetch = jest.fn();
const mockNavigate = jest.fn();
const mockSnackbar = jest.fn();
const mockSuccess = jest.fn();
let mockQuery = "";
let mockUser = { id: 9, name: "کاربر", family: "نمونه" };
let mockSecretary = { ready: true, isSecretary: false, acting: null };
let mockSiteDepartment = 3;
jest.mock("../api/client", () => ({
  apiFetch: (...a) => mockApiFetch(...a),
  getApiUrl: (p) => `https://support.test/api${p}`,
}));
jest.mock("../router", () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => [new URLSearchParams(mockQuery)],
}));
jest.mock("../utils/notifications", () => ({
  showErrorToast: jest.fn(),
  showSnackbar: (...a) => mockSnackbar(...a),
  showSuccessToast: (...a) => mockSuccess(...a),
}));
jest.mock("./supportDepartment", () => ({ getSupportDepartment: async () => mockSiteDepartment }));
jest.mock("./DoctorNewRequest", () => ({
  PatientPicker: ({ onChange }) => (
    <button type="button" onClick={() => onChange({ display_name: "علی رضایی", ref_id: "R9", from: 1763370000, _center: "مطب" })}>
      انتخاب علی
    </button>
  ),
  ChosenPatient: () => <div>مراجع انتخاب شد</div>,
}));
jest.mock("@/modules/login/store/userInfo", () => ({
  useUserInfoStore: (select) => select({ info: mockUser, isLogin: true }),
}));
// the chat's own composer (ReplyForm) is big: a stand-in that hands over what was written, the way it does with onCompose
jest.mock("../components/ReplyForm", () => {
  const React = require("react");
  return function ReplyFormStub({ onCompose, insertDraftRef }) {
    const [text, setText] = React.useState("");
    React.useEffect(() => {
      if (insertDraftRef) insertDraftRef.current = (t) => setText(t);
    }, [insertDraftRef]);
    return (
      <div>
        <textarea aria-label="مشکل یا درخواستتان را بنویسید" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" aria-label="ثبت درخواست" onClick={async () => { if (await onCompose({ content: text, files: [], blob: null })) setText(""); }} />
      </div>
    );
  };
});
jest.mock("@/common/components/atom/modal", () => ({ __esModule: true, default: ({ isOpen, title, children }) => (isOpen ? <div role="dialog" aria-label={title}>{children}</div> : null) }));
jest.mock("@/common/hooks/useDoctorDeviceCached", () => ({ useDoctorDeviceCached: () => false }));
jest.mock("@/modules/doctorPanel/apis/myPatients", () => ({ getDoctorProfile: async () => ({ name: "سینا", family: "محسنی", medical_code: 77 }) }));
jest.mock("@/modules/doctorPanel/secretary/useSecretarySession", () => ({ useSecretarySession: () => mockSecretary }));

const visits = [0, 1, 2, 3, 4].map((i) => ({
  ref_id: `A${i}`,
  from: Math.floor(Date.now() / 1000) - 3600 * (i + 1),
  book_time_string: `نوبت ${i}`,
  center_id: i === 0 ? "5532" : "1",
  doctor_info: { name: "دکتر", family: `شماره${i}` },
}));

beforeEach(() => {
  mockApiFetch.mockReset();
  mockNavigate.mockReset();
  mockSnackbar.mockReset();
  mockSuccess.mockReset();
  mockQuery = "";
  mockUser = { id: 9, name: "کاربر", family: "نمونه" };
  mockSecretary = { ready: true, isSecretary: false, acting: null };
  mockSiteDepartment = 3;
  window.sessionStorage.clear();
  global.fetch = jest.fn((url) => {
    if (String(url).includes("/patient/visits")) return Promise.resolve({ ok: true, json: async () => visits });
    if (String(url).includes("drprofile")) return Promise.resolve({ ok: true, json: async () => ({ data: [{ id: 1, name: "درمانگاه یک", city: "تهران" }] }) });
    return Promise.resolve({ ok: true, json: async () => ({ data: { id: 501 }, message: "ثبت شد", after_hours_notice: "" }) });
  });
});

const posted = () => global.fetch.mock.calls.find(([u]) => String(u).endsWith("/tickets"))?.[1]?.body;
const write = (text) => fireEvent.change(screen.getByLabelText("مشکل یا درخواستتان را بنویسید"), { target: { value: text } });
const send = () => fireEvent.click(screen.getByRole("button", { name: "ثبت درخواست" }));

describe("patient", () => {
  it("opens as a patient, shows the three latest visits and the rest behind «نمایش بیشتر» with a search", async () => {
    render(<SupportNewRequest />);
    await screen.findByText("نوبت 0", { exact: false });
    expect(screen.getByText("بیمار")).toBeTruthy();
    expect(screen.queryByText("نوبت 3", { exact: false })).toBeNull();
    fireEvent.click(screen.getByText(/نمایش بیشتر/));
    fireEvent.change(screen.getByLabelText("جستجوی نام پزشک"), { target: { value: "شماره4" } });
    expect(screen.getByText("نوبت 4", { exact: false })).toBeTruthy();
    expect(screen.queryByText("نوبت 1", { exact: false })).toBeNull();
  });

  it("refuses a too-short text without calling anything", async () => {
    render(<SupportNewRequest />);
    await screen.findByText("نوبت 0", { exact: false });
    write("سل");
    send();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(mockApiFetch).not.toHaveBeenCalled();
  });

  it("files under the engine's category with the chosen visit, then opens the new request", async () => {
    mockApiFetch.mockResolvedValue({ json: async () => ({ data: { category_id: 12, answer: null } }) });
    render(<SupportNewRequest />);
    fireEvent.click(await screen.findByRole("radio", { name: /شماره0/ }));
    write("مشکل در پرداخت نوبت");
    send();
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/chats/501", { replace: true }));
    const form = posted();
    expect(form.get("to_department")).toBe("3");
    expect(form.get("ticket_category_id")).toBe("12");
    expect(form.get("content")).toBe("مشکل در پرداخت نوبت");
    expect(JSON.parse(form.get("custom_fields"))).toEqual([{ id: 12, value: "A0" }]);
    expect(mockSuccess).toHaveBeenCalledWith("ثبت شد");
  });

  it("shows a ready answer first and files only when it did not help", async () => {
    mockApiFetch.mockResolvedValue({ json: async () => ({ data: { category_id: 7, answer: "پاسخ آماده" } }) });
    render(<SupportNewRequest />);
    await screen.findByText("نوبت 0", { exact: false });
    write("چطور نوبت را لغو کنم؟");
    send();
    expect(await screen.findByText("پاسخ آماده")).toBeTruthy();
    expect(posted()).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "حل نشد؛ ثبت درخواست" }));
    await waitFor(() => expect(posted()?.get("ticket_category_id")).toBe("7"));
  });

  it("falls back to «another request» when the engine is down", async () => {
    mockApiFetch.mockRejectedValue(new Error("down"));
    render(<SupportNewRequest />);
    await screen.findByText("نوبت 0", { exact: false });
    write("یک مشکل دیگر دارم");
    send();
    await waitFor(() => expect(posted()?.get("ticket_category_id")).toBe("44"));
  });

  it("says when the visits could not be read instead of «no visits»", async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 401, json: async () => ({}) }));
    mockApiFetch.mockResolvedValue({ ok: false, status: 401 });
    render(<SupportNewRequest />);
    expect(await screen.findByTestId("visits-error")).toBeTruthy();
  });
});

describe("doctor and secretary", () => {
  it("a doctor opens as «پزشک», picks a patient, and the context goes to the sidebar, not the text", async () => {
    mockUser = { id: 9, is_doctor: true, name: "سینا", family: "محسنی" };
    mockApiFetch.mockResolvedValue({ json: async () => ({ data: { category_id: 33 } }) });
    render(<SupportNewRequest />);
    fireEvent.click(await screen.findByText("انتخاب علی"));
    expect(screen.getByText("پزشک")).toBeTruthy();
    write("نوبت این بیمار جابه‌جا نمی‌شود");
    send();
    await waitFor(() => expect(posted()).toBeTruthy());
    const form = posted();
    expect(form.get("to_department")).toBe("4");
    expect(form.get("ticket_category_id")).toBe("33");
    expect(form.get("content")).toBe("نوبت این بیمار جابه‌جا نمی‌شود");
    expect(form.get("support_login_access")).toBe("yes");
    const fields = JSON.parse(form.get("custom_fields"));
    expect(fields.find((f) => f.id === 24).value).toContain("علی رضایی");
    expect(fields.find((f) => f.id === 12).value).toBe("R9");
    expect(fields.find((f) => f.id === 14).value).toBe("77");
    expect(mockApiFetch).toHaveBeenCalledWith("/tickets/triage", expect.objectContaining({ body: JSON.stringify({ text: "نوبت این بیمار جابه‌جا نمی‌شود", department: "doctor" }) }));
  });

  it("without consent: no login access and no device / page details", async () => {
    mockUser = { id: 9, is_doctor: true };
    mockApiFetch.mockRejectedValue(new Error("down"));
    render(<SupportNewRequest />);
    fireEvent.click(await screen.findByTestId("request-share"));
    write("یک درخواست ساده دارم");
    send();
    await waitFor(() => expect(posted()).toBeTruthy());
    expect(posted().get("support_login_access")).toBe("no");
    expect(posted().get("ticket_category_id")).toBe("21");
    expect(JSON.parse(posted().get("custom_fields")).some((f) => f.id === 26)).toBe(false);
  });

  it("a secretary acting for a doctor opens as «منشی پزشک» and files under that doctor", async () => {
    mockSecretary = { ready: true, isSecretary: true, acting: { id: "42", name: "دکتر اصلی" } };
    mockApiFetch.mockResolvedValue({ json: async () => ({ data: {} }) });
    render(<SupportNewRequest />);
    await screen.findByText("انتخاب علی");
    expect(screen.getByText("منشی پزشک")).toBeTruthy();
    write("پیامک نوبت به بیمار نرسید");
    send();
    await waitFor(() => expect(posted()).toBeTruthy());
    expect(posted().get("to_department")).toBe("4");
    expect(posted().get("title")).toBe("درخواست پشتیبانی منشی پزشک");
    expect(JSON.parse(posted().get("custom_fields"))[0]).toEqual({ id: 13, value: "دکتر اصلی" });
  });

  it("the role can be changed from the small line on top", async () => {
    mockUser = { id: 9, is_doctor: true };
    render(<SupportNewRequest />);
    await screen.findByText("انتخاب علی");
    fireEvent.click(screen.getByRole("button", { name: /درخواست به‌عنوان/ }));
    const sheet = screen.getByRole("dialog", { name: "درخواست به‌عنوان" });
    fireEvent.click(within(sheet).getByRole("radio", { name: /^بیمار/ }));
    expect(await screen.findByText("نوبت 0", { exact: false })).toBeTruthy();
  });
});

describe("medical centre", () => {
  it("needs the centre name, picks it from the account's centres, and files under the centre department", async () => {
    mockSiteDepartment = 5;
    render(<SupportNewRequest />);
    await screen.findByText("درمانگاه یک");
    write("نوبت‌دهی مرکز ما بسته شده");
    send();
    await waitFor(() => expect(posted()).toBeTruthy());
    expect(posted().get("to_department")).toBe("5");
    expect(posted().get("ticket_category_id")).toBe("31");
    expect(JSON.parse(posted().get("custom_fields"))[0]).toEqual({ id: 15, value: "درمانگاه یک" });
  });

  it("a «call me» link keeps its category and pre-filled text", async () => {
    mockQuery = "department=5&category=25&message=" + encodeURIComponent("لطفا با من تماس بگیرید.");
    render(<SupportNewRequest />);
    await screen.findByText("درمانگاه یک");
    await waitFor(() => expect(screen.getByLabelText("مشکل یا درخواستتان را بنویسید").value).toBe("لطفا با من تماس بگیرید."));
    send();
    await waitFor(() => expect(posted()).toBeTruthy());
    expect(posted().get("ticket_category_id")).toBe("25");
  });
});
