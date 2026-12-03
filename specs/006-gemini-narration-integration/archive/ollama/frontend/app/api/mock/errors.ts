/** Erros do mock com os mesmos códigos e mensagens do contrato §6. */
import { ApiError } from "../http";
import type { ApiErrorCode, ErrorDetail } from "../types";

let counter = 0;

export function mockError(
  status: number,
  code: ApiErrorCode,
  message: string,
  extra: { details?: ErrorDetail[]; retryAfterSeconds?: number } = {},
): ApiError {
  counter += 1;
  return new ApiError({
    status,
    code,
    message,
    details: extra.details,
    retryAfterSeconds: extra.retryAfterSeconds,
    requestId: `mock-${counter.toString(16).padStart(6, "0")}`,
  });
}

export const notFound = (): ApiError => mockError(404, "PROJECT_NOT_FOUND", "Projeto não encontrado.");
export const unauthorized = (): ApiError => mockError(401, "UNAUTHORIZED", "Não autenticado.");
