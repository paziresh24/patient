/**
 * Assignee eligibility (assignee on at least one ticket), independent of stories.
 */

import { apiFetch } from "./client";
import { toUserMessage } from "../utils/userMessage";

export async function getAssigneeEligibility() {
  const res = await apiFetch("/assignee-eligibility");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(toUserMessage(data?.message, "خطا در بررسی دسترسی"));
  }
  return { eligible: data?.data?.eligible === true };
}
