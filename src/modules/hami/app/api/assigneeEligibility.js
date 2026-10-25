/**
 * Assignee eligibility (assignee on at least one ticket), independent of stories.
 */

import { apiFetch } from "./client";
import { toUserMessage } from "../utils/userMessage";

let eligibilityPromise = null;

/** One request per page: the header and the tags panel both ask on every chat open. */
export function getAssigneeEligibility() {
  if (!eligibilityPromise) {
    eligibilityPromise = loadAssigneeEligibility().catch((err) => {
      eligibilityPromise = null;
      throw err;
    });
  }
  return eligibilityPromise;
}

async function loadAssigneeEligibility() {
  const res = await apiFetch("/assignee-eligibility");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(toUserMessage(data?.message, "خطا در بررسی دسترسی"));
  }
  return { eligible: data?.data?.eligible === true };
}
