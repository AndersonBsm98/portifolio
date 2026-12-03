import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { site } from "@/content";
import { useSession } from "@/features/auth/useSession";
import { ALL, applyFilter, techFilters } from "@/features/projects/filters";
import { useNewProject } from "@/features/projects/NewProjectProvider";
import { ProjectBadges } from "@/features/projects/ProjectBadges";
import { ProjectCard } from "@/features/projects/ProjectCard";
import { ProjectGrid } from "@/features/projects/ProjectGrid";
import { TechFilters } from "@/features/projects/TechFilters";
import { useOwnerProjects } from "@/features/projects/useOwnerProjects";
import { usePublishedProjects } from "@/features/projects/usePublishedProjects";
import { ownerBadges, visitorBadge, type BadgeSpec } from "@/lib/badges";
import { PAGE_TITLES, usePageMeta } from "@/lib/usePageMeta";

/** Card tracejado "Novo projeto" ao fim da grade (FR-029). */
function NewProjectCard() {
  const newProject = useNewProject();
  return (
    <button type="button" className="pcard pcard--new" onClick={newProject.open}>
      <Icon name="plus" size={28} />
      <span className="card-title">Novo projeto</span>
      <span className="body muted">Crie e envie o vídeo</span>
    </button>
  );
}

const PUBLISHED_ONLY: BadgeSpec = { label: "Publicado", tone: "success", icon: "check" };

export default function Projetos() {
  usePageMeta({ title: PAGE_TITLES.projetos });
  const session = useSession();
  const studio = session.isStudio;
  const visitor = usePublishedProjects();
  // Com estúdio aberto: rascunhos + publicados com até 2 badges (FR-030, FR-031).
  const owner = useOwnerProjects(studio);
  const [selected, setSelected] = useState(ALL);

  const status = session.status === "checking" ? "loading" : studio ? owner.status : visitor.status;
  const error = studio ? owner.error : visitor.error;
  const retry = studio ? owner.retry : visitor.retry;

  const cards = useMemo(
    () =>
      studio
        ? owner.items.map((it) => ({
            ...it.project,
            badges: it.kind === "private" ? ownerBadges(it.project) : [PUBLISHED_ONLY],
          }))
        : visitor.projects.map((p) => ({ ...p, badges: [visitorBadge(p)] })),
    [studio, owner.items, visitor.projects],
  );

  const options = useMemo(() => techFilters(cards), [cards]);
  const { active, projects: visible } = useMemo(() => applyFilter(cards, selected), [cards, selected]);

  return (
    <>
      <PageHeader overline="Portfólio" title="Projetos" lead={site.projectsLead} />
      {status === "ready" && options.length > 1 ? (
        <TechFilters options={options} active={active} onChange={setSelected} />
      ) : (
        <div className="filters" aria-hidden="true" />
      )}
      <ProjectGrid
        status={status}
        error={error}
        onRetry={retry}
        trailing={studio && status === "ready" ? <NewProjectCard /> : undefined}
      >
        {visible.map((p) => (
          <ProjectCard key={p.id} project={p} badges={<ProjectBadges badges={p.badges} />} />
        ))}
      </ProjectGrid>
    </>
  );
}
