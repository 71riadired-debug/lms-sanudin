import type { AuthAccount, UserProfile, UserSession } from '../types/lms';

const AUTH_STORAGE_KEY = 'ruangajar_lms_auth_v1';
const SESSION_STORAGE_KEY = 'ruangajar_lms_session_v1';
export const DEFAULT_DEMO_PASSWORD = 'password123';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function createSalt(): string {
  const arr = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(arr);
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const payload = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(payload);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return bytesToHex(new Uint8Array(hashBuffer));
  }
  // Deterministic fallback hash only if Web Crypto subtle is unavailable
  let h = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fb-${(h >>> 0).toString(16)}`;
}

export async function createAuthAccount(
  userId: string,
  email: string,
  plainPassword: string
): Promise<AuthAccount> {
  const salt = createSalt();
  const passwordHash = await hashPassword(plainPassword, salt);
  return {
    userId,
    email: email.trim().toLowerCase(),
    salt,
    passwordHash,
  };
}

export async function verifyPassword(
  account: AuthAccount,
  plainPassword: string
): Promise<boolean> {
  const candidate = await hashPassword(plainPassword, account.salt);
  return candidate === account.passwordHash;
}

export function loadAuthAccounts(): AuthAccount[] {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AuthAccount[]) : [];
  } catch {
    return [];
  }
}

export function saveAuthAccounts(accounts: AuthAccount[]): void {
  try {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage errors
  }
}

export function clearAuthAccounts(): void {
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export async function ensureSeededAccounts(
  users: UserProfile[],
  existing: AuthAccount[]
): Promise<AuthAccount[]> {
  const byUserId = new Map(existing.map((a) => [a.userId, a]));
  let changed = false;
  for (const user of users) {
    if (!byUserId.has(user.id)) {
      const acc = await createAuthAccount(user.id, user.email, DEFAULT_DEMO_PASSWORD);
      byUserId.set(user.id, acc);
      changed = true;
    }
  }
  const merged = Array.from(byUserId.values());
  if (changed) {
    saveAuthAccounts(merged);
  }
  return merged;
}

export function loadSession(): UserSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserSession;
    if (!parsed || typeof parsed.userId !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSession(session: UserSession): void {
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore
  }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function formatLastLogin(iso?: string): string {
  if (!iso) return 'Belum pernah masuk';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Belum pernah masuk';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}
