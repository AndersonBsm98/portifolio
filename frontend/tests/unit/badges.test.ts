import { describe, expect, it } from "vitest";
import type { NarrationStatus, ProjectPrivate, ProjectPublic, PublicationStatus, UploadStatus } from "@/api/types";
import { ownerBadges, visitorBadge, type BadgeSpec } from "@/lib/badges";

const UPLOADS: UploadStatus[] = ["empty", "uploading", "ready", "failed"];
const NARRATIONS: NarrationStatus[] = ["pending", "processing", "completed", "failed"];

const base: ProjectPublic = {
  id: "00000000-0000-4000-8000-000000000001",
  icon: "layers",
  title: "Projeto",
  description: "Descrição",
  technologies: ["Python"],
  technical_spec: null,
  duration_seconds: null,
  video_url: null,
  thumbnail_url: null,
  narration: null,
  published_at: null,
};

function project(status: PublicationStatus, upload: UploadStatus, narration: NarrationStatus): ProjectPrivate {
  return {
    ...base,
    narration: { text: null, audio_url: null },
    status,
    upload_status: upload,
    ai_context: null,
    video: null,
    narration_status: narration,
    narration_error: null,
    narration_generated_at: null,
    audio_status: "none",
    audio_error: null,
    created_at: "2026-11-28T00:00:00Z",
    updated_at: "2026-11-28T00:00:00Z",
  };
}

const PUBLICATION: Record<PublicationStatus, BadgeSpec> = {
  draft: { label: "Rascunho", tone: "neutral" },
  published: { label: "Publicado", tone: "success", icon: "check" },
};

/** Oráculo escrito à mão a partir da tabela de data-model §2.1. */
function expectedProcessing(upload: UploadStatus, narration: NarrationStatus): BadgeSpec | null {
  if (upload === "uploading") return { label: "Processando", tone: "warning", icon: "clock" };
  if (narration === "processing") return { label: "Gerando", tone: "warning", icon: "clock" };
  if (upload === "failed") return { label: "Falha no upload", tone: "danger", icon: "alert" };
  if (narration === "failed") return { label: "Falha na narração", tone: "danger", icon: "alert" };
  if (narration === "completed") return { label: "Narração pronta", tone: "spark", icon: "zap" };
  if (upload === "ready") return { label: "Vídeo pronto", tone: "success", icon: "check" };
  return null;
}

const cases = (["draft", "published"] as const).flatMap((status) =>
  UPLOADS.flatMap((upload) => NARRATIONS.map((narration) => [status, upload, narration] as const)),
);

describe("ownerBadges: 2 × 4 × 4 combinações", () => {
  it("são 32 casos", () => expect(cases).toHaveLength(32));

  it.each(cases)("%s / upload %s / narração %s", (status, upload, narration) => {
    const badges = ownerBadges(project(status, upload, narration));
    const processing = expectedProcessing(upload, narration);
    expect(badges[0]).toEqual(PUBLICATION[status]);
    expect(badges).toHaveLength(processing ? 2 : 1);
    if (processing) expect(badges[1]).toEqual(processing);
  });

  it("nunca devolve mais de 2 badges", () => {
    for (const [s, u, n] of cases) expect(ownerBadges(project(s, u, n)).length).toBeLessThanOrEqual(2);
  });
});

describe("visitorBadge", () => {
  it("com narração → Narração pronta (spark)", () => {
    const p = { ...base, narration: { text: "# Oi", audio_url: null } };
    expect(visitorBadge(p)).toEqual({ label: "Narração pronta", tone: "spark", icon: "zap" });
  });

  it("sem narração → Publicado (success)", () => {
    expect(visitorBadge(base)).toEqual({ label: "Publicado", tone: "success", icon: "check" });
  });
});
