import { useId } from "react";
import { Button } from "@/components/ui/Button";
import type { ProjectActionsAvailability } from "@/lib/actions";
import "./ProjectActions.css";

export interface ProjectActionsProps {
  status: "draft" | "published";
  dirty: boolean;
  availability: ProjectActionsAvailability;
  busy: null | "save" | "publish" | "unpublish" | "remove";
  onSave: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
  onRemove: () => void;
}

/**
 * Barra de ações do projeto no slot `actions` do cabeçalho (FR-033, FR-035, FR-036; T089, T091).
 * Ação indisponível fica desabilitada com o motivo em `hint` ligado por `aria-describedby`.
 */
export function ProjectActions({
  status,
  dirty,
  availability,
  busy,
  onSave,
  onPublish,
  onUnpublish,
  onRemove,
}: ProjectActionsProps) {
  const base = useId();
  const pubAvail = status === "published" ? availability.unpublish : availability.publish;
  const reasons = [
    { key: "publish", text: pubAvail.available ? null : pubAvail.reason },
    { key: "remove", text: availability.remove.available ? null : availability.remove.reason },
  ];
  // Motivos iguais aparecem uma vez só.
  const shown = [...new Set(reasons.map((r) => r.text).filter((t): t is string => Boolean(t)))];
  const reasonId = (text: string | null | undefined) => (text ? `${base}-r${shown.indexOf(text)}` : undefined);

  return (
    <div className="pactions">
      <div className="pactions__row">
        <Button
          variant={dirty ? "primary" : "outline"}
          size="sm"
          icon="check"
          loading={busy === "save"}
          disabled={busy !== null && busy !== "save"}
          onClick={onSave}
        >
          Salvar alterações
        </Button>
        {status === "published" ? (
          <Button variant="outline" size="sm" icon="arrowL" loading={busy === "unpublish"} disabled={busy !== null && busy !== "unpublish"} onClick={onUnpublish}>
            Despublicar
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            icon="rocket"
            loading={busy === "publish"}
            disabled={!availability.publish.available || (busy !== null && busy !== "publish")}
            aria-describedby={reasonId(reasons[0]?.text)}
            onClick={onPublish}
          >
            Publicar
          </Button>
        )}
        <Button
          variant="danger"
          size="sm"
          icon="x"
          loading={busy === "remove"}
          disabled={!availability.remove.available || (busy !== null && busy !== "remove")}
          aria-describedby={reasonId(reasons[1]?.text)}
          onClick={onRemove}
        >
          Excluir
        </Button>
      </div>
      {shown.map((text, i) => (
        <span key={text} id={`${base}-r${i}`} className="hint pactions__hint">
          {text}
        </span>
      ))}
    </div>
  );
}
