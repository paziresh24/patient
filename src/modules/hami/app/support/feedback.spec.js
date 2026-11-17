import { findSupportFeedbackTarget } from "./SupportMessageFeedback";

jest.mock("../api/client", () => ({ apiFetch: jest.fn() }));
jest.mock("../utils/notifications", () => ({ showErrorToast: jest.fn(), showSuccessToast: jest.fn() }));

const NOW = new Date("2026-11-17T10:00:00Z").getTime();
const at = (min) => new Date(NOW - min * 60 * 1000).toISOString();
const owner = { view_reason: "owner" };

describe("which agent answer is rated", () => {
  const list = [
    { id: 1, owner: true, user: { remote_id: 5 }, created_at: at(100) },
    { id: 2, owner: false, user: { remote_id: 77 }, created_at: at(90) },
    { id: 3, owner: false, user: { remote_id: 77 }, created_at: at(88) }, // same group as 2
    { id: 4, system: "CLOSED", created_at: at(80) },
  ];
  it("the last agent message that opens a group", () => {
    expect(findSupportFeedbackTarget(owner, list, NOW)).toBe(2);
    expect(findSupportFeedbackTarget(owner, [...list, { id: 5, user: { remote_id: 77 }, created_at: at(10) }], NOW)).toBe(5);
  });
  it("nobody but the owner, nothing older than 15 days, nothing already rated for good", () => {
    expect(findSupportFeedbackTarget({ view_reason: "assignee" }, list, NOW)).toBeNull();
    expect(findSupportFeedbackTarget(owner, [{ id: 9, user: { remote_id: 77 }, created_at: at(16 * 24 * 60) }], NOW)).toBeNull();
    expect(findSupportFeedbackTarget(owner, [{ id: 9, user: { remote_id: 77 }, created_at: at(5), satisfaction: 1 }], NOW)).toBeNull();
    expect(findSupportFeedbackTarget(owner, [{ id: 9, user: { remote_id: 77 }, created_at: at(5), satisfaction: 1, can_change_feedback: true }], NOW)).toBe(9);
  });
});
