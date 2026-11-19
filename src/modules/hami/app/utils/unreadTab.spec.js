import { unreadTabComplete } from "./unreadTab";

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
