import { memo } from "react";

const BrushIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M20.5 3.5a2.1 2.1 0 0 1 0 3L11 16l-4 1 1-4 9.5-9.5a2.1 2.1 0 0 1 3 0z" />
    <path d="M4 21h16" />
  </svg>
));

export default BrushIcon;
