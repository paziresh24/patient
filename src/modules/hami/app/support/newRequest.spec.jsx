/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SupportNewRequest from "./SupportNewRequest";

const mockApiFetch = jest.fn();
const mockNavigate = jest.fn();
jest.mock("../api/client", () => ({
  apiFetch: (...a) => mockApiFetch(...a),
  getApiUrl: (p) => `https://support.test/api${p}`,
}));
jest.mock("../router", () => ({
  useNavigate: () => mockNavigate,
  useSearchParams: () => [new URLSearchParams("")],
}));
jest.mock("../utils/notifications", () => ({ showErrorToast: jest.fn() }));
jest.mock("./supportDepartment", () => ({ getSupportDepartment: async () => 3 }));
jest.mock("./DoctorNewRequest", () => () => null);

const visits = [
  { ref_id: "A1", from: Math.floor(Date.now() / 1000) - 3600, book_time_string: "امروز ۱۰:۰۰", center_id: "5532", doctor_info: { name: "دکتر", family: "نمونه" } },
];

beforeEach(() => {
  mockApiFetch.mockReset();
  mockNavigate.mockReset();
  global.fetch = jest.fn((url, init) => {
    if (String(url).includes("/patient/visits")) return Promise.resolve({ ok: true, json: async () => visits });
    // POST /tickets
    return Promise.resolve({ ok: true, json: async () => ({ data: { id: 501 }, message: "ثبت شد", after_hours_notice: "<p>ساعت کاری تمام شده</p>" }), init });
  });
});

const fill = async (text) => {
  await screen.findByText("امروز ۱۰:۰۰", { exact: false });
  fireEvent.change(screen.getByLabelText("مشکل یا درخواستتان را بنویسید"), { target: { value: text } });
};

describe("the new request form", () => {
  it("refuses a text that is too short, without calling anything", async () => {
    render(<SupportNewRequest />);
    await fill("سل");
    fireEvent.click(screen.getByRole("button", { name: "ثبت درخواست" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(mockApiFetch).not.toHaveBeenCalled();
  });

  it("files the request under the engine's category with the chosen visit and then offers to open it", async () => {
    mockApiFetch.mockResolvedValue({ json: async () => ({ data: { category_id: 12, answer: null } }) });
    render(<SupportNewRequest />);
    await fill("مشکل در پرداخت نوبت");
    fireEvent.click(screen.getByRole("radio", { name: /دکتر نمونه/ }));
    fireEvent.click(screen.getByRole("button", { name: "ثبت درخواست" }));
    expect(await screen.findByText("درخواست شما ثبت شد")).toBeTruthy();
    const post = global.fetch.mock.calls.find(([u]) => String(u).endsWith("/tickets"));
    const form = post[1].body;
    expect(form.get("to_department")).toBe("3");
    expect(form.get("ticket_category_id")).toBe("12");
    expect(form.get("content")).toBe("مشکل در پرداخت نوبت");
    expect(JSON.parse(form.get("custom_fields"))).toEqual([{ id: 12, value: "A1" }]);
    expect(screen.getByText("ساعت کاری تمام شده")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "مشاهدهٔ درخواست" }));
    expect(mockNavigate).toHaveBeenCalledWith("/chats/501", { replace: true });
  });

  it("shows a ready answer first, and files only when the user says it did not help", async () => {
    mockApiFetch.mockResolvedValue({ json: async () => ({ data: { category_id: 7, answer: "پاسخ آماده" } }) });
    render(<SupportNewRequest />);
    await fill("چطور نوبت را لغو کنم؟");
    fireEvent.click(screen.getByRole("button", { name: "ثبت درخواست" }));
    expect(await screen.findByText("پاسخ آماده")).toBeTruthy();
    expect(global.fetch.mock.calls.some(([u]) => String(u).endsWith("/tickets"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "حل نشد؛ ثبت درخواست" }));
    await waitFor(() => expect(screen.getByText("درخواست شما ثبت شد")).toBeTruthy());
    const post = global.fetch.mock.calls.find(([u]) => String(u).endsWith("/tickets"));
    expect(post[1].body.get("ticket_category_id")).toBe("7");
  });

  it("falls back to «another request» when the engine is down, and never blocks filing", async () => {
    mockApiFetch.mockRejectedValue(new Error("down"));
    render(<SupportNewRequest />);
    await fill("یک مشکل دیگر دارم");
    fireEvent.click(screen.getByRole("button", { name: "ثبت درخواست" }));
    await screen.findByText("درخواست شما ثبت شد");
    const post = global.fetch.mock.calls.find(([u]) => String(u).endsWith("/tickets"));
    expect(post[1].body.get("ticket_category_id")).toBe("44");
  });
});
