/** Avatars only come from the Paziresh24 picture host; anything else falls back to the initial. */
export function safeAvatarUrl(url) {
  try {
    const u = new URL(String(url || ""));
    return u.protocol === "https:" && u.hostname === "pic.paziresh24.com" ? u.toString() : "";
  } catch {
    return "";
  }
}

export function avatarUrlForUser(userId) {
  const id = String(userId ?? "");
  return /^\d{1,12}$/.test(id) ? `https://pic.paziresh24.com/api/image/${id}?p=thumb` : "";
}
