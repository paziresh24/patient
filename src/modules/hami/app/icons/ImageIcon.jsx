import { memo } from "react";

const ImageIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <rect x="3" y="3" width="18" height="18" rx="3" />
    <path d="M4 16l4-4 3 3 4-5 5 4" />
  </svg>
));

export default ImageIcon;
