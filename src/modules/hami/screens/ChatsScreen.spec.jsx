import { act, render, screen } from "@testing-library/react";

let mockPath = "/chats";
let mockPending = null;

jest.mock("../app/router", () => {
  const actual = jest.requireActual("../app/router");
  return {
    ...actual,
    useLocation: () => ({ pathname: mockPath, search: "", hash: "" }),
    usePendingPath: () => mockPending,
    Navigate: () => null,
  };
});
jest.mock("../app/components/ChatsShell", () => ({ children }) => <div>{children}</div>);
jest.mock("../app/components/ChatsListPage", () => () => <div>list</div>);
jest.mock("../app/components/SiteSettingsRedirect", () => () => null);
jest.mock("../app/hooks/useMediaQuery", () => ({ useDesktopSplitLayout: () => false }));
jest.mock("../app/support/mode", () => ({ isSupportMode: () => false }));
jest.mock("@/modules/doctorHome/components/chatsNotificationsSheet", () => ({ ChatsNotificationsSheet: () => null }));
jest.mock("../components/nativeChatsSkeleton", () => ({
  NativeChatsSkeleton: () => <div aria-label="opening-shell" />,
}));
jest.mock("../app/components/ChatPage", () => () => <div>chat page</div>);

import ChatsScreen from "./ChatsScreen";

beforeEach(() => {
  mockPath = "/chats";
  mockPending = null;
});

test("a tap on a chat paints the shell before Next renders the route; the chat page replaces it", async () => {
  const { rerender } = render(<ChatsScreen />);
  // the tap: the navigation's target is known at once, the route itself is not rendered yet
  mockPending = "/chats/12";
  await act(async () => rerender(<ChatsScreen />));
  expect(screen.getByLabelText("opening-shell")).toBeTruthy();
  expect(screen.queryByText("chat page")).toBeNull();
  const layer = screen.getByLabelText("opening-shell").closest(".fixed");
  // Next's transition lands
  mockPath = "/chats/12";
  await act(async () => rerender(<ChatsScreen />));
  expect(screen.getByText("chat page")).toBeTruthy();
  expect(screen.queryByLabelText("opening-shell")).toBeNull();
  // the same layer: its push animation is not restarted when the real chat lands
  expect(screen.getByText("chat page").closest(".fixed")).toBe(layer);
});

test("chat to chat keeps the mounted page, no shell in between", async () => {
  mockPath = "/chats/12";
  const { rerender } = render(<ChatsScreen />);
  mockPending = "/chats/13";
  await act(async () => rerender(<ChatsScreen />));
  expect(screen.queryByLabelText("opening-shell")).toBeNull();
  expect(screen.getByText("chat page")).toBeTruthy();
});

test("a navigation to a settings screen or back to the list shows no chat shell", async () => {
  const { rerender } = render(<ChatsScreen />);
  mockPending = "/chats/settings/auto-reply";
  await act(async () => rerender(<ChatsScreen />));
  expect(screen.queryByLabelText("opening-shell")).toBeNull();
  mockPending = "/chats";
  await act(async () => rerender(<ChatsScreen />));
  expect(screen.queryByLabelText("opening-shell")).toBeNull();
  expect(screen.getByText("list")).toBeTruthy();
});
