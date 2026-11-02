const EMPTY_BLOCK_STATUS = {
  is_blocked: false,
  blocked_by_me: false,
  blocked_by_other: false,
  is_permanent: false,
  expires_at: null,
  reason_code: null,
  reason_text: null,
  blocker_remote_id: null,
  block_id: null,
};

export function deriveBlockStatusFromEvent(event, viewerRemoteId) {
  const viewerId = Number(viewerRemoteId);
  if (!Number.isFinite(viewerId) || !event) return null;

  if (event.action === "unblocked") {
    return { ...EMPTY_BLOCK_STATUS };
  }

  if (event.action !== "blocked") return null;

  const blockerId = Number(event.blocker_remote_id);
  const blockedId = Number(event.blocked_remote_id);
  const block = event.block || {};
  const blockedByMe = viewerId === blockerId;
  const blockedByOther = viewerId === blockedId;

  if (!blockedByMe && !blockedByOther) return null;

  return {
    is_blocked: true,
    blocked_by_me: blockedByMe,
    blocked_by_other: blockedByOther,
    reason_code: block.reason_code ?? null,
    reason_text: block.reason_text ?? null,
    blocker_remote_id: blockerId,
    block_id: block.id ?? null,
    is_permanent: blockedByMe ? !!block.is_permanent : false,
    expires_at: blockedByMe && block.expires_at ? block.expires_at : null,
  };
}
