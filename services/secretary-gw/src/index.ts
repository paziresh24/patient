import { createServer } from './server';

const port = Number(process.env.PORT ?? 8080);
createServer().listen(port, '0.0.0.0', () => console.log(`[secretary-gw] listening on :${port}`));
