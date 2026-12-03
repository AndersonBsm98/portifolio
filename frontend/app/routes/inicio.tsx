import { Button, buttonClass } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { SectionLink } from "@/components/ui/SectionLink";
import { useToast } from "@/components/ui/ToastProvider";
import { competencies, profile } from "@/content";
import { ProjectCard } from "@/features/projects/ProjectCard";
import { ProjectGrid } from "@/features/projects/ProjectGrid";
import { usePublishedProjects } from "@/features/projects/usePublishedProjects";
import { PAGE_TITLES, usePageMeta } from "@/lib/usePageMeta";
import "./inicio.css";

/** Quantos projetos aparecem em "Projetos em destaque" (FR-011). */
const FEATURED = 3;

export default function Inicio() {
  usePageMeta({ title: PAGE_TITLES.inicio });
  const toast = useToast();
  const { status, projects, error, retry } = usePublishedProjects();
  const featured = projects.slice(0, FEATURED);

  return (
    <>
      <section className="hero">
        <div className="hero__img" aria-hidden="true">
          <img src="/hero.svg" alt="" width={700} height={480} fetchPriority="high" />
        </div>
        <div className="hero__text reveal">
          <div className="overline">Portfólio</div>
          <h1 className="hero-name">{profile.name}</h1>
          <div className="hero-role">{profile.role}</div>
          <span className="hero-bar" aria-hidden="true" />
          <p className="lead">{profile.heroLead}</p>
          <div className="hero__btns">
            <Button to="/projetos" icon="rocket">
              Ver Projetos
            </Button>
            {profile.cv && (
              <a
                className={buttonClass({ variant: "outline" })}
                href={profile.cv.src}
                download={profile.cv.fileName}
                onClick={() => toast.success("Download do currículo iniciado")}
              >
                <Icon name="download" size={20} />
                <span>Baixar Currículo</span>
              </a>
            )}
          </div>
        </div>
      </section>

      <hr className="div" />
      <section aria-labelledby="comp-title">
        <h2 className="section-title" id="comp-title">
          Principais competências
        </h2>
        <ul className="comp">
          {competencies.map((c) => (
            <li className="comp__item" key={c.label}>
              <Icon name={c.icon} size={32} className="accent" />
              <span>{c.label}</span>
            </li>
          ))}
        </ul>
      </section>

      <hr className="div" />
      <section aria-labelledby="featured-title">
        <div className="sec-head">
          <h2 className="section-title" id="featured-title">
            Projetos em destaque
          </h2>
          <SectionLink to="/projetos">Ver todos</SectionLink>
        </div>
        <ProjectGrid
          status={status}
          error={error}
          onRetry={retry}
          skeletons={FEATURED}
          emptyText="Os projetos aparecem aqui assim que forem publicados."
        >
          {featured.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </ProjectGrid>
      </section>
    </>
  );
}
