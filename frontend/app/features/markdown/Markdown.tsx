/**
 * Markdown seguro (research §6, FR-020). Único renderizador da apresentação, da especificação técnica
 * e das pré-visualizações dos editores: o proprietário vê exatamente o que o visitante verá.
 *
 * - sem `rehype-raw`: HTML do texto aparece como texto, nunca como elemento;
 * - só links `http:`/`https:` (outros esquemas viram texto), em nova aba sem expor a origem;
 * - imagens não carregam: viram o texto alternativo;
 * - elementos mapeados para a escala tipográfica do protótipo.
 */
import type { ComponentPropsWithoutRef } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import "./Markdown.css";

const SAFE_PROTOCOL = /^https?:$/i;

/** Aceita só URLs absolutas `http(s)`; o resto vira `null` (sem link). */
export function safeUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return SAFE_PROTOCOL.test(parsed.protocol) ? url : null;
  } catch {
    return null;
  }
}

const withClass = (base: string, extra?: string) => (extra ? `${base} ${extra}` : base);

const COMPONENTS: Components = {
  a: ({ href, children }) =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <span className="md__nolink">{children}</span>
    ),
  img: ({ alt }) => (alt ? <span className="md__imgalt">{alt}</span> : null),
  h1: ({ children }) => <h2 className="section-title sm">{children}</h2>,
  h2: ({ children }) => <h2 className="section-title sm">{children}</h2>,
  h3: ({ children }) => <h3 className="card-title">{children}</h3>,
  h4: ({ children }) => <h4 className="label">{children}</h4>,
  h5: ({ children }) => <h5 className="label">{children}</h5>,
  h6: ({ children }) => <h6 className="label">{children}</h6>,
  p: ({ children }) => <p className="body-lg">{children}</p>,
  li: ({ children, className }: ComponentPropsWithoutRef<"li">) => (
    <li className={withClass("body-lg", className)}>{children}</li>
  ),
  code: ({ children, className }: ComponentPropsWithoutRef<"code">) => (
    <code className={withClass("mono", className)}>{children}</code>
  ),
  pre: ({ children }) => <pre className="mono">{children}</pre>,
  table: ({ children }) => (
    <div className="md__table">
      <table>{children}</table>
    </div>
  ),
};

export interface MarkdownProps {
  children: string;
  className?: string;
}

export function Markdown({ children, className }: MarkdownProps) {
  return (
    <div className={withClass("md", className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} urlTransform={safeUrl} components={COMPONENTS}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
