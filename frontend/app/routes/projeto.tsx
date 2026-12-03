import { lazy, Suspense, useState } from "react";
import { useParams } from "react-router";
import { isProjectPrivate } from "@/api";
import { Button } from "@/components/ui/Button";
import { IconSquare, Panel } from "@/components/ui/Panel";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionLink } from "@/components/ui/SectionLink";
import { Skeleton } from "@/components/ui/Skeleton";
import { useSession } from "@/features/auth/useSession";
import { VideoPlayer } from "@/features/media/VideoPlayer";
import { NarrationPanel } from "@/features/narration/NarrationPanel";
import { useSyncedNarration } from "@/features/narration/useSyncedNarration";
import { VoiceToggle } from "@/features/narration/VoiceToggle";
import { ProjectBadges } from "@/features/projects/ProjectBadges";
import { ProjectDetailsPanel } from "@/features/projects/ProjectDetailsPanel";
import { TechnicalSpecPanel } from "@/features/projects/TechnicalSpecPanel";
import { useProject } from "@/features/projects/useProject";
import { ownerBadges, visitorBadge } from "@/lib/badges";
import { errorMessage } from "@/lib/errors";
import { PAGE_TITLES, projectTitle, usePageMeta } from "@/lib/usePageMeta";
import { NotFound } from "./not-found";
import "@/features/media/VideoPlayer.css";
import "@/features/projects/ProjectGrid.css";
import "./projeto.css";

// Estúdio carregado só com sessão de proprietário (plano §11).
const ProjectStudio = lazy(() => import("@/features/studio/ProjectStudio"));

/** Esqueleto com as dimensões finais da página (FR-015). */
function ProjectSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando projeto">
      <header className="phead">
        <Skeleton width={80} height={12} />
        <Skeleton width="48%" height={40} className="proj__sktitle" />
        <Skeleton width="62%" height={18} />
      </header>
      <div className="proj">
        <div className="col">
          <div className="frame" aria-hidden="true" />
          <Panel col>
            <Skeleton width={140} height={12} />
            <Skeleton width="70%" height={28} />
          </Panel>
        </div>
        <Panel col>
          <Skeleton width={110} height={28} />
          <Skeleton width="78%" />
          <Skeleton width="92%" />
          <Skeleton width="64%" />
        </Panel>
      </div>
    </div>
  );
}

export default function Projeto() {
  const { id = "" } = useParams();
  const session = useSession();
  // Com estúdio aberto, leitura privada (encontra rascunhos); ao sair, volta à pública (FR-027).
  const { state, reload, onMediaExpired, replace } = useProject(id, {
    auth: session.isStudio,
    enabled: session.status !== "checking",
  });
  const project = state.status === "ready" ? state.project : null;

  // Narração sincronizada (feature 006): só com trechos aprovados; começa desligada e só o
  // visitante a liga. Ligar não força o play; o áudio original do vídeo não muda.
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [voiceOn, setVoiceOn] = useState(false);
  const segments = project?.narration?.format === "segments" ? (project.narration.segments ?? []) : [];
  const synced = useSyncedNarration(video, segments, voiceOn && segments.length > 0);

  usePageMeta({
    title: project ? projectTitle(project.title) : state.status === "notFound" ? PAGE_TITLES.naoEncontrado : PAGE_TITLES.projetos,
    description: project?.description,
    noindex: state.status === "notFound",
  });

  if (state.status === "notFound") return <NotFound kind="Projeto" />;

  const back = (
    <SectionLink to="/projetos" back>
      Projetos
    </SectionLink>
  );

  if (state.status === "loading") {
    return (
      <>
        {back}
        <ProjectSkeleton />
      </>
    );
  }

  if (state.status === "error") {
    return (
      <>
        {back}
        <PageHeader overline="Projeto" title="Não foi possível abrir o projeto" />
        <Panel className="gridstate" role="alert">
          <IconSquare icon="alert" />
          <p className="body muted">{errorMessage(state.error)}</p>
          <Button variant="outline" size="sm" icon="refresh" onClick={reload}>
            Tentar de novo
          </Button>
        </Panel>
      </>
    );
  }

  const p = state.project;

  if (session.isStudio && isProjectPrivate(p)) {
    return (
      <Suspense
        fallback={
          <>
            {back}
            <ProjectSkeleton />
          </>
        }
      >
        <ProjectStudio project={p} onChange={replace} reload={reload} onMediaExpired={onMediaExpired} back={back} />
      </Suspense>
    );
  }

  const narration = p.narration?.text?.trim() ? p.narration : null;

  return (
    <>
      {back}
      <PageHeader
        overline="Projeto"
        title={p.title}
        lead={p.description || undefined}
        badges={<ProjectBadges badges={isProjectPrivate(p) ? ownerBadges(p) : visitorBadge(p)} />}
      />
      <div className="proj">
        <div className="col">
          {p.video_url && (
            <VideoPlayer
              key={p.video_url}
              title={p.title}
              videoUrl={p.video_url}
              thumbnailUrl={p.thumbnail_url}
              durationSeconds={p.duration_seconds}
              onMediaExpired={onMediaExpired}
              onVideoElement={setVideo}
            />
          )}
          <ProjectDetailsPanel technologies={p.technologies} />
        </div>
        {narration?.text && (
          <NarrationPanel
            title={p.title}
            text={narration.text}
            audioUrl={narration.audio_url}
            onMediaExpired={onMediaExpired}
            segments={segments.length ? segments : null}
            activeIndex={voiceOn ? synced.currentIndex : null}
            voiceControl={
              segments.length && p.video_url ? (
                <VoiceToggle on={voiceOn} supported={synced.supported} onChange={setVoiceOn} />
              ) : null
            }
          />
        )}
      </div>
      <TechnicalSpecPanel spec={p.technical_spec} />
    </>
  );
}
