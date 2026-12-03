import { createContext, lazy, Suspense, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useRequireOwner } from "@/features/auth/useRequireOwner";

// Carregado só quando o proprietário abre o diálogo (plano §11).
const NewProjectDialog = lazy(() => import("./NewProjectDialog"));

interface NewProjectApi {
  /** Abre "Novo projeto" (ou o login, sem sessão válida). */
  open: () => void;
}

const NewProjectContext = createContext<NewProjectApi | null>(null);

/** Um único diálogo "Novo projeto", aberto pelo canto superior e pelo card tracejado (FR-029). */
export function NewProjectProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const requireOwner = useRequireOwner();

  const openDialog = useCallback(() => {
    requireOwner(() => {
      setMounted(true);
      setOpen(true);
    })();
  }, [requireOwner]);

  const value = useMemo(() => ({ open: openDialog }), [openDialog]);

  return (
    <NewProjectContext.Provider value={value}>
      {children}
      {mounted && (
        <Suspense fallback={null}>
          <NewProjectDialog open={open} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </NewProjectContext.Provider>
  );
}

export function useNewProject(): NewProjectApi {
  const ctx = useContext(NewProjectContext);
  if (!ctx) throw new Error("useNewProject precisa estar dentro de <NewProjectProvider>");
  return ctx;
}
