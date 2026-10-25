// Client-only screen of the messenger (its modules read window on import); loaded by its Next page.
import ChatsShell from "../app/components/ChatsShell";
import ChatsListPage from "../app/components/ChatsListPage";

export default function ChatsListScreen() {
  return (
    <ChatsShell>
      <ChatsListPage />
    </ChatsShell>
  );
}
