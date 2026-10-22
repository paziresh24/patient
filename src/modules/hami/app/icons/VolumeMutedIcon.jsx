import { memo } from "react";

const VolumeMutedIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M11 5L6 9H3v6h3l5 4V5z" />
    <path d="M16 9l5 5M21 9l-5 5" />
  </svg>
));

export default VolumeMutedIcon;
