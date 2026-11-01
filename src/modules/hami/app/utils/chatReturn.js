/**
 * The chat's back arrow is a real back when the list opened the chat, so the list comes back as it
 * was (the archive included) and the phone's back does not return to the chat. A chat opened from
 * a link has nothing behind it: the arrow then replaces it with the list.
 */
let openedFromList = false;

export function noteChatOpenedFromList() {
  openedFromList = true;
}

export function leaveChat(navigate) {
  if (openedFromList) {
    openedFromList = false;
    navigate(-1);
  } else {
    navigate("/chats", { replace: true });
  }
}
