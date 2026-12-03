import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { about, profile } from "@/content";
import { LinkRow } from "@/features/content/LinkRow";
import { PAGE_TITLES, usePageMeta } from "@/lib/usePageMeta";
import "./sobre.css";

export default function Sobre() {
  usePageMeta({ title: PAGE_TITLES.sobre });
  const facts = [profile.age ? `${profile.age} anos` : null, profile.city ?? null].filter(Boolean).join(" · ");

  return (
    <>
      <PageHeader overline="Sobre" title="Quem sou" />
      <div className="about">
        <Panel className="about__card">
          <img
            className="about__photo"
            src={profile.photo.src}
            alt={profile.photo.alt}
            width={profile.photo.width}
            height={profile.photo.height}
            loading="lazy"
          />
          <h2 className="card-title">{profile.fullName}</h2>
          {facts && <p className="body muted">{facts}</p>}
          {about.links.length > 0 && (
            <ul className="links">
              {about.links.map((l) => (
                <li key={l.label}>
                  <LinkRow icon={l.icon} label={l.label} meta={l.meta} url={l.url} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel>
          <div className="overline-sm subtle">Resumo</div>
          <p className="lead about__summary">{about.summary}</p>
        </Panel>
      </div>
    </>
  );
}
