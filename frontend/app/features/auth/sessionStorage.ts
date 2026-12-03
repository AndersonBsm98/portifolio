/**
 * Persistência da sessão só na aba (`sessionStorage`, nunca `localStorage`; backend P-05, FR-025).
 * Fechar a aba descarta a sessão.
 */
export const SESSION_KEY = "nocturne.session";

export interface StoredSession {
  token: string;
  /** Validade em ms desde a época. */
  expiresAt: number;
}

export function readSession(): StoredSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof v.token !== "string" || !v.token || typeof v.expiresAt !== "number") return null;
    return { token: v.token, expiresAt: v.expiresAt };
  } catch {
    return null;
  }
}

export function writeSession(s: StoredSession): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
  } catch {
    // Armazenamento indisponível (modo privado restrito): a sessão vale só em memória.
  }
}

export function clearSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignorado
  }
}
