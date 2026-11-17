/** @jest-environment jsdom */
import { fromBrowserPath, toBrowserPath } from "../utils/hamiPaths";
import { getApiUrl } from "../api/client";
import { isSupportMode, isSupportPath, SUPPORT_API_BASE } from "./mode";
import { postTicketMultipart } from "./multipartReply";

const goTo = (path) => window.history.pushState({}, "", path);

afterEach(() => goTo("/"));

describe("support mode follows the browser path", () => {
  it("is on only under /_/support", () => {
    goTo("/_/chats/12/");
    expect(isSupportMode()).toBe(false);
    goTo("/_/support/chats/12/");
    expect(isSupportMode()).toBe(true);
    expect(isSupportPath("/_/supporter")).toBe(false);
  });

  it("maps router paths to the mount of the current mode and back", () => {
    goTo("/_/chats/");
    expect(toBrowserPath("/chats/12")).toBe("/_/chats/12");
    expect(fromBrowserPath("/_/chats/12")).toBe("/chats/12");
    goTo("/_/support/chats/");
    expect(toBrowserPath("/chats/12")).toBe("/_/support/chats/12");
    expect(fromBrowserPath("/_/support/chats/12")).toBe("/chats/12");
    expect(fromBrowserPath("/_/support")).toBe("/");
  });
});

describe("getApiUrl", () => {
  it("keeps Hami's backend outside support", () => {
    goTo("/_/chats/");
    expect(getApiUrl("/tickets/5")).toContain("hami-back");
  });

  it("goes to the support services on support pages and scopes the ticket list by site", () => {
    goTo("/_/support/chats/");
    expect(getApiUrl("/tickets/5")).toBe(`${SUPPORT_API_BASE}/tickets/5`);
    expect(getApiUrl("/tickets?page=1")).toBe(`${SUPPORT_API_BASE}/tickets?page=1&hostname=support.paziresh24.com`);
    expect(getApiUrl("/tickets")).toBe(`${SUPPORT_API_BASE}/tickets?hostname=support.paziresh24.com`);
    // the list code adds the site it runs on: support always asks as the support site
    expect(getApiUrl("/tickets?page=1&hostname=www.paziresh24.com&archived=exclude")).toBe(
      `${SUPPORT_API_BASE}/tickets?page=1&archived=exclude&hostname=support.paziresh24.com`
    );
  });
});

describe("postTicketMultipart", () => {
  let xhr;
  beforeEach(() => {
    xhr = {
      upload: {},
      open: jest.fn(),
      send: jest.fn(),
      abort: jest.fn(function () {
        this.onabort();
      }),
    };
    window.XMLHttpRequest = jest.fn(() => xhr);
  });

  it("sends the text and every file in one request", async () => {
    const file = new File(["a"], "a.png", { type: "image/png" });
    const progress = jest.fn();
    const p = postTicketMultipart("https://x/tickets/9", { content: "hi", quotedMessageId: 4, files: [file] }, { onProgress: progress });
    const form = xhr.send.mock.calls[0][0];
    expect(xhr.open).toHaveBeenCalledWith("POST", "https://x/tickets/9");
    expect(xhr.withCredentials).toBe(true);
    expect(form.get("content")).toBe("hi");
    expect(form.get("quoted_message_id")).toBe("4");
    expect(form.getAll("attachments[]")).toHaveLength(1);
    xhr.status = 200;
    xhr.responseText = '{"status":"UPDATED"}';
    xhr.onload();
    const res = await p;
    expect(res.ok).toBe(true);
    expect(await res.json()).toEqual({ status: "UPDATED" });
    expect(progress).toHaveBeenLastCalledWith(100);
  });

  it("reports a refused request as not ok, with the server's message", async () => {
    const p = postTicketMultipart("https://x/tickets/9", { content: "hi" });
    xhr.status = 400;
    xhr.responseText = '{"message":"too many"}';
    xhr.onload();
    const res = await p;
    expect(res.ok).toBe(false);
    expect((await res.json()).message).toBe("too many");
  });

  it("aborts with the same error the S3 upload gives", async () => {
    const ctrl = new AbortController();
    const p = postTicketMultipart("https://x/tickets/9", { content: "hi" }, { signal: ctrl.signal });
    ctrl.abort();
    await expect(p).rejects.toMatchObject({ name: "UploadAbortedError" });
  });
});

describe("what support serves", () => {
  const { isServedBySupport, canUse, SUPPORT_CAPABILITIES } = require("./capabilities");

  it("serves the ticket calls a person needs", () => {
    expect(isServedBySupport("GET", "/tickets")).toBe(true);
    expect(isServedBySupport("POST", "/tickets")).toBe(true);
    expect(isServedBySupport("POST", "/tickets/triage")).toBe(true);
    expect(isServedBySupport("GET", "/tickets/12")).toBe(true);
    expect(isServedBySupport("POST", "/tickets/12/")).toBe(true);
    expect(isServedBySupport("PUT", "/messages/7")).toBe(true);
    // pinning a request in the list is support's own (POST pins, DELETE unpins)
    expect(isServedBySupport("POST", "/tickets/12/pin")).toBe(true);
    expect(isServedBySupport("DELETE", "/tickets/12/pin")).toBe(true);
  });

  it("does not serve what only Hami has", () => {
    expect(isServedBySupport("GET", "/stories")).toBe(false);
    expect(isServedBySupport("POST", "/attachments/presign")).toBe(false);
    expect(isServedBySupport("PUT", "/tickets/12/pinned-message")).toBe(false);
    expect(isServedBySupport("GET", "/announcements")).toBe(false);
    expect(isServedBySupport("DELETE", "/tickets")).toBe(false);
  });

  it("keeps every Hami feature on Hami pages and switches the Hami-only ones off on support pages", () => {
    goTo("/_/chats/");
    expect(canUse("stories")).toBe(true);
    expect(canUse("voiceCalls")).toBe(true);
    goTo("/_/support/chats/");
    expect(canUse("tickets")).toBe(true);
    expect(canUse("voiceCalls")).toBe(false);
    expect(canUse("somethingNew")).toBe(false);
    // the row menu's Hami-only actions and the search are off
    for (const f of ["search", "markSeen", "archive", "bulkSelect", "ticketClose", "ticketDelete", "assistantDrawer"]) expect(canUse(f)).toBe(false);
    expect(SUPPORT_CAPABILITIES.realtimeSocket).toBe(false);
  });
});

describe("the messenger's fetch on support pages", () => {
  it("answers an unserved call with a 404 and never sends it", async () => {
    // jsdom has no fetch Response: a small stand-in with the part the messenger reads
    window.Response = global.Response = class {
      constructor(body, init = {}) {
        this.body = body;
        this.status = init.status ?? 200;
      }
      json() {
        return Promise.resolve(JSON.parse(this.body));
      }
    };
    const sent = jest.fn(() => Promise.resolve(new Response("{}", { status: 200 })));
    window.fetch = sent;
    jest.resetModules();
    goTo("/_/support/chats/");
    require("../api/client"); // installs the interceptor around window.fetch
    const res = await window.fetch(`${SUPPORT_API_BASE}/stories`, { credentials: "include" });
    expect(res.status).toBe(404);
    expect((await res.json()).status).toBe("UNSUPPORTED");
    expect(sent).not.toHaveBeenCalled();
    await window.fetch(`${SUPPORT_API_BASE}/tickets/5`);
    expect(sent).toHaveBeenCalledTimes(1);
  });
});

describe("support row title", () => {
  it("prefers the title written from the request's text", () => {
    window.history.pushState({}, "", "/_/support/chats/");
    jest.doMock("next/config", () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
    const { getTicketListRowParts } = require("../components/ChatsList");
    expect(getTicketListRowParts({ id: 1, title: "درخواست پشتیبانی", ai_title: "بازنگشتن وجه نوبت لغوشده" }).conversationTitle).toBe("بازنگشتن وجه نوبت لغوشده");
    expect(getTicketListRowParts({ id: 2, title: "درخواست پشتیبانی", ai_title: null }).conversationTitle).toBe("درخواست پشتیبانی");
  });
});
