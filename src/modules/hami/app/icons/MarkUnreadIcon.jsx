import { memo } from "react";

const MarkUnreadIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M21 12a9 9 0 1 1-6-8.5" />
    <circle cx="19" cy="5" r="3" fill="currentColor" />
  </svg>
));

export default MarkUnreadIcon;
