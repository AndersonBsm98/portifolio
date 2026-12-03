import { useContext } from "react";
import { SessionContext, type SessionApi } from "./SessionProvider";

export function useSession(): SessionApi {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession precisa estar dentro de <SessionProvider>");
  return ctx;
}
