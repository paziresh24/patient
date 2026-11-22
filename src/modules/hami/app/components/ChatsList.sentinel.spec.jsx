import { render } from "@testing-library/react";
import { createRef } from "react";
import ChatsList from "./ChatsList";

jest.mock("next/config", () => () => ({ publicRuntimeConfig: {}, serverRuntimeConfig: {} }));
jest.mock("next/router", () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), query: {}, asPath: "/_/chats/" }) }));

const ticket = { id: 1, title: "t", unread_count: 1, updated_at: new Date().toISOString(), owner: { remote_id: 2 }, assignee: { remote_id: 3 } };

describe("ChatsList next-page sentinel (as in hami-front)", () => {
  it("is not there when no row is shown: an empty unread tab does not page back through the history", () => {
    const sentinelRef = createRef();
    render(<ChatsList tickets={[]} loading={false} sentinelRef={sentinelRef} onSelectTicket={() => {}} />);
    expect(sentinelRef.current).toBeNull();
  });

  it("sits under the rows when there are some", () => {
    const sentinelRef = createRef();
    render(<ChatsList tickets={[ticket]} loading={false} sentinelRef={sentinelRef} onSelectTicket={() => {}} currentUserRemoteId={3} />);
    expect(sentinelRef.current).not.toBeNull();
  });
});
