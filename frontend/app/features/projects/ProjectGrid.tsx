import { Children, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { IconSquare, Panel } from "@/components/ui/Panel";
import { errorMessage } from "@/lib/errors";
import { ProjectCardSkeleton } from "./ProjectCard";
import type { LoadStatus } from "./usePublishedProjects";
import "./ProjectGrid.css";

export interface ProjectGridProps {
  status: LoadStatus;
  error?: unknown;
  onRetry?: () => void;
  /** Quantos cards de carregamento mostrar (6 em Projetos, 3 no Início). */
  skeletons?: number;
  /** Texto do estado vazio. */
  emptyText?: ReactNode;
  /** Cards (quando `ready`). Sem filhos, mostra o estado vazio. */
  children?: ReactNode;
  /** Conteúdo extra no fim da grade (ex.: card "Novo projeto", US4); conta como não vazio. */
  trailing?: ReactNode;
}

/** `.grid3` com estados de carregamento, erro e vazio (FR-015, NFR-010). */
export function ProjectGrid({
  status,
  error,
  onRetry,
  skeletons = 6,
  emptyText = "Nenhum projeto publicado ainda. Volte em breve.",
  children,
  trailing,
}: ProjectGridProps) {
  if (status === "loading") {
    return (
      <div className="grid3" aria-busy="true" aria-label="Carregando projetos">
        {Array.from({ length: skeletons }, (_, i) => (
          <ProjectCardSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (status === "error") {
    return (
      <Panel className="gridstate" role="alert">
        <IconSquare icon="alert" />
        <p className="body muted">Não foi possível carregar os projetos. {errorMessage(error)}</p>
        {onRetry && (
          <Button variant="outline" size="sm" icon="refresh" onClick={onRetry}>
            Tentar de novo
          </Button>
        )}
      </Panel>
    );
  }

  if (Children.count(children) === 0 && !trailing) {
    return (
      <Panel className="gridstate">
        <IconSquare icon="layers" />
        <p className="body muted">{emptyText}</p>
      </Panel>
    );
  }

  return (
    <div className="grid3">
      {children}
      {trailing}
    </div>
  );
}
