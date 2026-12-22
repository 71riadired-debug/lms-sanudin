const ALLOWED_SCRIPT_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
]);

export interface SheetsProxyResult {
  status: number;
  body: Record<string, unknown>;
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

export function getSheetsConfig(): {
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

export async function handleSheetsGet(actionParam: string): Promise<SheetsProxyResult> {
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
        const fallbackJson = (await fallbackRes.json()) as Record<string, unknown>;
        return { status: fallbackRes.ok ? 200 : 502, body: fallbackJson };
      }
    }

    const data = (await response.json()) as Record<string, unknown>;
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

export async function handleSheetsPost(rawBody: unknown): Promise<SheetsProxyResult> {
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
    return { status: 400, body: { ok: false, error: 'Payload permintaan harus berupa JSON.' } };
  }

  const body = rawBody as { action?: string; data?: Record<string, unknown> };
  const action = body.action;
  if (action !== 'init' && action !== 'push' && action !== 'pull' && action !== 'ping') {
    return { status: 400, body: { ok: false, error: 'Aksi tidak valid.' } };
  }

  if (action === 'push') {
    if (!body.data || typeof body.data !== 'object' || !('institution' in body.data)) {
      return { status: 400, body: { ok: false, error: 'Struktur data LMS tidak lengkap.' } };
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
