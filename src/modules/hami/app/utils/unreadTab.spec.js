import { countUnreadMessages, unreadMessagesComplete, keepLoadedPages, unreadTabComplete } from "./unreadTab";

const read = { unread_count: 0 };
const unread = { unread_count: 2 };

test("the unread tab stops paging once the server's unread chats are all loaded", () => {
  expect(unreadTabComplete("unread", false, { total: 0, loaded: 0 }, [read, read])).toBe(true); // nothing unread: empty state, no paging
  expect(unreadTabComplete("unread", false, { total: 2, loaded: 1 }, [unread, read, { marked_unread: true }])).toBe(true);
  expect(unreadTabComplete("unread", false, { total: 3, loaded: 1 }, [unread, read])).toBe(false); // more to find below
});

test("the all tab, the archive and a list without the server's count page as before", () => {
  expect(unreadTabComplete("all", false, { total: 0, loaded: 0 }, [read])).toBe(false);
  expect(unreadTabComplete("unread", true, { total: 0, loaded: 0 }, [read])).toBe(false);
  expect(unreadTabComplete("unread", false, null, [read])).toBe(false);
});

describe("keepLoadedPages", () => {
  it("replaces pages restored from the device's saved list (old closed chats do not linger)", () => {
    expect(keepLoadedPages({ isFirstPage: true, more: true, page: 10, restoredFromDevice: true })).toBe(false);
  });
  it("keeps pages this visit fetched", () => {
    expect(keepLoadedPages({ isFirstPage: true, more: true, page: 3, restoredFromDevice: false })).toBe(true);
  });
  it("nothing to keep on page 1 or a last page", () => {
    expect(keepLoadedPages({ isFirstPage: true, more: true, page: 1, restoredFromDevice: false })).toBe(false);
    expect(keepLoadedPages({ isFirstPage: true, more: false, page: 4, restoredFromDevice: false })).toBe(false);
  });
});

describe("unreadMessagesComplete (the list always answers «one more page»)", () => {
  const rows = [{ unread_count: 3 }, { unread_count: 0 }, { unread_count: "1" }, { marked_unread: true }];
  it("counts the unread messages of the loaded rows", () => {
    expect(countUnreadMessages(rows)).toBe(4);
  });
  it("is done once the loaded rows hold every unread message the server counts", () => {
    expect(unreadMessagesComplete("unread", false, 4, rows)).toBe(true);
    expect(unreadMessagesComplete("unread", false, 2, rows)).toBe(true);
    expect(unreadMessagesComplete("unread", false, 0, [])).toBe(true);
  });
  it("keeps paging while unread messages are still missing", () => {
    expect(unreadMessagesComplete("unread", false, 5, rows)).toBe(false);
  });
  it("says nothing while the count is unknown, on «همه» or in the archive", () => {
    expect(unreadMessagesComplete("unread", false, undefined, rows)).toBe(false);
    expect(unreadMessagesComplete("unread", false, null, rows)).toBe(false);
    expect(unreadMessagesComplete("all", false, 0, rows)).toBe(false);
    expect(unreadMessagesComplete("unread", true, 0, rows)).toBe(false);
  });
});
