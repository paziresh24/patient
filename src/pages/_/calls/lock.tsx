/**
 * Lock-screen call page (/_/calls/lock?call=ID). Rendered only in the browser:
 * the call modules (LiveKit, the Hami API client) touch `window` at import time.
 */
import dynamic from 'next/dynamic';

const LockCallPage = dynamic(() => import('@/modules/hami/app/voiceCall/LockCallPage'), { ssr: false });

export default LockCallPage;
