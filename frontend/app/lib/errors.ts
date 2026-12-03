/**
 * Erros → texto em pt-BR e ação seguinte (contracts/api-consumption.md §3 e §3.1; FR-051, SC-007).
 *
 * Regra: a `message` do backend (pt-BR) é usada quando existir e não parecer técnica; senão, o
 * texto da tabela. Erro inesperado (INTERNAL_ERROR, código desconhecido) mostra o código de
 * referência da requisição (`X-Request-ID`) e nunca o detalhe técnico.
 */
import { isApiError } from "@/api/http";
import type { ApiErrorCode, JobError } from "@/api/types";

/** O que a interface faz em seguida. */
export const ERROR_ACTIONS = [
  "retry", // "Tentar de novo"
  "login", // abre o diálogo de login
  "wait", // aguarda `retryAfterSeconds` (botão desabilitado)
  "fix-fields", // erros por campo a partir de `details`
  "not-found", // página "Não encontrado" ou toast + volta a Projetos
  "publish-checklist", // lista de pendências com link para o campo/painel
  "reload", // relê o projeto para mostrar o estado real (FR-052)
  "unpublish", // oferece "Despublicar"
  "confirm-overwrite", // confirmação de regerar
  "upload-video", // leva ao envio de vídeo
  "edit-narration", // leva ao editor da apresentação
  "choose-file", // escolher outro arquivo de vídeo
  "reload-media", // recarrega a mídia
  "none", // nada a fazer pela interface (ex.: configuração do servidor)
] as const;
export type ErrorAction = (typeof ERROR_ACTIONS)[number];

export interface ErrorInfo {
  /** Código do contrato, `NETWORK_ERROR` ou `UNKNOWN`. */
  code: ApiErrorCode | "NETWORK_ERROR" | "UNKNOWN";
  message: string;
  action: ErrorAction;
  /** Para `TOO_MANY_ATTEMPTS`: segundos até poder tentar de novo. */
  retryAfterSeconds?: number;
}

const maxVideoMb = Number(import.meta.env.VITE_MAX_VIDEO_SIZE_MB) || 500;
const maxVideoMinutes = Math.round((Number(import.meta.env.VITE_MAX_VIDEO_DURATION_SECONDS) || 600) / 60);

const IN_PROGRESS = "Já existe um processamento em andamento.";

/** Tabela do contrato §3: texto padrão e ação por código. */
const TABLE: Record<ApiErrorCode, { text: string; action: ErrorAction }> = {
  VALIDATION_ERROR: { text: "Alguns campos precisam de ajuste. Confira os destaques.", action: "fix-fields" },
  INVALID_CREDENTIALS: { text: "Usuário ou senha inválidos.", action: "fix-fields" },
  TOO_MANY_ATTEMPTS: { text: "Muitas tentativas. Tente de novo em alguns minutos.", action: "wait" },
  UNAUTHORIZED: { text: "Sua sessão terminou. Entre de novo para continuar.", action: "login" },
  PROJECT_NOT_FOUND: { text: "Projeto não encontrado. Ele pode ter sido removido.", action: "not-found" },
  ALREADY_PUBLISHED: { text: "Este projeto já está publicado.", action: "reload" },
  // Não é mais emitido pelo backend desde a feature 006 (gerar só escreve a narração em revisão).
  PROJECT_PUBLISHED: { text: "Despublique o projeto para gerar uma nova apresentação.", action: "unpublish" },
  PUBLISH_VALIDATION_FAILED: { text: "Ainda faltam itens para publicar o projeto.", action: "publish-checklist" },
  JOB_IN_PROGRESS: { text: IN_PROGRESS, action: "reload" },
  UPLOAD_IN_PROGRESS: { text: IN_PROGRESS, action: "reload" },
  NARRATION_IN_PROGRESS: { text: IN_PROGRESS, action: "reload" },
  AUDIO_IN_PROGRESS: { text: IN_PROGRESS, action: "reload" },
  NARRATION_EXISTS: {
    text: "Já existe uma narração em revisão. Gerar de novo a substitui.",
    action: "confirm-overwrite",
  },
  NARRATION_TEXT_REQUIRED: { text: "Escreva ou gere a apresentação antes do áudio.", action: "edit-narration" },
  VIDEO_REQUIRED: { text: "Envie o vídeo primeiro.", action: "upload-video" },
  VIDEO_TOO_LARGE: { text: `O vídeo passa de ${maxVideoMb} MB.`, action: "choose-file" },
  VIDEO_TOO_LONG: { text: `O vídeo passa de ${maxVideoMinutes} minutos.`, action: "choose-file" },
  VIDEO_INVALID: { text: "Não foi possível ler o vídeo. Verifique se o arquivo está íntegro.", action: "choose-file" },
  UNSUPPORTED_MEDIA: { text: "Envie um arquivo MP4.", action: "choose-file" },
  RANGE_NOT_SATISFIABLE: { text: "Não foi possível continuar a reprodução. Recarregando a mídia.", action: "reload-media" },
  AI_DAILY_LIMIT: { text: "Limite diário de gerações atingido. Tente de novo amanhã.", action: "retry" },
  AI_UNAVAILABLE: { text: "O serviço de IA está indisponível agora. Tente de novo em instantes.", action: "retry" },
  TTS_UNAVAILABLE: { text: "A geração de voz está indisponível agora.", action: "retry" },
  AI_NOT_CONFIGURED: { text: "A narração por IA não está configurada no servidor.", action: "none" },
  NARRATION_SEGMENT_COUNT: {
    text: "A edição não pode criar nem excluir segmentos. Para mudar a estrutura, gere de novo.",
    action: "fix-fields",
  },
  NARRATION_DRAFT_REQUIRED: {
    text: "Não há narração para editar ou aprovar. Gere uma narração primeiro.",
    action: "reload",
  },
  NARRATION_SEGMENTED: { text: "A narração é editada por segmentos.", action: "reload" },
  CERTIFICATION_NOT_FOUND: { text: "Certificação não encontrada. Ela pode já ter sido excluída.", action: "reload" },
  EXPERIENCE_NOT_FOUND: { text: "Item não encontrado. Ele pode já ter sido excluído.", action: "reload" },
  INTERNAL_ERROR: { text: "Erro inesperado.", action: "retry" },
};

/** Motivos de falha de job (contrato §3.1). Todos acompanham "Tentar de novo". */
const COMMS = "Falha de comunicação com o Gemini. Tente de novo.";
const INCOMPLETE = "O Gemini devolveu uma resposta incompleta. Tente de novo.";
const NO_MODEL = "Nenhum modelo gratuito do Gemini está disponível para esta chave.";
const BAD_KEY = "Chave do Gemini ausente ou inválida. Confira GEMINI_API_KEY no servidor.";
const BAD_VIDEO = "O vídeo não pôde ser usado pelo Gemini (formato ou duração).";
const BAD_TIMES = "A narração gerada tinha horários ou formato inválidos. Tente de novo.";
const TOO_SLOW = "O Gemini demorou mais que o limite. Tente de novo.";

const JOB_TEXT: Record<JobError, string> = {
  TIMEOUT: "A geração passou do tempo máximo. Tente de novo.",
  INTERRUPTED: "A geração foi interrompida porque o servidor reiniciou.",
  AI_UNAVAILABLE: "O serviço de IA ficou indisponível durante a geração.",
  INVALID_OUTPUT: "A IA devolveu um texto inválido.",
  VIDEO_UNREADABLE: "Não foi possível analisar o vídeo.",
  TTS_FAILED: "Não foi possível gerar o áudio.",
  // feature 006 — Gemini (contrato narration-api §7)
  KEY_MISSING: BAD_KEY,
  KEY_INVALID: BAD_KEY,
  PERMISSION_DENIED: "A chave do Gemini não tem permissão para este recurso.",
  MODEL_UNAVAILABLE: NO_MODEL,
  NO_FREE_MODEL: NO_MODEL,
  BILLING_REQUIRED: "O Google exigiu faturamento. A geração foi interrompida (só o plano gratuito é usado).",
  RATE_LIMITED: "Limite de requisições por minuto do Gemini atingido. Aguarde um minuto e tente de novo.",
  QUOTA_EXHAUSTED: "Cota gratuita do Gemini esgotada. Tente depois da meia-noite (horário do Pacífico).",
  FILE_PROCESSING_TIMEOUT: TOO_SLOW,
  CONNECTION_FAILED: COMMS,
  SERVER_ERROR: COMMS,
  API_ERROR: COMMS,
  VIDEO_NOT_FOUND: "O vídeo do projeto não foi encontrado. Envie o vídeo de novo.",
  VIDEO_FORMAT: BAD_VIDEO,
  VIDEO_TOO_LONG: BAD_VIDEO,
  TOKEN_LIMIT: BAD_VIDEO,
  UPLOAD_FAILED: "Falha ao enviar o vídeo ao Gemini. Tente de novo.",
  FILE_PROCESSING_FAILED: "O Gemini não conseguiu processar o vídeo.",
  EMPTY_RESPONSE: INCOMPLETE,
  TRUNCATED: INCOMPLETE,
  INVALID_JSON: INCOMPLETE,
  BLOCKED: "O Gemini bloqueou a resposta pelos filtros de segurança.",
  TIMESTAMPS_INCONSISTENT: BAD_TIMES,
  VALIDATION_FAILED: BAD_TIMES,
  PERSISTENCE_FAILED: "A narração foi gerada, mas não pôde ser salva. Tente de novo.",
};

const UNEXPECTED = "Erro inesperado. Tente de novo em instantes.";
const NETWORK = "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.";

/** Mensagens que não podem ser mostradas: nomes de exceção, códigos, JSON, HTML. */
const TECHNICAL = /Traceback|Exception|\b\w+Error\b|\b[A-Z]+_[A-Z_]+\b|[{}<>]|\bstack\b|\bundefined\b|\bnull\b/;

function isKnownCode(code: string): code is ApiErrorCode {
  return Object.prototype.hasOwnProperty.call(TABLE, code);
}

function withReference(requestId: string | undefined): string {
  return requestId ? `Erro inesperado. Código de referência: ${requestId}` : UNEXPECTED;
}

/** Texto e ação para qualquer erro lançado pelo cliente de API (ou outro). */
export function errorInfo(err: unknown): ErrorInfo {
  if (!isApiError(err)) return { code: "UNKNOWN", message: UNEXPECTED, action: "retry" };

  if (err.code === "NETWORK_ERROR") return { code: "NETWORK_ERROR", message: NETWORK, action: "retry" };
  if (!isKnownCode(err.code)) return { code: "UNKNOWN", message: withReference(err.requestId), action: "retry" };

  const code = err.code;
  const row = TABLE[code];

  if (code === "INTERNAL_ERROR") return { code, message: withReference(err.requestId), action: row.action };

  if (code === "TOO_MANY_ATTEMPTS") {
    const seconds = err.retryAfterSeconds;
    const message =
      seconds && seconds > 0 ? `Muitas tentativas. Tente de novo em ${Math.ceil(seconds / 60)} min.` : row.text;
    return { code, message, action: row.action, ...(seconds ? { retryAfterSeconds: seconds } : {}) };
  }

  if (code === "VIDEO_INVALID" && err.details?.some((d) => d.issue === "codec")) {
    return { code, message: "O vídeo precisa estar em H.264. Exporte de novo nesse formato.", action: row.action };
  }

  const backend = err.message.trim();
  const message = backend && !TECHNICAL.test(backend) ? backend : row.text;
  return { code, message, action: row.action };
}

/** Só o texto (para toasts e erros de campo). */
export function errorMessage(err: unknown): string {
  return errorInfo(err).message;
}

/**
 * Texto do motivo de falha de um job de narração ou áudio (contrato §3.1). Quando a API envia a
 * mensagem pronta (`narration_error_message`, feature 006) e ela não parece técnica, ela vence.
 */
export function jobErrorMessage(code: JobError | null | undefined, serverMessage?: string | null): string {
  const server = serverMessage?.trim();
  if (server && !TECHNICAL.test(server)) return server;
  if (code && Object.prototype.hasOwnProperty.call(JOB_TEXT, code)) return JOB_TEXT[code];
  return "A geração falhou.";
}
