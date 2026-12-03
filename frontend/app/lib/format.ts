/** Formatação de valores exibidos na interface (pt-BR). */

/** Duração em segundos → "mm:ss" (ou "h:mm:ss" a partir de 1 hora). Inválido → "00:00". */
export function formatDuration(seconds: number | null | undefined): string {
  const total = Number.isFinite(seconds) && (seconds as number) > 0 ? Math.round(seconds as number) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

const UNITS = ["B", "KB", "MB", "GB"] as const;

/** Tamanho em bytes → "212 MB" (base 1024; uma casa decimal abaixo de 10 da unidade). */
export function formatBytes(bytes: number | null | undefined): string {
  let value = Number.isFinite(bytes) && (bytes as number) > 0 ? (bytes as number) : 0;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit > 0 && value < 10 ? 1 : 0;
  const text = value.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: digits });
  return `${text} ${UNITS[unit]}`;
}

const DATE = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric" });

/** Data ISO → "28 de nov. de 2026". Inválida ou vazia → "". */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : DATE.format(date);
}

const MONTHS = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];

/** "2026-07" → "jul. 2026". Inválido → "". */
export function formatMonthYear(value: string | null | undefined): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value ?? "");
  return match ? `${MONTHS[Number(match[2]) - 1]} ${match[1]}` : "";
}

/**
 * Tempo decorrido desde `fromIso` até `now` → "00:42", "03:15", "1:02:07" (Geist Mono, sem
 * porcentagem; usado no estado `processing` da narração). Futuro ou inválido → "00:00".
 */
export function formatElapsed(fromIso: string | null | undefined, now: number = Date.now()): string {
  if (!fromIso) return formatDuration(0);
  const start = new Date(fromIso).getTime();
  if (Number.isNaN(start)) return formatDuration(0);
  return formatDuration(Math.max(0, Math.floor((now - start) / 1000)));
}

/** Horário de trecho em segundos → "MM:SS.s" (Geist Mono; feature 006). Inválido → "00:00.0". */
export function formatTimestamp(seconds: number | null | undefined): string {
  const tenths = Number.isFinite(seconds) && (seconds as number) > 0 ? Math.round((seconds as number) * 10) : 0;
  const m = Math.floor(tenths / 600);
  const s = (tenths % 600) / 10;
  return `${String(m).padStart(2, "0")}:${s.toFixed(1).padStart(4, "0")}`;
}

/** "MM:SS.s", "MM:SS" ou "M:SS" → segundos. Segundos ≥ 60, negativos ou texto inválido → `null`. */
export function parseTimestamp(value: string): number | null {
  const match = /^\s*(\d{1,3}):(\d{1,2})(?:[.,](\d))?\s*$/.exec(value);
  if (!match) return null;
  const minutes = Number(match[1]);
  const seconds = Number(match[2]);
  if (seconds >= 60) return null;
  const tenths = match[3] ? Number(match[3]) : 0;
  return Math.round((minutes * 60 + seconds + tenths / 10) * 10) / 10;
}
