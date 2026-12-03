/**
 * Painel "Narração IA" do proprietário (FR-043–FR-049; tasks.md T107–T112). Estados por
 * `narration_status`: pending, processing, completed, failed — e a edição do texto. A tag dourada
 * "Narração IA" aparece em todos eles (Constituição VII, FR-021).
 *
 * Feature 006 (ui-narration §2): a geração pelo Gemini grava um RASCUNHO segmentado; o painel mostra
 * a etapa real, o aviso de privacidade e os trechos com horário. Projeto publicado também gera (o
 * visitante continua vendo a narração aprovada). A narração antiga em Markdown segue como antes.
 */
import { useEffect, useState } from "react";
import { api, isApiError, type NarrationDoc, type NarrationStage, type NarrationState, type ProjectPrivate } from "@/api";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { PromptBox } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { Wave } from "@/components/ui/Wave";
import { useRequireOwner } from "@/features/auth/useRequireOwner";
import { Markdown } from "@/features/markdown/Markdown";
import { MarkdownEditor } from "@/features/markdown/MarkdownEditor";
import type { ProjectActionsAvailability } from "@/lib/actions";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatElapsed } from "@/lib/format";
import { LIMITS, validateNarrationText } from "@/lib/validation";
import { AudioBlock } from "./AudioBlock";
import { NarrationShell } from "./NarrationPanel";
import { isOpenPoints, splitSections } from "./sections";
import { SegmentEditor, type FieldErrors } from "./SegmentEditor";
import { SegmentList } from "./SegmentList";
import type { UseNarration } from "./useNarration";
import "./OwnerNarrationPanel.css";

const REGEN_TEXT =
  "A narração em revisão, incluindo suas edições, será substituída quando a nova geração terminar. A narração aprovada não muda.";
export const PRIVACY_NOTICE =
  "No plano gratuito do Gemini, o vídeo e o texto enviados podem ser usados pelo Google para melhorar os produtos dele.";

/** Rótulos das etapas reais da geração (ui-narration §2). Sem percentual. */
export const STAGE_LABEL: Record<NarrationStage, string> = {
  validating_video: "Validando vídeo",
  uploading: "Enviando vídeo ao Gemini",
  processing_remote: "Processando conteúdo",
  generating: "Gerando narração",
  validating_response: "Validando resposta",
  saving: "Salvando resultado",
};

const DATE_TIME = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function sameSegments(a: NarrationDoc | null, b: NarrationDoc | null): boolean {
  if (!a || !b || a.segments.length !== b.segments.length) return false;
  return a.segments.every((s, i) => {
    const o = b.segments[i];
    return o !== undefined && o.start === s.start && o.end === s.end && o.text === s.text;
  });
}
const OPEN_POINTS_NOTICE = "A seção “Pontos a confirmar” não aparece para visitantes.";
const AUDIO_OUTDATED_NOTICE = "Salvar deixa o áudio desatualizado; ele não aparecerá para visitantes até ser gerado de novo.";

/** Tempo decorrido desde o início da geração, atualizado a cada segundo. */
function Elapsed({ from }: { from: string | null | undefined }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  if (!from) return null;
  return (
    <span className="mono subtle">
      Tempo decorrido <span data-testid="elapsed">{formatElapsed(from, now)}</span>
    </span>
  );
}

export interface OwnerNarrationPanelProps {
  project: ProjectPrivate;
  narration: UseNarration;
  availability: ProjectActionsAvailability;
  onProject: (project: ProjectPrivate) => void;
  reload: () => void;
  onMediaExpired: () => void;
  /** Informa a página se há edição não salva (aviso ao sair). */
  onDirtyChange: (dirty: boolean) => void;
  /** Incrementado por "Narrar projeto com IA" fora do painel (painel de vídeo, T112). */
  narrateRequest?: number;
}

export function OwnerNarrationPanel({
  project: p,
  narration,
  availability,
  onProject,
  reload,
  onMediaExpired,
  onDirtyChange,
  narrateRequest = 0,
}: OwnerNarrationPanelProps) {
  const toast = useToast();
  const requireOwner = useRequireOwner();
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  /** Edição dos trechos (feature 006): texto e horários, sem criar nem excluir trechos. */
  const [segEditing, setSegEditing] = useState(false);
  const [segDirty, setSegDirty] = useState(false);
  const state: NarrationState | null = narration.state;
  const text = p.narration.text?.trim() ? p.narration.text : null;
  const dirty = editing && draft !== (p.narration.text ?? "");

  useEffect(() => onDirtyChange(dirty || (segEditing && segDirty)), [dirty, segEditing, segDirty, onDirtyChange]);
  // A geração começou (aqui ou em outra aba): sai da edição em Markdown. A edição dos trechos
  // continua permitida: o resultado tardio da geração é descartado (FR-013).
  useEffect(() => {
    if (p.narration_status === "processing") setEditing(false);
  }, [p.narration_status]);

  const promptVersion = state?.prompt_version ?? "v1";
  const narrate = availability.narrate;

  const segDraft = narration.draft;
  const segApproved = narration.approved;
  const segmented = Boolean(segDraft || segApproved);
  const shownDoc = segDraft ?? segApproved;

  const start = async (overwrite: boolean) => {
    const r = await narration.start(overwrite);
    if (r === "exists") setConfirmRegen(true);
  };

  /** Com rascunho, confirma a substituição; sem rascunho, gera direto (ui-narration §2). */
  const regenerate = () => {
    if (segDraft) setConfirmRegen(true);
    else void start(false);
  };

  // Pedido vindo do painel de vídeo: com texto, confirma antes de regerar.
  const [handledRequest, setHandledRequest] = useState(narrateRequest);
  useEffect(() => {
    if (narrateRequest === handledRequest) return;
    setHandledRequest(narrateRequest);
    regenerate();
  }, [narrateRequest]);

  const openEditor = () => {
    setDraft(p.narration.text ?? "");
    setEditing(true);
  };

  const saveText = async () => {
    const problem = validateNarrationText(draft);
    if (problem) {
      toast.error(problem);
      return;
    }
    setSaving(true);
    try {
      const saved = await api.projects.update(p.id, { narration_text: draft.trim() ? draft : null });
      onProject(saved);
      setEditing(false);
      toast.success("Apresentação salva");
    } catch (err) {
      if (isApiError(err) && err.code === "UNAUTHORIZED") return;
      toast.error(errorMessage(err));
      if (isApiError(err) && err.status === 409) reload();
    } finally {
      setSaving(false);
    }
  };

  const cancelEdit = () => {
    if (dirty) setConfirmDiscard(true);
    else setEditing(false);
  };

  const narrateButton = (label = "Narrar projeto com IA") => (
    <Button
      variant="spark"
      size="sm"
      loading={narration.busy === "narration"}
      disabled={!narrate.available}
      aria-describedby={!narrate.available ? "narr-reason" : undefined}
      onClick={requireOwner(regenerate)}
    >
      {label}
    </Button>
  );
  const privacy = (
    <span className="hint onarr__line" data-testid="privacy-notice">
      <Icon name="alert" size={14} />
      {PRIVACY_NOTICE}
    </span>
  );
  const segmentsView = (doc: NarrationDoc) => {
    const inReview = doc === segDraft && !sameSegments(segDraft, segApproved);
    const approvedAt = narration.state?.approved_at;
    return (
      <div className="onarr__segments">
        <div className="onarr__segmeta">
          {inReview && (
            <Badge tone="warning" icon="clock">
              Em revisão
            </Badge>
          )}
          {!inReview && approvedAt && (
            <Badge tone="success" icon="check">
              Aprovada em {DATE_TIME.format(new Date(approvedAt))}
            </Badge>
          )}
          {doc.model && <span className="mono subtle">{doc.model}</span>}
        </div>
        <SegmentList segments={doc.segments} warnings={doc.warnings} />
      </div>
    );
  };
  const reasonHint = !narrate.available && (
    <span id="narr-reason" className="hint">
      {narrate.reason}
    </span>
  );

  const audio = (
    <AudioBlock
      project={p}
      availability={availability.generateAudio}
      loading={narration.busy === "audio"}
      onGenerate={requireOwner(() => void narration.startAudio())}
      onMediaExpired={onMediaExpired}
    />
  );

  const hasOpenPoints = Boolean(text && splitSections(text).some(isOpenPoints));

  const saveSegments = async (segments: Parameters<UseNarration["saveDraft"]>[0]): Promise<FieldErrors | null> => {
    const r = await narration.saveDraft(segments);
    if (r.ok) {
      setSegEditing(false);
      setSegDirty(false);
      return null;
    }
    return r.fields;
  };
  const cancelSegments = (isDirty: boolean) => {
    if (isDirty) setConfirmDiscard(true);
    else setSegEditing(false);
  };
  const approveDisabled =
    !segDraft || sameSegments(segDraft, segApproved) || !availability.approveNarration.available;

  let badge = null;
  let body = null;
  let footer = null;

  if (segEditing && shownDoc) {
    badge = (
      <Badge tone="warning" icon="code">
        Editando
      </Badge>
    );
    body = (
      <SegmentEditor
        doc={shownDoc}
        saving={narration.busy === "draft"}
        onSave={saveSegments}
        onCancel={cancelSegments}
        onDirtyChange={setSegDirty}
      />
    );
  } else if (editing) {
    body = (
      <MarkdownEditor
        id="narration-editor"
        label="Apresentação técnica (Markdown)"
        value={draft}
        onChange={setDraft}
        maxLength={LIMITS.narrationMax}
        rows={16}
        notice={
          <>
            <span className="onarr__line">
              <Icon name="alert" size={14} />
              {OPEN_POINTS_NOTICE}
            </span>
            {p.audio_status === "completed" && (
              <span className="onarr__line">
                <Icon name="clock" size={14} />
                {AUDIO_OUTDATED_NOTICE}
              </span>
            )}
          </>
        }
      />
    );
    footer = (
      <>
        <Button variant="ghost" size="sm" onClick={cancelEdit} disabled={saving}>
          Cancelar
        </Button>
        <Button
          size="sm"
          icon="check"
          loading={saving}
          disabled={!availability.saveNarration.available}
          onClick={requireOwner(() => void saveText())}
        >
          Salvar apresentação
        </Button>
      </>
    );
  } else if (p.narration_status === "processing") {
    badge = (
      <Badge tone="warning" icon="clock">
        Gerando
      </Badge>
    );
    body = (
      <>
        <Wave />
        <p className="body muted" aria-live="polite" data-testid="narration-stage">
          {narration.stage ? STAGE_LABEL[narration.stage] + "…" : "Analisando o vídeo e escrevendo a narração…"}
        </p>
        {shownDoc ? (
          segmentsView(shownDoc)
        ) : (
          <>
            <Skeleton width="78%" />
            <Skeleton width="92%" />
            <Skeleton width="64%" />
          </>
        )}
        <Elapsed from={state?.narration_started_at} />
      </>
    );
  } else if (p.narration_status === "failed") {
    badge = (
      <Badge tone="danger" icon="alert">
        Falha na narração
      </Badge>
    );
    body = (
      <>
        <p className="hint err onarr__error" role="alert">
          <Icon name="alert" size={14} />
          {narration.errorMessage}
        </p>
        <div>{narrateButton("Tentar de novo")}</div>
        {reasonHint}
        {shownDoc && segmentsView(shownDoc)}
        {!shownDoc && text && (
          <div className="onarr__previous">
            <div className="overline-sm subtle">Texto anterior</div>
            <Markdown>{text}</Markdown>
          </div>
        )}
      </>
    );
    if (text && !segmented) footer = (
      <>
        <Button variant="ghost" size="sm" icon="code" disabled={!availability.editNarration.available} onClick={openEditor}>
          Editar
        </Button>
        {audio}
      </>
    );
  } else if (shownDoc) {
    // narração segmentada (feature 006): rascunho em revisão ou aprovada
    badge = (
      <Badge tone="spark" icon="zap">
        Narração pronta
      </Badge>
    );
    body = (
      <>
        {segmentsView(shownDoc)}
        {privacy}
      </>
    );
    footer = (
      <>
        <Button
          variant="ghost"
          size="sm"
          icon="code"
          disabled={!availability.editNarration.available}
          onClick={() => setSegEditing(true)}
        >
          Editar
        </Button>
        <Button
          variant="ghost"
          size="sm"
          icon="refresh"
          loading={narration.busy === "narration"}
          disabled={!narrate.available}
          onClick={requireOwner(regenerate)}
        >
          Gerar de novo
        </Button>
        <Button
          size="sm"
          icon="check"
          loading={narration.busy === "approve"}
          disabled={approveDisabled}
          onClick={requireOwner(() => void narration.approve())}
        >
          Aprovar e publicar narração
        </Button>
      </>
    );
  } else if (text) {
    // completed (ou texto escrito à mão sem geração)
    badge = (
      <Badge tone="spark" icon="zap">
        Narração pronta
      </Badge>
    );
    body = (
      <>
        {p.narration_generated_at && (
          <span className="mono subtle">Gerada em {formatDate(p.narration_generated_at)}</span>
        )}
        {hasOpenPoints && (
          <p className="hint onarr__line">
            <Icon name="alert" size={14} />
            {OPEN_POINTS_NOTICE}
          </p>
        )}
        <Markdown>{text}</Markdown>
      </>
    );
    footer = (
      <>
        <Button variant="ghost" size="sm" icon="code" disabled={!availability.editNarration.available} onClick={openEditor}>
          Editar
        </Button>
        <Button variant="ghost" size="sm" icon="refresh" loading={narration.busy === "narration"} onClick={requireOwner(regenerate)}>
          Regerar
        </Button>
        {audio}
      </>
    );
  } else {
    // pending
    body = (
      <>
        <p className="body-lg">A IA assiste ao vídeo e escreve uma apresentação técnica do projeto.</p>
        <PromptBox label="Prompt do sistema">Versão {promptVersion} · Definido pela equipe</PromptBox>
        <div className="onarr__start">
          {narrateButton()}
          {reasonHint}
          {privacy}
        </div>
        <button type="button" className="seclink onarr__write" onClick={openEditor}>
          Ou escrever a apresentação à mão
        </button>
      </>
    );
  }

  return (
    <>
      <NarrationShell badge={badge} footer={footer}>
        {body}
      </NarrationShell>
      <ConfirmDialog
        open={confirmRegen}
        title="Substituir a narração em revisão?"
        text={REGEN_TEXT}
        confirmLabel="Gerar de novo"
        icon="refresh"
        onConfirm={() => {
          setConfirmRegen(false);
          void start(true);
        }}
        onCancel={() => setConfirmRegen(false)}
      />
      <ConfirmDialog
        open={confirmDiscard}
        title="Descartar alterações?"
        text={segEditing ? "As alterações nos trechos serão perdidas." : "As alterações na apresentação serão perdidas."}
        confirmLabel="Descartar"
        cancelLabel="Continuar editando"
        destructive
        onConfirm={() => {
          setConfirmDiscard(false);
          setEditing(false);
          setSegEditing(false);
          setSegDirty(false);
        }}
        onCancel={() => setConfirmDiscard(false)}
      />
    </>
  );
}
