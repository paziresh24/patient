/**
 * Text written offline waits on the device and goes out by itself when the connection is back (new app).
 */
jest.mock("../api/client", () => ({ getApiUrl: (p) => `https://hami.test${p}` }));
jest.mock("../api/attachments", () => ({
  uploadFilesToS3: jest.fn(),
  UploadAbortedError: class UploadAbortedError extends Error {},
  mapAttachmentApiError: () => null,
}));
jest.mock("./ticketListUpdate", () => ({ publishLocalTicketListPatch: jest.fn() }));
jest.mock("./notifications", () => ({ showErrorToast: jest.fn() }));
jest.mock("../support/mode", () => ({ isSupportMode: () => false }));
jest.mock("../support/multipartReply", () => ({ postTicketMultipart: jest.fn() }));
jest.mock("./pendingSendStore", () => ({
  canPersistPendingSends: () => false,
  deletePendingSend: jest.fn(async () => undefined),
  getPendingSend: jest.fn(async () => null),
  listPendingSends: jest.fn(async () => []),
  listPendingSendsForTicket: jest.fn(async () => []),
  putPendingSend: jest.fn(async () => undefined),
}));

const setOnline = (value) => Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => value });
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("pendingSendQueue — offline text", () => {
  let queue;
  let notifications;
  beforeEach(() => {
    jest.resetModules();
    queue = require("./pendingSendQueue");
    notifications = require("./notifications");
    global.fetch = jest.fn(async () => ({ ok: true, json: async () => ({}) }));
  });
  afterEach(() => setOnline(true));

  it("keeps the message while offline and sends it when the connection is back", async () => {
    setOnline(false);
    queue.bootstrapPendingSendQueue();
    const { done, job } = await queue.enqueueTextSend({ id: "c1", ticketId: 42, content: "سلام", senderRemoteId: 7 });
    await flush();
    expect(job.status).toBe("queued");
    expect(global.fetch).not.toHaveBeenCalled();

    setOnline(true);
    window.dispatchEvent(new Event("online"));
    await expect(done).resolves.toBe("sent");
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe("https://hami.test/tickets/42");
    expect(JSON.parse(init.body)).toEqual({ content: "سلام" });
  });

  it("a send that finds no network goes back to waiting — no failure, no error toast", async () => {
    setOnline(true);
    global.fetch = jest.fn(async () => {
      setOnline(false);
      throw new TypeError("Failed to fetch");
    });
    const events = [];
    queue.subscribePendingSends((e) => events.push(e));
    let settled = false;
    const { done } = await queue.enqueueTextSend({ id: "c2", ticketId: 5, content: "متن" });
    done.then(() => (settled = true));
    for (let i = 0; i < 5; i += 1) await flush();
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(events.some((e) => e.type === "failed")).toBe(false);
    expect(events.some((e) => e.type === "status" && e.status === "queued")).toBe(true);
    expect(notifications.showErrorToast).not.toHaveBeenCalled();
    expect(settled).toBe(false);
  });

  it("rejects an empty text", async () => {
    await expect(queue.enqueueTextSend({ id: "c3", ticketId: 1, content: "   " })).rejects.toThrow();
  });
});
