import type { CSSProperties } from "react";
import "./Skeleton.css";

export interface SkeletonProps {
  /** Largura (ex.: "78%", 120). Padrão: 100%. */
  width?: CSSProperties["width"];
  /** Altura (padrão 12 px do protótipo). */
  height?: CSSProperties["height"];
  className?: string;
}

/** `.sk`: placeholder decorativo; quem o usa anuncia o carregamento (ex.: `aria-busy`). */
export function Skeleton({ width, height, className }: SkeletonProps) {
  return (
    <div
      className={className ? `sk ${className}` : "sk"}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}
