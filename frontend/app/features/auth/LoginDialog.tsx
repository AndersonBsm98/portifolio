import { useContext, useEffect, useState, type FormEvent } from "react";
import { isApiError } from "@/api";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { errorInfo } from "@/lib/errors";
import { SessionContext } from "./SessionProvider";
import "./LoginDialog.css";

export interface LoginDialogProps {
  open: boolean;
  onClose: () => void;
}

const INVALID = "Usuário ou senha inválidos.";

/** Minutos restantes de bloqueio, arredondados para cima. */
function minutesLeft(until: number, now: number): number {
  return Math.max(1, Math.ceil((until - now) / 60_000));
}

/** "Entrar no estúdio" (DV-01, FR-023, FR-024). Montado pelo `SessionProvider`. */
export function LoginDialog({ open, onClose }: LoginDialogProps) {
  const session = useContext(SessionContext);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [userError, setUserError] = useState<string | null>(null);
  const [passError, setPassError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const lockedUntil = session?.lockedUntil ?? 0;
  const locked = lockedUntil > now;

  // Ao abrir: limpa a senha e os erros; mantém o usuário digitado.
  useEffect(() => {
    if (!open) return;
    setPassword("");
    setUserError(null);
    setPassError(null);
    setFormError(null);
    setLoading(false);
    setNow(Date.now());
  }, [open]);

  // Relógio do bloqueio: libera o botão quando o tempo acaba.
  useEffect(() => {
    if (!open || lockedUntil <= Date.now()) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [open, lockedUntil]);

  if (!session) return null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading || locked) return;
    const u = username.trim();
    const missingUser = u ? null : "Informe o usuário.";
    const missingPass = password ? null : "Informe a senha.";
    setUserError(missingUser);
    setPassError(missingPass);
    setFormError(null);
    if (missingUser || missingPass) {
      document.getElementById(missingUser ? "login-user" : "login-pass")?.focus();
      return;
    }
    setLoading(true);
    try {
      await session.login(u, password);
      setPassword("");
    } catch (err) {
      setLoading(false);
      setPassword("");
      if (isApiError(err) && err.code === "TOO_MANY_ATTEMPTS") {
        const seconds = err.retryAfterSeconds ?? 900;
        session.setLockedUntil(Date.now() + seconds * 1000);
        setNow(Date.now());
        // O botão fica desabilitado: o foco vai para o campo que mostra o bloqueio.
        document.getElementById("login-pass")?.focus();
        return;
      }
      if (isApiError(err) && (err.code === "INVALID_CREDENTIALS" || err.status === 401)) {
        setPassError(INVALID);
      } else {
        setFormError(errorInfo(err).message);
      }
      document.getElementById("login-pass")?.focus();
    }
  };

  const lockMessage = locked
    ? `Acesso temporariamente bloqueado. Muitas tentativas. Tente de novo em ${minutesLeft(lockedUntil, now)} min.`
    : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon="lock"
      title="Entrar no estúdio"
      description="Acesso restrito a usuários cadastrados. Depois de entrar você pode criar projetos e enviar vídeos."
    >
      <form className="col login" onSubmit={submit} noValidate>
        <Field
          id="login-user"
          label="Usuário"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={username}
          error={userError}
          onChange={(e) => {
            setUsername(e.currentTarget.value);
            if (userError) setUserError(null);
          }}
        />
        <Field
          id="login-pass"
          label="Senha"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          error={passError ?? lockMessage}
          onChange={(e) => {
            setPassword(e.currentTarget.value);
            if (passError) setPassError(null);
          }}
        />
        {formError && (
          <p className="hint err" role="alert">
            {formError}
          </p>
        )}
        <Button type="submit" block icon="login" iconSize={18} loading={loading} disabled={locked}>
          Entrar
        </Button>
      </form>
      <p className="mono subtle center login__foot">Sem cadastro público · contas criadas pelo administrador</p>
    </Dialog>
  );
}
