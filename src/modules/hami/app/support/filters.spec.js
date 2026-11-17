import { applySupportFilters, countSupportFilters, EMPTY_SUPPORT_FILTERS } from "./supportFilters";

describe("support list filters", () => {
  it("names the query as the support site does", () => {
    const now = new Date("2026-11-17T10:00:00Z").getTime();
    const p = applySupportFilters(new URLSearchParams(), { keyword: " نوبت ", statuses: [0, 5], period: "7" }, now);
    expect(p.get("keyword")).toBe("نوبت");
    expect(p.get("ticket_statuses")).toBe("0,5");
    expect(Number(p.get("to_date"))).toBe(Math.floor(now / 1000));
    expect(Number(p.get("from_date"))).toBeLessThan(Math.floor(now / 1000) - 6 * 86400);
  });
  it("adds nothing without filters, and counts what is set", () => {
    expect(applySupportFilters(new URLSearchParams(), EMPTY_SUPPORT_FILTERS).toString()).toBe("");
    expect(countSupportFilters({ keyword: "x", statuses: [1], period: null })).toBe(2);
  });
});
