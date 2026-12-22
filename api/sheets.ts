import type { IncomingMessage, ServerResponse } from 'http';
import { handleSheetsGet, handleSheetsPost } from '../src/server/sheetsHandler';

interface VercelRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'GET') {
    const rawAction = req.query?.action;
    const action = Array.isArray(rawAction) ? rawAction[0] : rawAction ?? 'status';
    const result = await handleSheetsGet(action);
    res.status(result.status).json(result.body);
    return;
  }

  if (req.method === 'POST') {
    const result = await handleSheetsPost(req.body);
    res.status(result.status).json(result.body);
    return;
  }

  res.status(405).json({ ok: false, error: 'Metode HTTP tidak diizinkan.' });
}
