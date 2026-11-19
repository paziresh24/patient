import { act, renderHook } from "@testing-library/react";

jest.mock("next/router", () => {
  const router = {
    router: {},
    asPath: "/_/chats/",
    push: jest.fn(),
    replace: jest.fn(),
    beforePopState: jest.fn(),
    events: { on: jest.fn() },
  };
  return { __esModule: true, default: router, useRouter: () => router };
});
jest.mock("next/link", () => () => null);

import { navigateTo, useLocation } from "./router";

const mockRouter = jest.requireMock("next/router").default;

const popTo = (state, url) => {
  window.history.replaceState(state, "", url);
  window.dispatchEvent(new PopStateEvent("popstate", { state }));
};

beforeEach(() => {
  mockRouter.asPath = "/_/chats/";
  mockRouter.push.mockClear();
  mockRouter.replace.mockClear();
  window.history.replaceState({ __N: true, as: "/_/chats/" }, "", "/_/chats/");
});

test("a chat opened from the list is our own history entry, not a Next route change", () => {
  const { result } = renderHook(() => useLocation());
  act(() => navigateTo("/chats/12"));
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(window.location.pathname).toBe("/_/chats/12/");
  expect(window.history.state).toMatchObject({ __p24chat: 1 });
  expect(result.current.pathname).toBe("/chats/12");
  // Next must skip Back onto the list's own entry (same as its route)
  const guard = mockRouter.beforePopState.mock.calls.at(-1)[0];
  expect(guard({ as: "/_/chats/" })).toBe(false);
  expect(guard({ as: "/_/profile/" })).toBe(true);

  // Back: onto the list's entry
  act(() => popTo({ __N: true, as: "/_/chats/" }, "/_/chats/"));
  expect(result.current.pathname).toBe("/chats");
  // Forward: onto the chat's entry again
  act(() => popTo({ __p24chat: 1, href: "/_/chats/12/" }, "/_/chats/12/"));
  expect(result.current.pathname).toBe("/chats/12");
});

test("from the chat, other messenger screens still go through Next", () => {
  const { result } = renderHook(() => useLocation());
  act(() => navigateTo("/chats/12"));
  act(() => navigateTo("/chats/settings/auto-reply"));
  expect(mockRouter.push).toHaveBeenCalledWith("/_/chats/settings/auto-reply/", undefined, { scroll: false, shallow: true });
  expect(result.current.pathname).toBe("/chats/12"); // until Next's route lands
});

test("leaving the chat for the list with replace swaps our entry back, Next untouched", () => {
  const { result } = renderHook(() => useLocation());
  act(() => navigateTo("/chats/12"));
  act(() => navigateTo("/chats", { replace: true }));
  expect(mockRouter.replace).not.toHaveBeenCalled();
  expect(window.location.pathname).toBe("/_/chats/");
  expect(window.history.state).toMatchObject({ __N: true });
  expect(result.current.pathname).toBe("/chats");
});

test("a chat Next already shows (opened from a link) keeps the ordinary route", () => {
  mockRouter.asPath = "/_/chats/12/";
  window.history.replaceState({ __N: true, as: "/_/chats/12/" }, "", "/_/chats/12/");
  act(() => navigateTo("/chats/13"));
  expect(mockRouter.push).toHaveBeenCalled();
});

test("Back onto a chat entry from another Next page brings the chat back as a route", () => {
  act(() => navigateTo("/chats/12"));
  mockRouter.asPath = "/_/chat-profile/7/";
  act(() => popTo({ __p24chat: 1, href: "/_/chats/12/" }, "/_/chats/12/"));
  expect(mockRouter.replace).toHaveBeenCalledWith("/_/chats/12/", undefined, { scroll: false });
});
