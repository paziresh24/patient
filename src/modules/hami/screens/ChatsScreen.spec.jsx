import { act, render, screen } from "@testing-library/react";

let mockPath = "/chats";

jest.mock("../app/router", () => {
  const actual = jest.requireActual("../app/router");
  return {
    ...actual,
    useLocation: () => ({ pathname: mockPath, search: "", hash: "" }),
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
const shellSeen = [];
// ChatPage records whether the tap's shell was already on screen when it started rendering
jest.mock("../app/components/ChatPage", () => () => {
  shellSeen.push(Boolean(document.querySelector('[aria-label="opening-shell"]')));
  return <div>chat page</div>;
});

import ChatsScreen from "./ChatsScreen";

beforeEach(() => {
  mockPath = "/chats";
});

test("a tap on a chat commits the shell first; the chat page mounts after, in the same layer", async () => {
  shellSeen.length = 0;
  const { rerender } = render(<ChatsScreen />);
  mockPath = "/chats/12";
  await act(async () => rerender(<ChatsScreen />));
  expect(shellSeen[0]).toBe(true);
  expect(screen.getByText("chat page")).toBeTruthy();
  expect(screen.queryByLabelText("opening-shell")).toBeNull();
  expect(screen.getByText("chat page").closest(".fixed")).toBeTruthy();
});

test("chat to chat keeps the mounted page, no shell in between", async () => {
  mockPath = "/chats/12";
  const { rerender } = render(<ChatsScreen />);
  shellSeen.length = 0;
  mockPath = "/chats/13";
  await act(async () => rerender(<ChatsScreen />));
  expect(shellSeen.every((seen) => seen === false)).toBe(true);
  expect(screen.getByText("chat page")).toBeTruthy();
});

test("back to the list never waits for the chat", async () => {
  mockPath = "/chats/12";
  const { rerender } = render(<ChatsScreen />);
  mockPath = "/chats";
  await act(async () => rerender(<ChatsScreen />));
  expect(screen.queryByText("chat page")).toBeNull();
  expect(screen.getByText("list")).toBeTruthy();
});
