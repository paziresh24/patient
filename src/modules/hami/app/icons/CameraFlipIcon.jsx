import { memo } from "react";

/** جابه‌جایی دوربین جلو و پشت */
const CameraFlipIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M4 8h2.5l1.5-2h8l1.5 2H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
    <path d="M9 12.5a3 3 0 0 1 5.2-1.6M15 14.5a3 3 0 0 1-5.2 1.6" />
    <path d="M14.5 9.5v1.6h-1.6M9.5 17.5v-1.6h1.6" />
  </svg>
));

export default CameraFlipIcon;
