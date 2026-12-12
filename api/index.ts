import type { IncomingMessage, ServerResponse } from 'http';
import { getServerApp } from '../server.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const app = await getServerApp();
  return app(req, res);
}
