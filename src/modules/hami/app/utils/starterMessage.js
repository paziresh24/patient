export function buildStarterMessageContent(displayName) {
  const name = String(displayName || "کاربر").trim() || "کاربر";
  return `سلام\nمن ${name} هستم و می‌خواهم با هم گفت‌وگو کنیم.`;
}
