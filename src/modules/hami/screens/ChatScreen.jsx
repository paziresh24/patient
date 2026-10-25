// Client-only screen of the messenger (its modules read window on import); loaded by its Next page.
import ChatsShell from "../app/components/ChatsShell";
import ChatPage from "../app/components/ChatPage";

export default function ChatScreen() {
  return (
    <ChatsShell>
      <ChatPage />
    </ChatsShell>
  );
}
