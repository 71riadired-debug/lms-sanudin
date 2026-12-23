import type { IncomingMessage, ServerResponse } from 'node:http';

const ALLOWED_SCRIPT_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
]);

interface SheetsProxyResult {
  status: number;
  body: Record<string, unknown>;
}

interface RequestLike extends IncomingMessage {
  query?: Record<string, unknown>;
  body?: unknown;
}

interface ResponseLike extends ServerResponse {
  status?: (code: number) => ResponseLike;
  json?: (data: unknown) => void;
}

function validateAppsScriptUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_SCRIPT_HOSTS.has(parsed.hostname)) return null;
    if (!parsed.pathname.includes('/macros/s/')) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getSheetsConfig(): {
  configured: boolean;
  url: URL | null;
  hasSecret: boolean;
  error?: string;
} {
  const rawUrl = process.env.APPS_SCRIPT_URL ?? '';
  const secret = process.env.APPS_SCRIPT_SECRET ?? '';
  if (!rawUrl.trim()) {
    return { configured: false, url: null, hasSecret: Boolean(secret.trim()) };
  }
  const parsed = validateAppsScriptUrl(rawUrl);
  if (!parsed) {
    return {
      configured: false,
      url: null,
      hasSecret: Boolean(secret.trim()),
      error:
        'APPS_SCRIPT_URL harus berupa URL HTTPS Google Apps Script (https://script.google.com/macros/s/.../exec).',
    };
  }
  return {
    configured: true,
    url: parsed,
    hasSecret: Boolean(secret.trim()),
  };
}

async function handleSheetsGet(actionParam: string): Promise<SheetsProxyResult> {
  const action = actionParam || 'status';
  const cfg = getSheetsConfig();

  if (action === 'status') {
    return {
      status: 200,
      body: {
        ok: true,
        configured: cfg.configured,
        hasSecret: cfg.hasSecret,
        error: cfg.error,
      },
    };
  }

  if (!cfg.configured || !cfg.url) {
    return {
      status: 503,
      body: {
        ok: false,
        configured: false,
        error:
          cfg.error ??
          'APPS_SCRIPT_URL belum diatur di environment server (Secrets AI Studio atau Environment Variables Vercel).',
      },
    };
  }

  if (action !== 'ping' && action !== 'pull') {
    return {
      status: 400,
      body: { ok: false, error: 'Aksi tidak didukung.' },
    };
  }

  const secret = process.env.APPS_SCRIPT_SECRET ?? '';
  try {
    // Gunakan POST agar secret tidak pernah tercatat di query string / log URL
    const response = await fetch(cfg.url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        action === 'pull'
          ? { action: 'pull', secret }
          : { action: 'ping', secret }
      ),
      redirect: 'follow',
    });

    if (action === 'ping') {
      const text = await response.text();
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        return {
          status: response.ok && parsed.ok !== false ? 200 : 502,
          body: parsed,
        };
      } catch {
        // Fallback GET ping bila deployment lama hanya menangani GET
        const pingUrl = new URL(cfg.url.toString());
        pingUrl.searchParams.set('action', 'ping');
        const fallbackRes = await fetch(pingUrl.toString(), { redirect: 'follow' });
        const fallbackText = await fallbackRes.text();
        try {
          const fallbackJson = JSON.parse(fallbackText) as Record<string, unknown>;
          return { status: fallbackRes.ok ? 200 : 502, body: fallbackJson };
        } catch {
          return {
            status: 502,
            body: {
              ok: false,
              error:
                'Respons Apps Script bukan JSON. Pastikan akses Web App disetel ke "Siapa saja" (Anyone).',
            },
          };
        }
      }
    }

    const pullText = await response.text();
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(pullText) as Record<string, unknown>;
    } catch {
      return {
        status: 502,
        body: {
          ok: false,
          error:
            'Respons Apps Script bukan JSON. Pastikan akses Web App disetel ke "Siapa saja" (Anyone).',
        },
      };
    }

    return {
      status: response.ok && data.ok !== false ? 200 : 502,
      body: data,
    };
  } catch (err) {
    return {
      status: 502,
      body: {
        ok: false,
        error: `Gagal terhubung ke Google Apps Script: ${
          err instanceof Error ? err.message : 'Kesalahan jaringan'
        }`,
      },
    };
  }
}

async function handleSheetsPost(rawBody: unknown): Promise<SheetsProxyResult> {
  const cfg = getSheetsConfig();
  if (!cfg.configured || !cfg.url) {
    return {
      status: 503,
      body: {
        ok: false,
        configured: false,
        error:
          cfg.error ??
          'APPS_SCRIPT_URL belum diatur di environment server (Secrets AI Studio atau Environment Variables Vercel).',
      },
    };
  }

  if (!rawBody || typeof rawBody !== 'object') {
    return {
      status: 400,
      body: { ok: false, error: 'Payload permintaan harus berupa JSON.' },
    };
  }

  const body = rawBody as { action?: string; data?: Record<string, unknown> };
  const action = body.action;
  if (action !== 'init' && action !== 'push' && action !== 'pull' && action !== 'ping') {
    return { status: 400, body: { ok: false, error: 'Aksi tidak valid.' } };
  }

  if (action === 'push') {
    if (!body.data || typeof body.data !== 'object' || !('institution' in body.data)) {
      return {
        status: 400,
        body: { ok: false, error: 'Struktur data LMS tidak lengkap.' },
      };
    }
  }

  const secret = process.env.APPS_SCRIPT_SECRET ?? '';
  try {
    const response = await fetch(cfg.url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        secret,
        data: action === 'push' ? body.data : undefined,
      }),
      redirect: 'follow',
    });

    const text = await response.text();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return {
        status: 502,
        body: {
          ok: false,
          error:
            'Respons Apps Script bukan JSON. Pastikan akses Web App disetel ke "Siapa saja" (Anyone).',
        },
      };
    }

    return {
      status: response.ok && parsed.ok !== false ? 200 : 502,
      body: parsed,
    };
  } catch (err) {
    return {
      status: 502,
      body: {
        ok: false,
        error: `Gagal mengirim data ke Google Apps Script: ${
          err instanceof Error ? err.message : 'Kesalahan jaringan'
        }`,
      },
    };
  }
}

function getActionFromRequest(req: RequestLike): string {
  const rawAction = req.query?.action;
  if (Array.isArray(rawAction) && typeof rawAction[0] === 'string' && rawAction[0]) {
    return rawAction[0];
  }
  if (typeof rawAction === 'string' && rawAction) {
    return rawAction;
  }
  try {
    const parsed = new URL(req.url ?? '/', 'http://localhost');
    return parsed.searchParams.get('action') ?? 'status';
  } catch {
    return 'status';
  }
}

async function readJsonBody(req: RequestLike): Promise<unknown> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body);
      } catch {
        return null;
      }
    }
    return req.body;
  }

  return new Promise((resolve) => {
    const chunks: Uint8Array[] = [];
    req.on('data', (chunk: Uint8Array | string) => {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}

function sendJson(res: ResponseLike, status: number, body: Record<string, unknown>) {
  res.setHeader('Cache-Control', 'no-store');
  const statusFn = res.status;
  const jsonFn = res.json;
  if (typeof statusFn === 'function' && typeof jsonFn === 'function') {
    const nextRes = statusFn.call(res, status);
    if (typeof nextRes.json === 'function') {
      nextRes.json(body);
      return;
    }
    jsonFn.call(res, body);
    return;
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export default async function handler(req: RequestLike, res: ResponseLike) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method === 'GET') {
    const action = getActionFromRequest(req);
    const result = await handleSheetsGet(action);
    sendJson(res, result.status, result.body);
    return;
  }

  if (req.method === 'POST') {
    const body = await readJsonBody(req);
    const result = await handleSheetsPost(body);
    sendJson(res, result.status, result.body);
    return;
  }

  sendJson(res, 405, { ok: false, error: 'Metode HTTP tidak diizinkan.' });
}
