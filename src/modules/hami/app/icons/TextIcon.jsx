import { memo } from "react";

const TextIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M5 7V5h14v2M9.5 19h5M12 5v14" />
  </svg>
));

export default TextIcon;
