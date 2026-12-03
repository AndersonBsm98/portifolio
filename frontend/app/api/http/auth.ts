/** Autenticação no backend real (contrato rotas 1 e 2; tasks.md T070). */
import { request } from "../http";
import type { AuthApi, Me, TokenResponse } from "../types";

export const auth: AuthApi = {
  /** `POST /auth/login` com `{ username, password }`. O corpo nunca é registrado. */
  login(username, password, opts) {
    return request<TokenResponse>("/auth/login", {
      method: "POST",
      body: { username, password },
      signal: opts?.signal,
    });
  },

  /** `GET /auth/me` com Bearer: confirma que a sessão ainda vale. */
  me(opts) {
    return request<Me>("/auth/me", { auth: true, signal: opts?.signal });
  },
};
