import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/http";
import { API_ERROR_CODES, JOB_ERRORS } from "@/api/types";
import { ERROR_ACTIONS, errorInfo, errorMessage, jobErrorMessage } from "@/lib/errors";

/** Sinais de texto técnico que nunca podem chegar ao usuário (SC-007). */
const TECHNICAL = /\b(HTTP|status|undefined|null|NaN|Error|Exception|stack|JSON|fetch|[A-Z]+_[A-Z_]+)\b|\{|\}/;

function apiError(code: string, message = "", extra: Partial<ConstructorParameters<typeof ApiError>[0]> = {}) {
  return new ApiError({ status: 400, code, message, ...extra });
}

describe("errorInfo: os 30 códigos do contrato (24 + 4 da feature 006 + 1 da trajetória + 1 da 007)", () => {
  it.each(API_ERROR_CODES)("%s tem texto em pt-BR e ação seguinte", (code) => {
    const info = errorInfo(apiError(code, "", { requestId: "req-123", retryAfterSeconds: 120 }));
    expect(info.code).toBe(code);
    expect(info.message.trim().length).toBeGreaterThan(10);
    // Só o código de referência (INTERNAL_ERROR) pode aparecer além do texto em português.
    expect(info.message.replace("req-123", "")).not.toMatch(TECHNICAL);
    expect(ERROR_ACTIONS).toContain(info.action);
  });

  it("cobre exatamente os 30 códigos", () => {
    expect(API_ERROR_CODES).toHaveLength(30);
  });
});

describe("errorInfo: textos e ações específicos", () => {
  it("usa a message do backend quando houver (FR-051)", () => {
    expect(errorMessage(apiError("VIDEO_REQUIRED", "Envie o vídeo antes de narrar."))).toBe(
      "Envie o vídeo antes de narrar.",
    );
  });

  it("sem message do backend, usa o texto da tabela", () => {
    expect(errorMessage(apiError("VIDEO_REQUIRED"))).toBe("Envie o vídeo primeiro.");
    expect(errorMessage(apiError("INVALID_CREDENTIALS"))).toBe("Usuário ou senha inválidos.");
    expect(errorInfo(apiError("UNAUTHORIZED")).action).toBe("login");
    expect(errorInfo(apiError("NARRATION_EXISTS")).action).toBe("confirm-overwrite");
    expect(errorInfo(apiError("PROJECT_PUBLISHED")).action).toBe("unpublish");
    expect(errorInfo(apiError("JOB_IN_PROGRESS")).action).toBe("reload");
    expect(errorInfo(apiError("VALIDATION_ERROR")).action).toBe("fix-fields");
  });

  it("TOO_MANY_ATTEMPTS informa os minutos de espera", () => {
    const info = errorInfo(apiError("TOO_MANY_ATTEMPTS", "", { status: 429, retryAfterSeconds: 150 }));
    expect(info.message).toBe("Muitas tentativas. Tente de novo em 3 min.");
    expect(info.action).toBe("wait");
    expect(info.retryAfterSeconds).toBe(150);
  });

  it("VIDEO_INVALID diferencia codec dos demais problemas", () => {
    const codec = apiError("VIDEO_INVALID", "", { details: [{ field: "file", issue: "codec" }] });
    expect(errorMessage(codec)).toBe("O vídeo precisa estar em H.264. Exporte de novo nesse formato.");
    expect(errorMessage(apiError("VIDEO_INVALID"))).toBe(
      "Não foi possível ler o vídeo. Verifique se o arquivo está íntegro.",
    );
  });

  it("INTERNAL_ERROR mostra o código de referência e nunca a message técnica", () => {
    const err = apiError("INTERNAL_ERROR", "Traceback (most recent call last)", { status: 500, requestId: "abc-42" });
    expect(errorMessage(err)).toBe("Erro inesperado. Código de referência: abc-42");
  });

  it("erro de rede e erro desconhecido viram 'Erro inesperado' sem detalhe técnico", () => {
    const network = new ApiError({ status: 0, code: "NETWORK_ERROR", message: "" });
    expect(errorMessage(network)).toMatch(/^Não foi possível falar com o servidor/);
    expect(errorInfo(network).action).toBe("retry");
    expect(errorMessage(new TypeError("Failed to fetch"))).toBe("Erro inesperado. Tente de novo em instantes.");
    expect(errorMessage(apiError("SOMETHING_NEW", "", { requestId: "r1" }))).toBe(
      "Erro inesperado. Código de referência: r1",
    );
  });

  it("ignora message do backend que pareça técnica", () => {
    expect(errorMessage(apiError("VIDEO_REQUIRED", "ValueError: video_path is None"))).toBe("Envie o vídeo primeiro.");
  });
});

describe("jobErrorMessage: motivos de falha de job", () => {
  it.each(JOB_ERRORS)("%s tem texto em pt-BR", (code) => {
    // O nome da variável do servidor (GEMINI_API_KEY) é parte da mensagem do contrato §7, para o proprietário.
    const text = jobErrorMessage(code).replace("GEMINI_API_KEY", "a chave");
    expect(text.trim().length).toBeGreaterThan(10);
    expect(text).not.toMatch(TECHNICAL);
  });

  it("textos do contrato §3.1", () => {
    expect(jobErrorMessage("TIMEOUT")).toBe("A geração passou do tempo máximo. Tente de novo.");
    expect(jobErrorMessage("QUOTA_EXHAUSTED")).toMatch(/Cota gratuita/);
    expect(jobErrorMessage("TIMEOUT", "Mensagem pronta do servidor.")).toBe("Mensagem pronta do servidor.");
    expect(jobErrorMessage("TIMEOUT", "KeyError: x")).toBe("A geração passou do tempo máximo. Tente de novo.");
    expect(jobErrorMessage("TTS_FAILED")).toBe("Não foi possível gerar o áudio.");
  });

  it("motivo nulo ou desconhecido tem texto genérico", () => {
    expect(jobErrorMessage(null)).toBe("A geração falhou.");
    expect(jobErrorMessage("OUTRO" as never)).toBe("A geração falhou.");
  });
});
