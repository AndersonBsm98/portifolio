import { useState } from "react";
import { api, isApiError, type Certification } from "@/api";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { PageHeader } from "@/components/ui/PageHeader";
import { IconSquare, Panel } from "@/components/ui/Panel";
import { SectionLink } from "@/components/ui/SectionLink";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { site } from "@/content";
import { useRequireOwner } from "@/features/auth/useRequireOwner";
import { useSession } from "@/features/auth/useSession";
import { CertificationDialog } from "@/features/certifications/CertificationDialog";
import { useCertifications } from "@/features/certifications/useCertifications";
import "@/features/projects/ProjectCard.css";
import "@/features/projects/ProjectGrid.css";
import { errorMessage } from "@/lib/errors";
import { formatMonthYear } from "@/lib/format";
import { PAGE_TITLES, usePageMeta } from "@/lib/usePageMeta";
import "./certificacoes.css";

/** Cards de credencial do banco; logado, o proprietário adiciona, edita e exclui (feature 007). */
export default function Certificacoes() {
  usePageMeta({ title: PAGE_TITLES.certificacoes });
  const { isStudio } = useSession();
  const requireOwner = useRequireOwner();
  const toast = useToast();
  const { status, items, error, reload, upsert, drop } = useCertifications();
  /** `"new"` adiciona; um item edita; `null` fechado. */
  const [editing, setEditing] = useState<Certification | "new" | null>(null);
  const [target, setTarget] = useState<Certification | null>(null);
  const [removing, setRemoving] = useState(false);
  const canEdit = isStudio && status === "ready";

  const missing = (id: string) => {
    drop(id);
    reload();
  };

  const remove = async (item: Certification) => {
    if (removing) return;
    setRemoving(true);
    let gone = true;
    try {
      await api.certifications.remove(item.id);
      drop(item.id);
      toast.success("Certificação excluída");
    } catch (err) {
      gone = isApiError(err) && err.code === "CERTIFICATION_NOT_FOUND";
      if (gone) missing(item.id);
      // Sessão inválida: o login abre sozinho.
      if (!(isApiError(err) && err.code === "UNAUTHORIZED")) toast.error(errorMessage(err));
    }
    setRemoving(false);
    setTarget(null);
    // O botão que abriu a confirmação saiu da tela: o foco vai para "Adicionar".
    if (gone) requestAnimationFrame(() => document.getElementById("cert-add")?.focus());
  };

  return (
    <>
      <PageHeader
        overline="Credenciais"
        title="Certificações"
        lead={site.certificationsLead}
        actions={
          canEdit && (
            <Button id="cert-add" size="sm" icon="plus" onClick={requireOwner(() => setEditing("new"))}>
              Adicionar
            </Button>
          )
        }
      />
      {status === "error" && (
        <Panel className="gridstate cert-grid" role="alert">
          <IconSquare icon="alert" />
          <p className="body muted">Não foi possível carregar as certificações. {errorMessage(error)}</p>
          <Button variant="outline" size="sm" icon="refresh" onClick={reload}>
            Tentar de novo
          </Button>
        </Panel>
      )}
      {status === "loading" && (
        <div className="grid3 cert-grid" aria-busy="true">
          {[0, 1].map((i) => (
            <div className="pcard pcard--skeleton" key={i} aria-hidden="true">
              <Skeleton width={32} height={32} />
              <Skeleton width="78%" height={18} />
              <Skeleton width="60%" />
            </div>
          ))}
        </div>
      )}
      {status === "ready" && items.length === 0 && (
        <Panel className="gridstate cert-grid">
          <IconSquare icon="award" />
          <p className="body muted">Nenhuma certificação cadastrada.</p>
        </Panel>
      )}
      {status === "ready" && items.length > 0 && (
        <div className="grid3 cert-grid">
          {items.map((c) => (
            <article className="pcard" key={c.id}>
              <div className="pcard__top">
                <span className="pcard__icon">
                  <Icon name="award" size={32} />
                </span>
                {canEdit && (
                  <span className="cert-actions">
                    <IconButton icon="edit" label={`Editar ${c.name}`} onClick={requireOwner(() => setEditing(c))} />
                    <IconButton icon="x" label={`Excluir ${c.name}`} onClick={requireOwner(() => setTarget(c))} />
                  </span>
                )}
              </div>
              <h2 className="card-title">{c.name}</h2>
              <p className="body muted">
                {[c.issuer, c.type].filter(Boolean).join(" · ")}
                <span className="cert-date mono">{formatMonthYear(c.issued)}</span>
              </p>
              {c.credential_url && (
                <SectionLink href={c.credential_url}>
                  Ver credencial<span className="sr-only"> de {c.name} (abre em nova aba)</span>
                </SectionLink>
              )}
            </article>
          ))}
        </div>
      )}
      {editing && (
        <CertificationDialog
          item={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={upsert}
          onMissing={missing}
        />
      )}
      <ConfirmDialog
        open={target !== null}
        destructive
        title="Excluir certificação?"
        text={target ? `“${target.name}” sairá do portfólio. Esta ação não pode ser desfeita.` : ""}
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
