import { memo } from "react";

const FileIcon = memo((props) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M14 2.5H6A2 2 0 0 0 4 4.5v15a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-12l-6-5z" />
    <path d="M14 2.5v5h6" />
  </svg>
));

export default FileIcon;
