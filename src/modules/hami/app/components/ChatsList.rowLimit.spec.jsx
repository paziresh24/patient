import { act, render } from "@testing-library/react";
import { createRef } from "react";
import ChatsList, { ROWS_FIRST_RENDER, ROWS_RENDER_STEP } from "./ChatsList";

jest.mock("next/config", () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock("next/router", () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), query: {}, asPath: "/_/chats/" }) }));

const makeTickets = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    title: `t${i + 1}`,
    unread_count: 0,
    last_message_content: `پیام ${i + 1}`,
    updated_at: new Date(Date.now() - i * 60000).toISOString(),
    owner: { remote_id: 2 },
    assignee: { remote_id: 3 },
  }));

const rows = (c) => c.querySelectorAll("[data-chat-row]").length;

let observers = [];
beforeEach(() => {
  observers = [];
  sessionStorage.clear();
  global.IntersectionObserver = class {
    constructor(cb) {
      this.cb = cb;
      observers.push(this);
    }
    observe(el) {
      this.el = el;
    }
    disconnect() {
      this.gone = true;
    }
  };
});

describe("ChatsList draws a long list in steps (thousands of chats froze the page)", () => {
  it("draws only the first rows of a long list and marks the rest pending", () => {
    const listRef = createRef();
    const { container } = render(
      <ChatsList tickets={makeTickets(2327)} listRef={listRef} sentinelRef={createRef()} onSelectTicket={() => {}} currentUserRemoteId={3} />
    );
    expect(rows(container)).toBe(ROWS_FIRST_RENDER);
    expect(listRef.current.hasAttribute("data-rows-pending")).toBe(true);
  });

  it("draws the next step when the end of the drawn rows comes near", () => {
    const { container } = render(
      <ChatsList tickets={makeTickets(500)} listRef={createRef()} onSelectTicket={() => {}} currentUserRemoteId={3} />
    );
    const live = observers.filter((o) => !o.gone && o.el?.hasAttribute("data-rows-grow"));
    act(() => live[live.length - 1].cb([{ isIntersecting: true }]));
    expect(rows(container)).toBe(ROWS_FIRST_RENDER + ROWS_RENDER_STEP);
  });

  it("draws a short list whole, with nothing pending", () => {
    const listRef = createRef();
    const { container } = render(
      <ChatsList tickets={makeTickets(15)} listRef={listRef} onSelectTicket={() => {}} currentUserRemoteId={3} />
    );
    expect(rows(container)).toBe(15);
    expect(listRef.current.hasAttribute("data-rows-pending")).toBe(false);
  });

  it("reaches the row the user was reading before opening a chat", () => {
    sessionStorage.setItem("hami_tickets_list_scroll_v2", JSON.stringify({ ticketId: "300", offset: 0 }));
    const { container } = render(
      <ChatsList tickets={makeTickets(1000)} listRef={createRef()} onSelectTicket={() => {}} currentUserRemoteId={3} />
    );
    expect(container.querySelector('[data-ticket-row-id="300"]')).not.toBeNull();
  });

  it("starts again from the first rows when the list changes (another tab)", () => {
    const tickets = makeTickets(500);
    const props = { tickets, listRef: createRef(), onSelectTicket: () => {}, currentUserRemoteId: 3 };
    const { container, rerender } = render(<ChatsList {...props} rowsResetKey="unread|main" />);
    const live = observers.filter((o) => !o.gone && o.el?.hasAttribute("data-rows-grow"));
    act(() => live[live.length - 1].cb([{ isIntersecting: true }]));
    expect(rows(container)).toBe(ROWS_FIRST_RENDER + ROWS_RENDER_STEP);
    rerender(<ChatsList {...props} rowsResetKey="all|main" />);
    expect(rows(container)).toBe(ROWS_FIRST_RENDER);
  });
});
