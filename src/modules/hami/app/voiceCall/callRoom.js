/** Where the call room goes when the call is over: back to that chat (the notification link carries ?ticket=). */
export function chatPathAfterCall(ticketId) {
  const id = String(ticketId ?? "");
  return /^\d{1,12}$/.test(id) ? `/chats/${id}` : "/chats";
}
