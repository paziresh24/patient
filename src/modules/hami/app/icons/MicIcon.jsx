import { memo } from "react";

const MicIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M12 2.5a3 3 0 0 1 3 3V12a3 3 0 0 1-6 0V5.5a3 3 0 0 1 3-3z" />
    <path d="M19 10.5V12a7 7 0 0 1-14 0v-1.5M12 19v3" />
  </svg>
));

export default MicIcon;
