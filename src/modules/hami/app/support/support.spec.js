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
