import { useState, type FormEvent } from "react";
import { api, isApiError, type Experience, type ExperienceInput, type ExperienceKind } from "@/api";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import "@/features/projects/NewProjectDialog.css";
import { useRequireOwner } from "@/features/auth/useRequireOwner";
import { errorMessage } from "@/lib/errors";

type TextField = "title" | "organization" | "period" | "location" | "summary";
type Errors = Partial<Record<TextField, string>>;

const LIMITS: Record<TextField, number> = {
  title: 120,
  organization: 120,
  period: 80,
  location: 120,
  summary: 500,
};
const EMPTY: Record<TextField, string> = {
  title: "",
  organization: "",
  period: "",
  location: "",
  summary: "",
};

const LABELS: Record<ExperienceKind, Partial<Record<TextField, string>>> = {
  work: { title: "Cargo", organization: "Empresa", period: "Período", summary: "Resumo" },
  education: { title: "Curso", organization: "Instituição", period: "Período", summary: "Resumo" },
};

const FIELDS: TextField[] = ["title", "organization", "period", "location", "summary"];

function validate(values: Record<TextField, string>): Errors {
  const errors: Errors = {};
  for (const f of FIELDS) {
    const v = values[f].trim();
    if ([...v].length > LIMITS[f]) errors[f] = `Use até ${LIMITS[f]} caracteres.`;
    else if (!v && f !== "location") errors[f] = "Campo obrigatório.";
  }
  return errors;
}

export interface NewExperienceDialogProps {
  onClose: () => void;
  onCreated: (item: Experience) => void;
}

/** Montado só enquanto aberto, então sempre começa vazio. */
export function NewExperienceDialog({ onClose, onCreated }: NewExperienceDialogProps) {
  const toast = useToast();
  const requireOwner = useRequireOwner();
  const [kind, setKind] = useState<ExperienceKind>("work");
  const [values, setValues] = useState(EMPTY);
  const [current, setCurrent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (loading) return;
    const found = validate(values);
    setErrors(found);
    const first = FIELDS.find((f) => found[f]);
    if (first) {
      document.getElementById(`xp-${first}`)?.focus();
      return;
    }
    const input: ExperienceInput = {
      kind,
      title: values.title.trim(),
      organization: values.organization.trim(),
      period: values.period.trim(),
      summary: values.summary.trim(),
      location: values.location.trim() || null,
      current: kind === "work" && current,
    };
    setLoading(true);
    try {
      onCreated(await api.experiences.create(input));
      toast.success("Item adicionado");
      onClose();
    } catch (err) {
      setLoading(false);
      // Sessão inválida: o login abre sozinho e o formulário continua preenchido.
      if (isApiError(err) && err.code === "UNAUTHORIZED") return;
      if (isApiError(err) && err.code === "VALIDATION_ERROR" && err.details?.length) {
        setErrors(Object.fromEntries(err.details.filter((d) => d.field in EMPTY).map((d) => [d.field, d.issue])));
      }
      toast.error(errorMessage(err));
    }
  };

  const label = (f: TextField): string => {
    if (f === "location") return "Local (opcional)";
    return LABELS[kind][f] ?? f;
  };

  // Sessão já vencida: abre o login e mantém o formulário.
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    requireOwner(submit)();
  };

  return (
    <Dialog
      open
      onClose={() => {
        if (!loading) onClose();
      }}
      icon="plus"
      title="Adicionar à trajetória"
      closeOnVeil={false}
    >
      <form className="col newproj" onSubmit={onSubmit} noValidate>
        <div className="field">
          <label className="label muted" htmlFor="xp-kind">
            Categoria
          </label>
          <select
            id="xp-kind"
            className="input"
            value={kind}
            onChange={(e) => {
              setKind(e.currentTarget.value as ExperienceKind);
              setErrors({});
            }}
          >
            <option value="work">Experiência profissional</option>
            <option value="education">Formação</option>
          </select>
        </div>
        {FIELDS.map((f) => {
          const common = {
            id: `xp-${f}`,
            label: label(f),
            value: values[f],
            maxLength: LIMITS[f],
            error: errors[f],
            placeholder: f === "period" ? "jan. 2026 — atual" : undefined,
            required: f !== "location",
            onChange: (e: { currentTarget: { value: string } }) => {
              const value = e.currentTarget.value;
              setValues((v) => ({ ...v, [f]: value }));
              if (errors[f]) setErrors((x) => ({ ...x, [f]: undefined }));
            },
          };
          return f === "summary" ? (
            <Field key={f} as="textarea" rows={3} {...common} />
          ) : (
            <Field key={f} {...common} />
          );
        })}
        {kind === "work" && (
          <label className="body muted">
            <input type="checkbox" checked={current} onChange={(e) => setCurrent(e.currentTarget.checked)} /> É minha
            posição atual
          </label>
        )}
        <div className="dialog__actions">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" icon="plus" loading={loading}>
            Adicionar
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
