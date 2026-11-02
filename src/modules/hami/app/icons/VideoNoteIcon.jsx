import { memo } from "react";

// round video message (Telegram's video note): a circle with a small camera
const VideoNoteIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <circle cx="12" cy="12" r="9.25" />
    <rect x="7.5" y="9.5" width="6.5" height="5" rx="1.2" />
    <path d="m14 11.2 2.5-1.4v4.4L14 12.8" />
  </svg>
));

export default VideoNoteIcon;
