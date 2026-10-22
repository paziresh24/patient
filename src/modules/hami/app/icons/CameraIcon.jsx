import { memo } from "react";

const CameraIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M3 8.5a2 2 0 0 1 2-2h1.8a2 2 0 0 0 1.7-1l.5-.8a2 2 0 0 1 1.7-1h2.6a2 2 0 0 1 1.7 1l.5.8a2 2 0 0 0 1.7 1H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <circle cx="12" cy="13" r="3.5" />
  </svg>
));

export default CameraIcon;
