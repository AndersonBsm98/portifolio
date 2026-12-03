import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ProjectPrivate } from "@/api/types";
import { diffPatch, formFromProject, validateForm, type FormErrors, type ProjectForm } from "@/lib/validation";

export interface ProjectDraft {
  form: ProjectForm;
  set: <K extends keyof ProjectForm>(field: K, value: ProjectForm[K]) => void;
  /** Há diferença entre o formulário e o projeto salvo. */
  dirty: boolean;
  patch: ReturnType<typeof diffPatch>;
  /** Erros do cliente (mostrados depois de tentar salvar) + erros do backend por campo. */
  errors: FormErrors;
  /** Valida e liga a exibição dos erros; devolve os erros encontrados. */
  check: () => FormErrors;
  setServerErrors: (errors: FormErrors) => void;
  /** Volta ao estado salvo (ou ao projeto informado). */
  reset: (project?: ProjectPrivate) => void;
}

/**
 * Estado de edição dos dados do projeto (FR-032, FR-033; tasks.md T086). Quando o projeto é relido
 * sem alterações locais, o formulário acompanha; com alterações, elas são preservadas.
 */
export function useProjectDraft(project: ProjectPrivate): ProjectDraft {
  const [base, setBase] = useState(project);
  const [form, setForm] = useState<ProjectForm>(() => formFromProject(project));
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});

  const patch = useMemo(() => diffPatch(base, form), [base, form]);
  const dirty = Object.keys(patch).length > 0;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  // Projeto relido (salvar, polling, outra aba): atualiza a base; o formulário só sem alterações.
  useEffect(() => {
    setBase(project);
    if (!dirtyRef.current) setForm(formFromProject(project));
  }, [project]);

  const set = useCallback(<K extends keyof ProjectForm>(field: K, value: ProjectForm[K]) => {
    setForm((f) => ({ ...f, [field]: value }));
    setServerErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
  }, []);

  const check = useCallback(() => {
    setShowErrors(true);
    return validateForm(form);
  }, [form]);

  const reset = useCallback(
    (next?: ProjectPrivate) => {
      const p = next ?? base;
      setBase(p);
      setForm(formFromProject(p));
      setShowErrors(false);
      setServerErrors({});
    },
    [base],
  );

  const errors = useMemo(() => ({ ...(showErrors ? validateForm(form) : {}), ...stripEmpty(serverErrors) }), [showErrors, form, serverErrors]);

  return { form, set, dirty, patch, errors, check, setServerErrors, reset };
}

function stripEmpty(e: FormErrors): FormErrors {
  return Object.fromEntries(Object.entries(e).filter(([, v]) => Boolean(v))) as FormErrors;
}
