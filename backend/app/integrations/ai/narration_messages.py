"""Mensagens em pt-BR dos motivos de falha da geração (contrato da API §7). Sem detalhes internos."""

JOB_ERROR_MESSAGES: dict[str, str] = {
    "KEY_MISSING": "Chave do Gemini ausente ou inválida. Confira GEMINI_API_KEY no servidor.",
    "KEY_INVALID": "Chave do Gemini ausente ou inválida. Confira GEMINI_API_KEY no servidor.",
    "PERMISSION_DENIED": "A chave do Gemini não tem permissão para este recurso.",
    "MODEL_UNAVAILABLE": "Nenhum modelo gratuito do Gemini está disponível para esta chave.",
    "NO_FREE_MODEL": "Nenhum modelo gratuito do Gemini está disponível para esta chave.",
    "BILLING_REQUIRED": "O Google exigiu faturamento. A geração foi interrompida (só o plano gratuito é usado).",
    "RATE_LIMITED": "Limite de requisições por minuto do Gemini atingido. Aguarde um minuto e tente de novo.",
    "QUOTA_EXHAUSTED": "Cota gratuita do Gemini esgotada. Tente depois da meia-noite (horário do Pacífico).",
    "TIMEOUT": "O Gemini demorou mais que o limite. Tente de novo.",
    "FILE_PROCESSING_TIMEOUT": "O Gemini demorou mais que o limite. Tente de novo.",
    "CONNECTION_FAILED": "Falha de comunicação com o Gemini. Tente de novo.",
    "SERVER_ERROR": "Falha de comunicação com o Gemini. Tente de novo.",
    "API_ERROR": "Falha de comunicação com o Gemini. Tente de novo.",
    "VIDEO_NOT_FOUND": "O vídeo do projeto não foi encontrado. Envie o vídeo de novo.",
    "VIDEO_FORMAT": "O vídeo não pôde ser usado pelo Gemini (formato ou duração).",
    "VIDEO_TOO_LONG": "O vídeo não pôde ser usado pelo Gemini (formato ou duração).",
    "TOKEN_LIMIT": "O vídeo não pôde ser usado pelo Gemini (formato ou duração).",
    "UPLOAD_FAILED": "Falha ao enviar o vídeo ao Gemini. Tente de novo.",
    "FILE_PROCESSING_FAILED": "O Gemini não conseguiu processar o vídeo.",
    "EMPTY_RESPONSE": "O Gemini devolveu uma resposta incompleta. Tente de novo.",
    "TRUNCATED": "O Gemini devolveu uma resposta incompleta. Tente de novo.",
    "INVALID_JSON": "O Gemini devolveu uma resposta incompleta. Tente de novo.",
    "BLOCKED": "O Gemini bloqueou a resposta pelos filtros de segurança.",
    "TIMESTAMPS_INCONSISTENT": "A narração gerada tinha horários ou formato inválidos. Tente de novo.",
    "VALIDATION_FAILED": "A narração gerada tinha horários ou formato inválidos. Tente de novo.",
    "PERSISTENCE_FAILED": "A narração foi gerada, mas não pôde ser salva. Tente de novo.",
    "INTERRUPTED": "A geração foi interrompida (o servidor reiniciou). Tente de novo.",
}

GENERIC_MESSAGE = "A geração da narração falhou. Tente de novo."


def message_for(code: str | None) -> str | None:
    if not code:
        return None
    return JOB_ERROR_MESSAGES.get(code, GENERIC_MESSAGE)
