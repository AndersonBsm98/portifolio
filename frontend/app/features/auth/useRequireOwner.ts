import { useCallback } from "react";
import { useSession } from "./useSession";

/**
 * Envolve ações de estúdio (FR-026; tasks.md T074): com sessão válida executa; sem ela abre o
 * login e não executa. A tela não é desmontada, então o que estava em edição continua lá e a
 * ação pode ser repetida depois de entrar.
 *
 *   const requireOwner = useRequireOwner();
 *   <Button onClick={requireOwner(save)}>Salvar alterações</Button>
 */
export function useRequireOwner() {
  const { status, expiresAt, openLogin } = useSession();
  return useCallback(
    <A extends unknown[]>(action: (...args: A) => unknown) =>
      (...args: A): void => {
        const valid = status === "owner" && expiresAt !== null && expiresAt > Date.now();
        if (!valid) {
          openLogin();
          return;
        }
        void action(...args);
      },
    [status, expiresAt, openLogin],
  );
}
