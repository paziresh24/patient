import { memo } from "react";

const VideoIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <rect x="2" y="5" width="14" height="14" rx="3" />
    <path d="M22 7.5l-6 4.5 6 4.5v-9z" />
  </svg>
));

export default VideoIcon;
