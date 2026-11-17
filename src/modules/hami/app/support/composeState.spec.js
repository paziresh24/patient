import { supportComposeNotice, SUPPORT_NOTICE } from "./composeState";

const NOW = new Date("2026-11-17T10:00:00Z").getTime();
const day = 24 * 60 * 60 * 1000;
const owner = { view_reason: "owner", ticket_status: 5 };

describe("what replaces the message bar", () => {
  it("keeps the bar on open requests and on recently closed ones", () => {
    expect(supportComposeNotice({ view_reason: "owner", ticket_status: 2 }, NOW)).toBeNull();
    expect(supportComposeNotice({ ...owner, status_changed_at: new Date(NOW - 2 * day).toISOString() }, NOW)).toBeNull();
    expect(supportComposeNotice(null, NOW)).toBeNull();
  });
  it("tells a viewer they cannot write", () => {
    expect(supportComposeNotice({ is_viewer: true, view_reason: "viewer" }, NOW)).toBe(SUPPORT_NOTICE.viewer);
  });
  it("says a request that cannot be reopened cannot be reopened", () => {
    expect(supportComposeNotice({ ...owner, can_open: false }, NOW)).toBe(SUPPORT_NOTICE.cannotReopen);
  });
  it("calls a request closed more than five days ago old", () => {
    expect(supportComposeNotice({ ...owner, status_changed_at: new Date(NOW - 6 * day).toISOString() }, NOW)).toBe(SUPPORT_NOTICE.oldClosed);
  });
});
