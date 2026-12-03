import type { ReactNode } from "react";
import { Link } from "react-router";
import { Chip, Chips } from "@/components/ui/Chip";
import { Icon, projectIcon } from "@/components/ui/Icon";
import { Skeleton } from "@/components/ui/Skeleton";
import "./ProjectCard.css";

export interface ProjectCardData {
  id: string;
  icon: string;
  title: string;
  description: string;
  technologies: string[];
}

export interface ProjectCardProps {
  project: ProjectCardData;
  /** Badges do contexto (0, 1 ou 2); o Início não mostra nenhum (FR-011). */
  badges?: ReactNode;
}

/** `.pcard` do protótipo: o card inteiro leva à página do projeto (FR-013). */
export function ProjectCard({ project, badges }: ProjectCardProps) {
  return (
    <Link className="pcard" to={`/projetos/${project.id}`}>
      <div className="pcard__top">
        <span className="pcard__icon">
          <Icon name={projectIcon(project.icon)} size={32} />
        </span>
        {badges}
        <span className="pcard__ext">
          <Icon name="external" size={18} />
        </span>
      </div>
      <h3 className="card-title">{project.title}</h3>
      {project.description && <p className="body muted">{project.description}</p>}
      {project.technologies.length > 0 && (
        <Chips>
          {project.technologies.map((t) => (
            <Chip key={t}>{t}</Chip>
          ))}
        </Chips>
      )}
    </Link>
  );
}

/** Card de carregamento com as dimensões do card final (sem deslocar o layout, FR-015). */
export function ProjectCardSkeleton() {
  return (
    <div className="pcard pcard--skeleton" aria-hidden="true">
      <div className="pcard__top">
        <Skeleton width={32} height={32} />
      </div>
      <Skeleton width="62%" height={24} />
      <Skeleton width="92%" height={14} />
      <Skeleton width="70%" height={14} />
      <div className="pcard__skchips">
        <Skeleton width={64} height={28} />
        <Skeleton width={80} height={28} />
        <Skeleton width={56} height={28} />
      </div>
    </div>
  );
}
