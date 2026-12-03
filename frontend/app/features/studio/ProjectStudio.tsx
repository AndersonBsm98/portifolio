/**
 * Página do projeto no modo proprietário (US4; tasks.md T086, T088–T093). Carregada sob demanda
 * (`lazy`) só com estúdio aberto: o visitante nunca baixa este código (plano §11).
 */
import { useCallback, useState } from "react";
import { useNavigate } from "react-router";
import { api, isApiError, type ErrorDetail, type ProjectPrivate } from "@/api";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { useRequireOwner } from "@/features/auth/useRequireOwner";
import { Markdown } from "@/features/markdown/Markdown";
import { MarkdownEditor } from "@/features/markdown/MarkdownEditor";
import { OwnerNarrationPanel } from "@/features/narration/OwnerNarrationPanel";
import { useNarration } from "@/features/narration/useNarration";
import { IconPicker } from "@/features/projects/IconPicker";
import { ProjectActions } from "@/features/projects/ProjectActions";
import { ProjectBadges } from "@/features/projects/ProjectBadges";
import { ProjectDetailsPanel } from "@/features/projects/ProjectDetailsPanel";
import { focusTarget, PublishChecklist } from "@/features/projects/PublishChecklist";
import { TechInput } from "@/features/projects/TechInput";
import { TechnicalSpecPanel } from "@/features/projects/TechnicalSpecPanel";
import { useProjectDraft } from "@/features/projects/useProjectDraft";
import { useUpload } from "@/features/upload/useUpload";
import { VideoUploader } from "@/features/upload/VideoUploader";
import { availableActions } from "@/lib/actions";
import { ownerBadges } from "@/lib/badges";
import { errorMessage } from "@/lib/errors";
import { useLeaveGuard } from "@/lib/useLeaveGuard";
import { LIMITS, validateAiContext, type FormErrors, type ProjectFormField } from "@/lib/validation";
import "./ProjectStudio.css";

const FIELD_TARGET: Record<ProjectFormField, string> = {
  title: "pf-title",
  description: "pf-description",
  icon: "pf-icon",
  technologies: "pf-tech-input",
  ai_context: "pf-ai",
  technical_spec: "pf-spec",
};
const FIELD_ORDER: ProjectFormField[] = ["title", "description", "icon", "technologies", "ai_context", "technical_spec"];

const OPEN_POINTS_WARNING =
  "Projeto publicado. A apresentação ainda tem “Pontos a confirmar”. Essa seção não aparece para visitantes.";

export interface ProjectStudioProps {
  project: ProjectPrivate;
  /** Substitui o projeto na tela pela versão devolvida pelo backend. */
  onChange: (project: ProjectPrivate) => void;
  reload: () => void;
  onMediaExpired: () => void;
  back: React.ReactNode;
}

type Busy = null | "save" | "publish" | "unpublish" | "remove";

export default function ProjectStudio({ project: p, onChange, reload, onMediaExpired, back }: ProjectStudioProps) {
  const toast = useToast();
  const navigate = useNavigate();
  const requireOwner = useRequireOwner();
  const draft = useProjectDraft(p);
  const upload = useUpload({ project: p, onProject: onChange, reload });
  const [narrDirty, setNarrDirty] = useState(false);
  const [narrateRequest, setNarrateRequest] = useState(0);

  /** Antes de gerar, salva o direcionamento técnico pendente; se falhar, não gera (data-model §5). */
  const saveAiContextFirst = useCallback(async (): Promise<boolean> => {
    if (draft.patch.ai_context === undefined) return true;
    const problem = validateAiContext(draft.form.ai_context);
    if (problem) {
      draft.check();
      toast.error(problem);
      focusTarget("pf-ai");
      return false;
    }
    try {
      const saved = await api.projects.update(p.id, { ai_context: draft.patch.ai_context });
      onChange(saved);
      return true;
    } catch (err) {
      if (!(isApiError(err) && err.code === "UNAUTHORIZED")) toast.error(errorMessage(err));
      return false;
    }
  }, [draft, p.id, onChange, toast]);

  const narration = useNarration({ project: p, onProject: onChange, reload, beforeStart: saveAiContextFirst });

  // Um único bloqueador: alterações não salvas, apresentação em edição ou envio em curso (FR-040).
  const { blocker, bypass } = useLeaveGuard(draft.dirty || narrDirty || upload.active);
  const [busy, setBusy] = useState<Busy>(null);
  const [checklist, setChecklist] = useState<ErrorDetail[] | null>(null);
  const [confirm, setConfirm] = useState<null | "unpublish" | "remove">(null);
  const [editingSpec, setEditingSpec] = useState(false);
  const availability = availableActions(p);

  /** Erros comuns de ação: sessão (o login já abriu), concorrência (relê) e o resto em toast. */
  const handleError = (err: unknown) => {
    if (isApiError(err) && err.code === "UNAUTHORIZED") return;
    toast.error(errorMessage(err));
    if (isApiError(err) && err.status === 409) reload();
  };

  const firstError = (errors: FormErrors) => FIELD_ORDER.find((f) => errors[f]);

  /** Salva o que mudou; devolve o projeto salvo ou `null` se não deu. */
  const save = async (): Promise<ProjectPrivate | null> => {
    const errors = draft.check();
    const first = firstError(errors);
    if (first) {
      if (first === "technical_spec") setEditingSpec(true);
      toast.error("Corrija os campos destacados antes de salvar.");
      requestAnimationFrame(() => focusTarget(FIELD_TARGET[first]));
      return null;
    }
    if (!draft.dirty) return p;
    setBusy("save");
    try {
      const saved = await api.projects.update(p.id, draft.patch);
      draft.reset(saved);
      onChange(saved);
      toast.success("Alterações salvas");
      return saved;
    } catch (err) {
      if (isApiError(err) && err.code === "VALIDATION_ERROR" && err.details?.length) {
        const server: FormErrors = {};
        for (const d of err.details) {
          if (d.field in FIELD_TARGET) server[d.field as ProjectFormField] = d.issue.charAt(0).toUpperCase() + d.issue.slice(1);
        }
        draft.setServerErrors(server);
        const f = firstError(server);
        if (f) focusTarget(FIELD_TARGET[f]);
        toast.error("Corrija os campos destacados antes de salvar.");
      } else handleError(err);
      return null;
    } finally {
      setBusy(null);
    }
  };

  const publish = async () => {
    // Alterações pendentes são salvas antes de publicar.
    const current = draft.dirty ? await save() : p;
    if (!current) return;
    setBusy("publish");
    try {
      const { warnings, ...published } = await api.projects.publish(p.id);
      setChecklist(null);
      draft.reset(published);
      onChange(published);
      if (warnings?.includes("NARRATION_HAS_OPEN_POINTS")) toast.warning(OPEN_POINTS_WARNING);
      else toast.success("Projeto publicado");
    } catch (err) {
      if (isApiError(err) && err.code === "PUBLISH_VALIDATION_FAILED") setChecklist(err.details ?? []);
      else if (isApiError(err) && err.code === "ALREADY_PUBLISHED") reload();
      else handleError(err);
    } finally {
      setBusy(null);
    }
  };

  const unpublish = async () => {
    setBusy("unpublish");
    try {
      const saved = await api.projects.unpublish(p.id);
      setConfirm(null);
      draft.reset(saved);
      onChange(saved);
      toast.success("Projeto despublicado");
    } catch (err) {
      setConfirm(null);
      handleError(err);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy("remove");
    try {
      await api.projects.remove(p.id);
      setConfirm(null);
      bypass();
      navigate("/projetos");
      toast.success("Projeto excluído");
    } catch (err) {
      setConfirm(null);
      setBusy(null);
      handleError(err);
    }
  };

  const { form, set, errors } = draft;
  const spec = form.technical_spec;

  return (
    <>
      {back}
      <PageHeader
        overline="Projeto"
        title={p.title}
        lead={p.description || undefined}
        badges={<ProjectBadges badges={ownerBadges(p)} />}
        actions={
          <ProjectActions
            status={p.status}
            dirty={draft.dirty}
            availability={availability}
            busy={busy}
            onSave={requireOwner(save)}
            onPublish={requireOwner(publish)}
            onUnpublish={requireOwner(() => setConfirm("unpublish"))}
            onRemove={requireOwner(() => setConfirm("remove"))}
          />
        }
      />
      {checklist && <PublishChecklist details={checklist} onDismiss={() => setChecklist(null)} />}

      <div className="proj">
        <div className="col">
          <div id="video-panel" tabIndex={-1} className="studio__anchor">
            <VideoUploader
              project={p}
              upload={upload}
              availability={availability}
              reload={reload}
              onMediaExpired={onMediaExpired}
              onNarrate={requireOwner(() => {
                setNarrateRequest((n) => n + 1);
                focusTarget("narration-panel");
              })}
            />
          </div>
          <ProjectDetailsPanel technologies={p.technologies}>
            <div className="field">
              <span className="label muted" id="pf-icon-label">
                Ícone
              </span>
              <IconPicker id="pf-icon" value={form.icon} onChange={(v) => set("icon", v)} labelledBy="pf-icon-label" />
            </div>
            <Field
              id="pf-title"
              label="Título"
              value={form.title}
              maxLength={LIMITS.titleMax}
              error={errors.title}
              onChange={(e) => set("title", e.currentTarget.value)}
            />
            <Field
              id="pf-description"
              as="textarea"
              rows={3}
              label="Descrição"
              value={form.description}
              maxLength={LIMITS.descriptionMax}
              error={errors.description}
              onChange={(e) => set("description", e.currentTarget.value)}
            />
            <TechInput id="pf-tech" value={form.technologies} onChange={(v) => set("technologies", v)} error={errors.technologies} />
            <Field
              id="pf-ai"
              as="textarea"
              rows={4}
              label="Direcionamento técnico para a IA"
              hint="Explique objetivo, problema, decisões e destaques. Isso orienta a IA a apresentar o projeto e não aparece para visitantes."
              value={form.ai_context}
              maxLength={LIMITS.aiContextMax}
              error={errors.ai_context}
              onChange={(e) => set("ai_context", e.currentTarget.value)}
            />
          </ProjectDetailsPanel>
        </div>

        <div id="narration-panel" tabIndex={-1} className="studio__anchor">
          <OwnerNarrationPanel
            project={p}
            narration={narration}
            availability={availability}
            onProject={onChange}
            reload={reload}
            onMediaExpired={onMediaExpired}
            onDirtyChange={setNarrDirty}
            narrateRequest={narrateRequest}
          />
        </div>
      </div>

      <TechnicalSpecPanel
        spec={spec}
        actions={
          <Button variant="ghost" size="sm" icon={editingSpec ? "check" : "code"} onClick={() => setEditingSpec((v) => !v)}>
            {editingSpec ? "Fechar editor" : spec.trim() ? "Editar especificação" : "Adicionar especificação"}
          </Button>
        }
      >
        {editingSpec ? (
          <MarkdownEditor
            id="pf-spec"
            label="Especificação técnica (Markdown)"
            value={spec}
            onChange={(v) => set("technical_spec", v)}
            maxLength={LIMITS.technicalSpecMax}
            error={errors.technical_spec}
            notice="As alterações entram com “Salvar alterações”."
            placeholder={"## Arquitetura\nDescreva componentes, fluxos e decisões."}
          />
        ) : spec.trim() ? (
          <Markdown>{spec}</Markdown>
        ) : (
          <p className="body muted">Nenhuma especificação ainda. Ela aparece para visitantes quando houver texto.</p>
        )}
      </TechnicalSpecPanel>

      <ConfirmDialog
        open={confirm === "unpublish"}
        title="Despublicar projeto?"
        text="O projeto deixa de aparecer para visitantes."
        confirmLabel="Despublicar"
        loading={busy === "unpublish"}
        onConfirm={requireOwner(unpublish)}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === "remove"}
        title="Excluir projeto?"
        text="Esta ação é irreversível e apaga o vídeo, a apresentação e o áudio."
        confirmLabel="Excluir"
        destructive
        loading={busy === "remove"}
        onConfirm={requireOwner(remove)}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={blocker.state === "blocked"}
        title={upload.active ? "Sair durante o envio?" : "Descartar alterações?"}
        text={
          upload.active
            ? "O envio será perdido."
            : "Você tem alterações não salvas neste projeto."
        }
        confirmLabel={upload.active ? "Sair" : "Descartar"}
        cancelLabel="Ficar"
        destructive
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      />
    </>
  );
}
