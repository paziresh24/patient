import { memo } from "react";

const MicOffIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M3 3l18 18" />
    <path d="M9 9.2V5.5a3 3 0 0 1 5.8-1M15 10v2a3 3 0 0 1-4.5 2.6" />
    <path d="M19 10.5V12c0 .9-.2 1.7-.5 2.5M5 10.5V12a7 7 0 0 0 11 5.7M12 19v3" />
  </svg>
));

export default MicOffIcon;
