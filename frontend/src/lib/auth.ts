const KEYS = {
  userId: "qs_user_id",
  token: "qs_token",
  deviceId: "qs_device_id",
  email: "qs_email",
  secretKeySig: "qs_secret_key_sig",
  publicKeySig: "qs_public_key_sig",
} as const;

export function getStoredUserId(): string | null {
  return localStorage.getItem(KEYS.userId);
}

export function getStoredToken(): string | null {
  return localStorage.getItem(KEYS.token);
}

export function getStoredEmail(): string | null {
  return localStorage.getItem(KEYS.email);
}

export function setSession(userId: string, token?: string, email?: string): void {
  localStorage.setItem(KEYS.userId, userId);
  if (token) localStorage.setItem(KEYS.token, token);
  if (email) localStorage.setItem(KEYS.email, email);
}

export function clearSession(): void {
  localStorage.removeItem(KEYS.userId);
  localStorage.removeItem(KEYS.token);
  localStorage.removeItem(KEYS.email);
}

export function getStoredSecretKeySig(): string | null {
  return localStorage.getItem(KEYS.secretKeySig);
}

export function getStoredPublicKeySig(): string | null {
  return localStorage.getItem(KEYS.publicKeySig);
}

export function setDevicePqcKeys(publicKeySig: string, secretKeySig: string): void {
  localStorage.setItem(KEYS.publicKeySig, publicKeySig);
  localStorage.setItem(KEYS.secretKeySig, secretKeySig);
}

export function clearDevicePqcKeys(): void {
  localStorage.removeItem(KEYS.publicKeySig);
  localStorage.removeItem(KEYS.secretKeySig);
}

export function getDeviceId(): string {
  let id = localStorage.getItem(KEYS.deviceId);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(KEYS.deviceId, id);
  }
  return id;
}

export function stubSign(nonce: string): string {
  return btoa(`stub-sig:${nonce}`);
}

export function parseJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    return JSON.parse(atob(part)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function isTokenExpired(token: string | null): boolean {
  if (!token) return true;
  const payload = parseJwtPayload(token);
  const exp = payload?.exp;
  if (typeof exp !== "number") return true;
  return Date.now() >= exp * 1000;
}

/** Returns a stored token only when it exists and is not past `exp`. */
export function getValidStoredToken(): string | null {
  const token = getStoredToken();
  if (!token || isTokenExpired(token)) return null;
  return token;
}

export const SESSION_EXPIRED_EVENT = "qs:session-expired";

export function formatApiError(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "An unexpected error occurred";
}

/** Parse API timestamps (UTC with or without explicit offset). */
export function parseApiUtcTimestamp(iso: string): Date {
  const s = iso.trim();
  if (!s) return new Date(NaN);
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(s)) return new Date(s);
  return new Date(`${s}Z`);
}

/** Local wall-clock label for a UTC instant from the API. */
export function formatLocalDateTime(iso: string): string {
  const d = parseApiUtcTimestamp(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
