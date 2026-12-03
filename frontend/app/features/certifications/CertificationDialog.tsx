import { useRef, useState, type FormEvent } from "react";
import { api, isApiError, type Certification } from "@/api";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import "@/features/projects/NewProjectDialog.css";
import { useRequireOwner } from "@/features/auth/useRequireOwner";
import { errorMessage } from "@/lib/errors";
import "./CertificationDialog.css";
import {
  CERTIFICATION_LIMITS,
  toInput,
  validateCertification,
  type CertificationErrors,
  type CertificationForm,
} from "./validation";

const MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];
const ORDER = ["name", "issued", "credential_url", "issuer", "type"] as const;

export interface CertificationDialogProps {
  /** Item em edição; `null` adiciona um novo. */
  item: Certification | null;
  onClose: () => void;
  onSaved: (item: Certification) => void;
  /** O item em edição já não existe no servidor. */
  onMissing: (id: string) => void;
}

/** Adicionar e editar (US2 e US3). Montado só enquanto aberto. */
export function CertificationDialog({ item, onClose, onSaved, onMissing }: CertificationDialogProps) {
  const toast = useToast();
  const requireOwner = useRequireOwner();
  const [form, setForm] = useState<CertificationForm>({
    name: item?.name ?? "",
    month: item?.issued.slice(5) ?? "",
    year: item?.issued.slice(0, 4) ?? "",
    credential_url: item?.credential_url ?? "",
    issuer: item?.issuer ?? "",
    type: item?.type ?? "",
  });
  const [errors, setErrors] = useState<CertificationErrors>({});
  const [loading, setLoading] = useState(false);
  // Trava síncrona: dois cliques antes do re-render enviam uma vez só.
  const sending = useRef(false);

  const showErrors = (found: CertificationErrors): boolean => {
    setErrors(found);
    const first = ORDER.find((f) => found[f]);
    if (!first) return false;
    document.getElementById(first === "issued" ? "cert-month" : `cert-${first}`)?.focus();
    return true;
  };

  const submit = async () => {
    if (sending.current) return;
    const input = toInput(form);
    if (showErrors(validateCertification(input))) return;
    sending.current = true;
    setLoading(true);
    try {
      onSaved(item ? await api.certifications.update(item.id, input) : await api.certifications.create(input));
      toast.success(item ? "Certificação atualizada" : "Certificação adicionada");
      onClose();
    } catch (err) {
      sending.current = false;
      setLoading(false);
      // Sessão inválida: o login abre sozinho e o formulário continua preenchido.
      if (isApiError(err) && err.code === "UNAUTHORIZED") return;
      if (item && isApiError(err) && err.code === "CERTIFICATION_NOT_FOUND") {
        toast.error(errorMessage(err));
        onMissing(item.id);
        onClose();
        return;
      }
      if (isApiError(err) && err.code === "VALIDATION_ERROR") {
        const known = (err.details ?? []).filter((d) => (ORDER as readonly string[]).includes(d.field));
        showErrors(Object.fromEntries(known.map((d) => [d.field, d.issue])));
      }
      toast.error(errorMessage(err));
    }
  };

  const bind = (f: keyof typeof CERTIFICATION_LIMITS) => ({
    id: `cert-${f}`,
    value: form[f],
    maxLength: CERTIFICATION_LIMITS[f],
    error: errors[f],
    onChange: (e: { currentTarget: { value: string } }) => {
      const value = e.currentTarget.value;
      setForm((v) => ({ ...v, [f]: value }));
      setErrors((x) => ({ ...x, [f]: undefined }));
    },
  });
  const setDate = (patch: Partial<Pick<CertificationForm, "month" | "year">>) => {
    setForm((v) => ({ ...v, ...patch }));
    setErrors((x) => ({ ...x, issued: undefined }));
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
      icon={item ? "edit" : "plus"}
      title={item ? "Editar certificação" : "Adicionar certificação"}
      closeOnVeil={false}
    >
      <form className="col newproj" onSubmit={onSubmit} noValidate>
        <Field label="Nome" required {...bind("name")} />
        <div role="group" aria-label="Data de emissão" className="certdate">
          <div className={errors.issued ? "field is-err" : "field"}>
            <label className="label muted" htmlFor="cert-month">
              Mês de emissão
            </label>
            <select
              id="cert-month"
              className="input"
              value={form.month}
              required
              aria-invalid={errors.issued ? true : undefined}
              aria-describedby={errors.issued ? "cert-year-err" : undefined}
              onChange={(e) => setDate({ month: e.currentTarget.value })}
            >
              <option value="">Selecione</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={String(i + 1).padStart(2, "0")}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <Field
            id="cert-year"
            label="Ano"
            inputMode="numeric"
            required
            value={form.year}
            error={errors.issued}
            onChange={(e) => setDate({ year: e.currentTarget.value })}
          />
        </div>
        <Field label="Link da credencial (opcional)" type="url" placeholder="https://" {...bind("credential_url")} />
        <Field label="Emissor (opcional)" {...bind("issuer")} />
        <Field label="Tipo (opcional)" {...bind("type")} />
        <div className="dialog__actions">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" icon={item ? "check" : "plus"} loading={loading}>
            {item ? "Salvar" : "Adicionar"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
