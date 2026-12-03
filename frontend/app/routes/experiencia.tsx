import { useState } from "react";
import { api, isApiError, type Experience, type ExperienceKind } from "@/api";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { IconButton } from "@/components/ui/IconButton";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { useRequireOwner } from "@/features/auth/useRequireOwner";
import { useSession } from "@/features/auth/useSession";
import { NewExperienceDialog } from "@/features/experiences/NewExperienceDialog";
import { useExperiences } from "@/features/experiences/useExperiences";
import { errorMessage } from "@/lib/errors";
import { PAGE_TITLES, usePageMeta } from "@/lib/usePageMeta";
import "./experiencia.css";

/** Rótulos de interface dos blocos, na ordem em que aparecem (FR-013). */
const GROUPS: { kind: ExperienceKind; id: string; label: string }[] = [
  { kind: "work", id: "xp-work-title", label: "Experiência profissional" },
  { kind: "education", id: "xp-education-title", label: "Formação" },
];

/** Timeline do protótipo em blocos; logado, o proprietário adiciona e exclui itens. */
export default function Experiencia() {
  usePageMeta({ title: PAGE_TITLES.experiencia });
  const { isStudio } = useSession();
  const requireOwner = useRequireOwner();
  const toast = useToast();
  const { status, items, reload, addLocal, removeLocal } = useExperiences();
  const [adding, setAdding] = useState(false);
  const [target, setTarget] = useState<Experience | null>(null);
  const [removing, setRemoving] = useState(false);
  const canEdit = isStudio && status === "ready";

  const remove = async (item: Experience) => {
    setRemoving(true);
    try {
      await api.experiences.remove(item.id);
      removeLocal(item.id);
      toast.success("Item excluído");
    } catch (err) {
      if (isApiError(err) && err.code === "EXPERIENCE_NOT_FOUND") reload();
      // Sessão inválida: o login abre sozinho.
      if (!(isApiError(err) && err.code === "UNAUTHORIZED")) toast.error(errorMessage(err));
    } finally {
      setRemoving(false);
      setTarget(null);
    }
  };

  return (
    <>
      <PageHeader
        overline="Trajetória"
        title="Experiência"
        actions={
          canEdit && (
            <Button size="sm" icon="plus" onClick={requireOwner(() => setAdding(true))}>
              Adicionar
            </Button>
          )
        }
      />
      {isStudio && status === "fallback" && (
        <p className="body muted xp" role="status">
          Não foi possível carregar a trajetória do servidor. Esta é a versão salva no site, sem edição.{" "}
          <Button variant="outline" size="sm" icon="refresh" onClick={reload}>
            Tentar de novo
          </Button>
        </p>
      )}
      {status === "loading" && (
        <div className="tl" aria-busy="true" aria-label="Carregando trajetória">
          <Skeleton width="60%" />
          <Skeleton width="80%" />
          <Skeleton width="70%" />
        </div>
      )}
      {canEdit && items.length === 0 && <p className="body muted xp">Nenhum item ainda. Use “Adicionar” para criar.</p>}
      {GROUPS.map((g) => {
        const group = items.filter((x) => x.kind === g.kind);
        if (group.length === 0) return null;
        return (
          <section key={g.kind} className="xp" aria-labelledby={g.id}>
            <h2 className="section-title" id={g.id}>
              {g.label}
            </h2>
            <ol className="tl">
              {group.map((x) => (
                <li key={x.id} className={x.current ? "is-cur" : undefined}>
                  <span className="tl__dot" aria-hidden="true" />
                  <div className="mono subtle">
                    {x.location ? `${x.period} · ${x.location}` : x.period}
                    {x.current && <span className="sr-only"> (posição atual)</span>}
                  </div>
                  <div className="tl__head">
                    <h3 className="tl__title">
                      {x.title} <span className="muted">· {x.organization}</span>
                    </h3>
                    {canEdit && <IconButton icon="x" label={`Excluir ${x.title}`} onClick={requireOwner(() => setTarget(x))} />}
                  </div>
                  <p className="body muted">{x.summary}</p>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
      {adding && <NewExperienceDialog onClose={() => setAdding(false)} onCreated={addLocal} />}
      <ConfirmDialog
        open={target !== null}
        destructive
        title="Excluir item?"
        text={target ? `“${target.title}” sairá do portfólio. Esta ação não pode ser desfeita.` : ""}
        confirmLabel="Excluir"
        loading={removing}
        onConfirm={requireOwner(() => target && remove(target))}
        onCancel={() => {
          if (!removing) setTarget(null);
        }}
      />
    </>
  );
}
