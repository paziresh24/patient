import { memo } from "react";

const TransferIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M4 8h15" />
    <path d="M15.5 4.5L19 8l-3.5 3.5" />
    <path d="M20 16H5" />
    <path d="M8.5 12.5L5 16l3.5 3.5" />
  </svg>
));

export default TransferIcon;
