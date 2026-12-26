import type { IncomingMessage, ServerResponse } from 'http';
import { handleRequest } from '../server/livekit-token';

export default function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
): void {
  try {
    handleRequest(req, res);
  } catch {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
    }
    res.end(JSON.stringify({ error: 'Token server failed to process request.' }));
  }
}
