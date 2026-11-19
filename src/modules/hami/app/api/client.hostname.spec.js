jest.mock("../support/mode", () => ({ isSupportMode: jest.fn(() => false), SUPPORT_HOSTNAME: "support.paziresh24.com", SUPPORT_API_BASE: "https://support-back.example" }));

import { getApiUrl } from "./client";
import { isSupportMode } from "../support/mode";

afterEach(() => isSupportMode.mockReturnValue(false));

test("a hostname-scoped list asks as the old messenger site, wherever the messenger runs", () => {
  const url = getApiUrl("/tickets?page=1&per_page=50&hostname=www.paziresh24.com&archived=exclude");
  expect(url).toContain("hostname=hami.paziresh24.com");
  expect(url).not.toContain("www.paziresh24.com&");
  expect(url).toContain("page=1&per_page=50&");
  expect(url).toContain("&archived=exclude");
});

test("calls without a hostname are left alone", () => {
  expect(getApiUrl("/tickets/12")).not.toContain("hostname");
});

test("support keeps the support site", () => {
  isSupportMode.mockReturnValue(true);
  expect(getApiUrl("/tickets?hostname=www.paziresh24.com&page=1")).toContain("hostname=support.paziresh24.com");
});
