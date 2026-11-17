/** @jest-environment jsdom */
jest.mock("../api/client", () => ({ getApiUrl: (p) => p }));
jest.mock("../utils/notifications", () => ({ showErrorToast: jest.fn(), showSuccessToast: jest.fn() }));
import { shouldShowSupportActions, shouldShowChangeAssignee } from "./SupportActionBar";
import { canUse } from "./capabilities";

describe("support action bar", () => {
  const open = { id: 1, view_reason: "owner", ticket_status: 2, ticket_category: { id: 5 } };

  it("shows for the owner of an open request only", () => {
    expect(shouldShowSupportActions(open)).toBe(true);
    expect(shouldShowSupportActions({ ...open, ticket_status: 5 })).toBe(false);
    expect(shouldShowSupportActions({ ...open, view_reason: "assignee" })).toBe(false);
    expect(shouldShowSupportActions(null)).toBe(false);
  });

  it("offers a change of agent unless the queue has one fixed agent", () => {
    expect(shouldShowChangeAssignee(open)).toBe(true);
    expect(shouldShowChangeAssignee({ ...open, ticket_category: { id: 14 } })).toBe(false);
    expect(shouldShowChangeAssignee({ ...open, ticket_category: { id: 14 }, can_change_assignee: true })).toBe(true);
    expect(shouldShowChangeAssignee({ ...open, can_change_assignee: false })).toBe(false);
  });

  it("has no quick replies on a support page", () => {
    window.history.pushState({}, "", "/_/support/chats/");
    expect(canUse("quickReplies")).toBe(false);
  });
});
