/**
 * Shared look of every full-screen call stage: ringing in the app, the room behind «answer» and the in-call screen.
 * Same gradient, name, status line, avatar and round buttons everywhere, so the call feels like one screen
 * (NativeRingingScreen keeps its own markup because it must stay standalone, but uses the same numbers).
 */
import { useState } from "react";
import { safeAvatarUrl } from "./callAvatar";
import "./voiceCall.css";

export function CallAvatar({ name, photo, pulse }) {
  const [broken, setBroken] = useState(false);
  const src = !broken ? safeAvatarUrl(photo) : "";
  const initial = String(name || "").replace(/^دکتر\s+/, "").charAt(0);
  return (
    <div className={`vc-avatar-wrap${pulse ? " vc-avatar-wrap--pulse" : ""}`} aria-hidden>
      <span className="vc-avatar-pulse" />
      <span className="vc-avatar-pulse" />
      <span className="vc-avatar-pulse" />
      <div className="vc-avatar">{src ? <img src={src} alt="" onError={() => setBroken(true)} /> : initial}</div>
    </div>
  );
}

export default function CallScreenShell({
  kind,
  name,
  status,
  photo,
  pulse = false,
  top = null,
  headExtra = null,
  middle = null,
  footnote = null,
  video = false,
  label,
  children,
}) {
  return (
    <div className={`vc-screen${video ? " vc-screen--video" : ""}`} role="dialog" aria-modal="true" aria-label={label}>
      {top}
      <div className="vc-screen__head">
        {kind ? <p className="vc-screen__kind">{kind}</p> : null}
        <p className="vc-screen__name">{name}</p>
        <p className="vc-screen__status" role="status" aria-live="polite">
          {status}
        </p>
        {headExtra}
      </div>
      <CallAvatar name={name} photo={photo} pulse={pulse} />
      {middle}
      <div className="vc-screen__spacer" />
      {children}
      {footnote ? <p className="vc-screen__consent">{footnote}</p> : null}
    </div>
  );
}
