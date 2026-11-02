import { memo } from "react";

const LockIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <rect x="3.5" y="10" width="17" height="11" rx="2.5" />
    <path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3" />
  </svg>
));

export default LockIcon;
