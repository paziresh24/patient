import { memo } from "react";

const ExpandIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M15 4h5v5" />
    <path d="M9 20H4v-5" />
    <path d="M20 4l-6.5 6.5" />
    <path d="M4 20l6.5-6.5" />
  </svg>
));

export default ExpandIcon;
