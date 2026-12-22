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

export async function getSheetsStatus(): Promise<SheetsStatusResponse> {
  try {
    const res = await fetch('/api/sheets?action=status', { cache: 'no-store' });
    const data = (await res.json()) as SheetsStatusResponse;
    return data;
  } catch {
    return {
      ok: false,
      configured: false,
      hasSecret: false,
      error: 'Endpoint /api/sheets belum dapat dijangkau.',
    };
  }
}

export async function pingSheets(): Promise<SheetsActionResponse> {
  try {
    const res = await fetch('/api/sheets?action=ping', { cache: 'no-store' });
    return (await res.json()) as SheetsActionResponse;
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
    return (await res.json()) as SheetsActionResponse;
  } catch {
    return { ok: false, error: 'Gagal menghubungi server /api/sheets.' };
  }
}

export async function pullFromSheets(): Promise<SheetsActionResponse> {
  try {
    const res = await fetch('/api/sheets?action=pull', { cache: 'no-store' });
    return (await res.json()) as SheetsActionResponse;
  } catch {
    return { ok: false, error: 'Gagal menarik data dari Google Sheets.' };
  }
}

export async function pushToSheets(state: LMSState): Promise<SheetsActionResponse> {
  try {
    const res = await fetch('/api/sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'push', data: state }),
    });
    return (await res.json()) as SheetsActionResponse;
  } catch {
    return { ok: false, error: 'Gagal mengirim data ke Google Sheets.' };
  }
}
