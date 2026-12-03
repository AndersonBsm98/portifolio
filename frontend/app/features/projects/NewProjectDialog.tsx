import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { api, isApiError, type ProjectIcon } from "@/api";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import { errorMessage } from "@/lib/errors";
import { LIMITS, validateDescription, validateTechnologies, validateTitle } from "@/lib/validation";
import { IconPicker } from "./IconPicker";
import { TechInput } from "./TechInput";
import "./NewProjectDialog.css";

type Errors = Partial<Record<"title" | "description" | "technologies" | "icon", string>>;

export interface NewProjectDialogProps {
  open: boolean;
  onClose: () => void;
}

/** "Novo projeto" (DV-12, FR-029): cria o rascunho só ao confirmar e leva à página dele. */
export default function NewProjectDialog({ open, onClose }: NewProjectDialogProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState<ProjectIcon>("layers");
  const [technologies, setTechnologies] = useState<string[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);

  const reset = () => {
    setTitle("");
    setDescription("");
    setIcon("layers");
    setTechnologies([]);
    setErrors({});
    setLoading(false);
  };

  const close = () => {
    if (loading) return;
    reset();
    onClose();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const found: Errors = {};
    const t = validateTitle(title);
    if (t) found.title = t;
    const d = validateDescription(description);
    if (d) found.description = d;
    const te = validateTechnologies(technologies);
    if (te) found.technologies = te;
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(found.title ? "np-title" : found.description ? "np-description" : "np-tech-input")?.focus();
      return;
    }
    setLoading(true);
    try {
      const created = await api.projects.create({ title: title.trim(), description, icon, technologies });
      reset();
      onClose();
      navigate(`/projetos/${created.id}`);
      toast.success("Projeto criado — envie o vídeo");
    } catch (err) {
      setLoading(false);
      if (isApiError(err) && err.code === "VALIDATION_ERROR" && err.details?.length) {
        const fromServer: Errors = {};
        for (const d of err.details) {
          if (d.field in { title: 1, description: 1, technologies: 1, icon: 1 }) {
            fromServer[d.field as keyof Errors] = d.issue.charAt(0).toUpperCase() + d.issue.slice(1);
          }
        }
        setErrors(fromServer);
        return;
      }
      // Sessão inválida: o login abre sozinho e o formulário continua preenchido.
      if (isApiError(err) && err.code === "UNAUTHORIZED") return;
      toast.error(errorMessage(err));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      icon="plus"
      title="Novo projeto"
      description="Crie o rascunho agora; o vídeo e a apresentação vêm depois. Só o título é obrigatório."
      closeOnVeil={false}
    >
      <form className="col newproj" onSubmit={submit} noValidate>
        <Field
          id="np-title"
          label="Título"
          value={title}
          maxLength={LIMITS.titleMax}
          error={errors.title}
          required
          onChange={(e) => {
            setTitle(e.currentTarget.value);
            if (errors.title) setErrors((x) => ({ ...x, title: undefined }));
          }}
        />
        <Field
          id="np-description"
          as="textarea"
          rows={3}
          label="Descrição"
          value={description}
          maxLength={LIMITS.descriptionMax}
          error={errors.description}
          onChange={(e) => setDescription(e.currentTarget.value)}
        />
        <div className="field">
          <span className="label muted" id="np-icon-label">
            Ícone
          </span>
          <IconPicker id="np-icon" value={icon} onChange={setIcon} labelledBy="np-icon-label" />
        </div>
        <TechInput id="np-tech" value={technologies} onChange={setTechnologies} error={errors.technologies} />
        <div className="dialog__actions">
          <Button variant="ghost" size="sm" onClick={close} disabled={loading}>
            Cancelar
          </Button>
          <Button type="submit" size="sm" icon="plus" loading={loading}>
            Criar projeto
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
