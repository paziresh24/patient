/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SupportClosedSurvey, { findLatestAssigneeMessage, shouldShowClosedSurvey } from "./SupportClosedSurvey";
import { normalizeSupportTicket } from "./normalizeTicket";

const mockApiFetch = jest.fn();
jest.mock("../api/client", () => ({ apiFetch: (...a) => mockApiFetch(...a) }));

const closed = {
  id: 9,
  view_reason: "owner",
  ticket_status: 5,
  assignee: { remote_id: 77, full_name: "سارا" },
  contents: [
    { id: 1, user: { remote_id: 5 }, content: "سلام" },
    { id: 2, user: { remote_id: 77 }, content: "اولین پاسخ" },
    { id: 3, system: "CLOSED", user: { remote_id: 77 } },
    { id: 4, user: { remote_id: 77 }, content: "پاسخ نهایی" },
  ],
};

describe("who sees the survey", () => {
  it("only the owner of a request closed by an agent", () => {
    expect(shouldShowClosedSurvey(closed)).toBe(true);
    expect(shouldShowClosedSurvey({ ...closed, ticket_status: 3 })).toBe(false);
    expect(shouldShowClosedSurvey({ ...closed, view_reason: "assignee" })).toBe(false);
    expect(shouldShowClosedSurvey({ ...closed, assignee: null })).toBe(false);
    expect(shouldShowClosedSurvey(null)).toBe(false);
  });

  it("attaches the score to the agent's last real message", () => {
    expect(findLatestAssigneeMessage(closed).id).toBe(4);
    expect(findLatestAssigneeMessage({ ...closed, contents: [] })).toBe(null);
  });
});

describe("the survey card", () => {
  beforeEach(() => mockApiFetch.mockReset());

  it("sends the score and comment with the agent's last message, then shows the saved answer", async () => {
    mockApiFetch.mockResolvedValue({ ok: true, json: async () => ({}) });
    const onSaved = jest.fn();
    render(<SupportClosedSurvey ticket={closed} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole("button", { name: /عالی/ }));
    fireEvent.change(screen.getByLabelText("نظر شما (اختیاری)"), { target: { value: " ممنون " } });
    fireEvent.click(screen.getByRole("button", { name: "ثبت نظر" }));
    await waitFor(() => expect(mockApiFetch).toHaveBeenCalledTimes(1));
    const [path, init] = mockApiFetch.mock.calls[0];
    expect(path).toBe("/messages/4/feedback");
    expect(JSON.parse(init.body)).toEqual({ survey_score: 5, comment: "ممنون" });
    await waitFor(() => expect(screen.getByText(/ممنون از نظر شما/)).toBeTruthy());
    expect(onSaved).toHaveBeenCalled();
  });

  it("shows the server's message when saving fails and keeps the form", async () => {
    mockApiFetch.mockResolvedValue({ ok: false, json: async () => ({ message: "نشد" }) });
    render(<SupportClosedSurvey ticket={closed} />);
    fireEvent.click(screen.getByRole("button", { name: "خیلی بد" }));
    fireEvent.click(screen.getByRole("button", { name: "ثبت نظر" }));
    await waitFor(() => expect(screen.getByText("نشد")).toBeTruthy());
  });

  it("starts as the saved answer when the ticket already has one", () => {
    render(<SupportClosedSurvey ticket={{ ...closed, survey: { score: 4, comment: "خوب بود" } }} />);
    expect(screen.getByText("خوب بود")).toBeTruthy();
    expect(screen.getByRole("button", { name: "ویرایش" })).toBeTruthy();
  });
});

describe("support ticket rows", () => {
  it("gets an unread counter and a preview from the support list's own fields", () => {
    window.history.pushState({}, "", "/_/support/chats/");
    const t = normalizeSupportTicket({ id: 1, seen: false, first_message_content: "متن اول" });
    expect(t.unread_count).toBe(1);
    expect(t.last_message_content).toBe("متن اول");
    expect(normalizeSupportTicket({ id: 2, seen: true }).unread_count).toBe(0);
    window.history.pushState({}, "", "/_/chats/");
    const hami = { id: 3, seen: false };
    expect(normalizeSupportTicket(hami)).toBe(hami); // Hami's tickets are left alone
  });
});
