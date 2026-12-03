/**
 * Ícones do Nocturne: o mapa `I` do protótipo (frontendRef/nocturne-prototipo-v2.html).
 * Cada entrada é uma lista de formas: "M…" → <path d>, "c cx cy r" → <circle>,
 * "r x y w h rx" → <rect>. Traço em currentColor, decorativo (aria-hidden).
 */
const I = {
  home: ["M3 10.5 12 3l9 7.5", "M5 9.5V21h14V9.5", "M9.5 21v-6h5v6"],
  layers: ["M3 7.5 12 3l9 4.5-9 4.5z", "M3 12.5l9 4.5 9-4.5", "M3 17l9 4.5 9-4.5"],
  bar: ["M5 20v-5", "M10 20v-9", "M15 20v-12", "M20 20V4"],
  code: ["M8 7l-5 5 5 5", "M16 7l5 5-5 5", "M14 4l-4 16"],
  award: ["c12 9 6", "M8.5 14 7 22l5-3 5 3-1.5-8"],
  user: ["c12 8 4", "M4 21c0-4 3.6-6 8-6s8 2 8 6"],
  mail: ["r3 5 18 14 2", "M3 7l9 6 9-6"],
  cloud: ["M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 10.6a3.9 3.9 0 0 1-.5 7.9z"],
  database: [
    "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z",
    "M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6",
    "M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  ],
  network: ["r9 3 6 5 1", "r3 16 6 5 1", "r15 16 6 5 1", "M12 8v4M6 16v-2.5h12V16"],
  rocket: [
    "M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1z",
    "M12 15l-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22 22 0 0 1-4 2z",
    "M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0",
    "M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5",
  ],
  download: ["M12 4v11", "M7 10l5 5 5-5", "M4 20h16"],
  arrowR: ["M5 12h14", "M13 6l6 6-6 6"],
  arrowL: ["M19 12H5", "M11 6l-6 6 6 6"],
  linkedin: ["r3 9 4 12 0", "c5 4.5 2", "M10.5 21v-7.5a4 4 0 0 1 8 0V21", "M10.5 9v12"],
  github: [
    "M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21",
  ],
  menu: ["M4 6h16M4 12h16M4 18h16"],
  send: ["M22 2 11 13", "M22 2l-7 20-4-9-9-4z"],
  parking: ["r3 3 18 18 3", "M9.5 17V7h3.5a3 3 0 0 1 0 6H9.5"],
  book: [
    "M4 4.5h5a3 3 0 0 1 3 3V20a2.5 2.5 0 0 0-2.5-2.5H4z",
    "M20 4.5h-5a3 3 0 0 0-3 3V20a2.5 2.5 0 0 1 2.5-2.5H20z",
  ],
  external: ["M14 4h6v6", "M20 4l-9 9", "M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"],
  plus: ["M12 5v14M5 12h14"],
  lock: ["r5 11 14 10 2", "M8 11V7a4 4 0 0 1 8 0v4"],
  login: ["M15 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3", "M10 17l5-5-5-5", "M15 12H3"],
  logout: ["M9 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3", "M16 17l5-5-5-5", "M21 12H9"],
  upload: ["M12 15V4", "M7 9l5-5 5 5", "M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"],
  film: ["r3 4 18 16 2", "M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"],
  play: ["M8 5.5v13l11-6.5z"],
  /* Acrescentado (não está no protótipo): pausa do player de áudio, mesmo traço. */
  pause: ["r6.5 5 3.5 14 1", "r14 5 3.5 14 1"],
  zap: ["M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  clock: ["c12 12 9", "M12 7v5l3 2"],
  alert: ["c12 12 9", "M12 7.5v5.5", "M12 16.5h.01"],
  refresh: ["M20 12a8 8 0 1 1-2.3-5.7", "M20 4v5h-5"],
  mic: ["r9 3 6 11 3", "M5.5 11a6.5 6.5 0 0 0 13 0", "M12 17.5V21"],
  /* Acrescentado (não está no protótipo): editar, mesmo traço. */
  edit: ["M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z", "M14.5 6.5l3 3"],
  x: ["M6 6l12 12M18 6 6 18"],
} as const satisfies Record<string, readonly string[]>;

export type IconName = keyof typeof I;

/** Nomes de todos os ícones disponíveis (usado pelos portões de conteúdo e testes). */
export const ICON_NAMES = Object.keys(I) as IconName[];

export function isIconName(value: unknown): value is IconName {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(I, value);
}

/** Ícones aceitos pelo backend para projetos (contrato §2.3, data-model §1.1). */
export const PROJECT_ICONS = [
  "layers",
  "network",
  "bar",
  "database",
  "cloud",
  "code",
  "parking",
  "book",
  "rocket",
  "film",
] as const satisfies readonly IconName[];

export type ProjectIconName = (typeof PROJECT_ICONS)[number];

/** Ícone de projeto; valor desconhecido (backend mais novo) cai em `layers`. */
export function projectIcon(value: unknown): ProjectIconName {
  return (PROJECT_ICONS as readonly unknown[]).includes(value) ? (value as ProjectIconName) : "layers";
}

function Shape({ d }: { d: string }) {
  if (d[0] === "c") {
    const [cx, cy, r] = d.slice(1).split(" ");
    return <circle cx={cx} cy={cy} r={r} />;
  }
  if (d[0] === "r") {
    const [x, y, width, height, rx] = d.slice(1).split(" ");
    return <rect x={x} y={y} width={width} height={height} rx={rx} />;
  }
  return <path d={d} />;
}

export interface IconProps {
  name: IconName;
  /** Lado em px (padrão 20, como no protótipo). */
  size?: number;
  className?: string;
}

export function Icon({ name, size = 20, className }: IconProps) {
  const shapes: readonly string[] = I[name] ?? [];
  return (
    <svg
      className={className ? `ic ${className}` : "ic"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {shapes.map((d, i) => (
        <Shape key={i} d={d} />
      ))}
    </svg>
  );
}
