import { pageFrontier, withinFrontier } from "./listFrontier";

const at = (id, iso, extra = {}) => ({ id, updated_at: iso, ...extra });

describe("pageFrontier / withinFrontier (the server does not page by updated_at)", () => {
  const page3 = [
    at(1, "2026-11-18T11:10:00Z"),
    at(2, "2026-11-18T08:35:00Z"),
    at(3, "2026-11-17T15:24:00Z"),
    at(4, "2026-10-26T19:23:00Z"), // «نسخه‌یار»: old, but sent in this page
    at(5, "2026-11-17T13:22:00Z"),
  ];

  it("does not let one stray old row drag the frontier back", () => {
    expect(new Date(pageFrontier(page3)).toISOString()).toBe("2026-11-17T13:22:00.000Z");
  });

  it("holds back a row older than the frontier until the list reaches its date", () => {
    const shown = withinFrontier(page3, pageFrontier(page3)).map((t) => t.id);
    expect(shown).toEqual([1, 2, 3, 5]);
  });

  it("keeps pinned chats, and everything when the list is complete", () => {
    const list = [...page3, at(9, "2026-07-09T08:58:00Z", { is_pinned: true })];
    expect(withinFrontier(list, pageFrontier(page3)).map((t) => t.id)).toContain(9);
    expect(withinFrontier(list, null)).toHaveLength(6);
  });

  it("has no frontier for an empty page", () => {
    expect(pageFrontier([])).toBeNull();
  });
});
