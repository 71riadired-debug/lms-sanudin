import type { LMSState } from '../types/lms';

export interface SheetsStatusResponse {
  ok: boolean;
  configured: boolean;
  hasSecret: boolean;
  error?: string;
}

export interface SheetsActionResponse {
  ok: boolean;
  configured?: boolean;
  empty?: boolean;
  message?: string;
  error?: string;
  spreadsheetName?: string;
  tabs?: string[];
  syncedAt?: string;
  timestamp?: string;
  data?: LMSState;
}

async function parseApiResponse<T extends { ok: boolean; error?: string }>(
  res: Response,
  fallbackError: string
): Promise<{ parsed: T | null; error?: string }> {
  const contentType = res.headers.get('content-type') ?? '';
  const text = await res.text();

  if (text) {
    try {
      const json = JSON.parse(text) as T;
      return { parsed: json };
    } catch {
      if (contentType.includes('text/html') || text.trimStart().startsWith('<!')) {
        return {
          parsed: null,
          error:
            `Endpoint /api/sheets mengembalikan halaman HTML (HTTP ${res.status}), bukan JSON. Pastikan server backend atau Serverless Function /api/sheets.ts aktif di deployment ini.`,
        };
      }
      return {
        parsed: null,
        error: `Endpoint /api/sheets mengembalikan respons tidak valid (HTTP ${res.status}).`,
      };
    }
  }

  return {
    parsed: null,
    error: `${fallbackError} (HTTP ${res.status}).`,
  };
}

export async function getSheetsStatus(): Promise<SheetsStatusResponse> {
  try {
    const res = await fetch('/api/sheets?action=status', { cache: 'no-store' });
    const { parsed, error } = await parseApiResponse<SheetsStatusResponse>(
      res,
      'Endpoint /api/sheets belum dapat dijangkau'
    );
    if (parsed) {
      return parsed;
    }
    return {
      ok: false,
      configured: false,
      hasSecret: false,
      error: error ?? 'Endpoint /api/sheets belum dapat dijangkau.',
    };
  } catch (err) {
    return {
      ok: false,
      configured: false,
      hasSecret: false,
      error: `Endpoint /api/sheets belum dapat dijangkau (${
        err instanceof Error ? err.message : 'kesalahan jaringan'
      }).`,
    };
  }
}

export async function pingSheets(): Promise<SheetsActionResponse> {
  try {
    const res = await fetch('/api/sheets?action=ping', { cache: 'no-store' });
    const { parsed, error } = await parseApiResponse<SheetsActionResponse>(
      res,
      'Gagal menghubungi server /api/sheets'
    );
    return parsed ?? { ok: false, error: error ?? 'Gagal menghubungi server /api/sheets.' };
  } catch {
    return { ok: false, error: 'Gagal menghubungi server /api/sheets.' };
  }
}

export async function initSheetsTabs(): Promise<SheetsActionResponse> {
  try {
    const res = await fetch('/api/sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'init' }),
    });
    const { parsed, error } = await parseApiResponse<SheetsActionResponse>(
      res,
      'Gagal menghubungi server /api/sheets'
    );
    return parsed ?? { ok: false, error: error ?? 'Gagal menghubungi server /api/sheets.' };
  } catch {
    return { ok: false, error: 'Gagal menghubungi server /api/sheets.' };
  }
}

export async function pullFromSheets(): Promise<SheetsActionResponse> {
  try {
    const res = await fetch('/api/sheets?action=pull', { cache: 'no-store' });
    const { parsed, error } = await parseApiResponse<SheetsActionResponse>(
      res,
      'Gagal menarik data dari Google Sheets'
    );
    return parsed ?? { ok: false, error: error ?? 'Gagal menarik data dari Google Sheets.' };
  } catch {
    return { ok: false, error: 'Gagal menarik data dari Google Sheets.' };
  }
}

export async function pushToSheets(state: LMSState): Promise<SheetsActionResponse> {
  const sanitizedState: LMSState = {
    ...state,
    institution: {
      ...state.institution,
      logo:
        state.institution.logo && state.institution.logo.startsWith('data:')
          ? undefined
          : state.institution.logo,
    },
    subjects: state.subjects.map((sub) => ({
      ...sub,
      coverImage:
        sub.coverImage && sub.coverImage.startsWith('data:') ? undefined : sub.coverImage,
    })),
    modules: state.modules.map((mod) => ({
      ...mod,
      coverImage:
        mod.coverImage && mod.coverImage.startsWith('data:') ? undefined : mod.coverImage,
      lessons: mod.lessons.map((les) => ({
        ...les,
        imageUrl: les.imageUrl && les.imageUrl.startsWith('data:') ? undefined : les.imageUrl,
      })),
    })),
    submissions: state.submissions.map((sub) =>
      sub.attachmentFiles && sub.attachmentFiles.length > 0
        ? {
            ...sub,
            attachmentFiles: sub.attachmentFiles.map(({ dataUrl: _dataUrl, ...meta }) => ({
              ...meta,
              dataUrl: '',
            })),
          }
        : sub
    ),
  };

  try {
    const res = await fetch('/api/sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'push', data: sanitizedState }),
    });
    const { parsed, error } = await parseApiResponse<SheetsActionResponse>(
      res,
      'Gagal mengirim data ke Google Sheets'
    );
    return parsed ?? { ok: false, error: error ?? 'Gagal mengirim data ke Google Sheets.' };
  } catch {
    return { ok: false, error: 'Gagal mengirim data ke Google Sheets.' };
  }
}
