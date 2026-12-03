# Contrato da API de narração (feature 006)

**Base**: o contrato REST atual (`specs/001-portfolio-backend/contracts/rest-api.md`). Este documento lista **só o que muda**. Rotas, envelopes de erro (`{ error: { code, message, details } }`) e autenticação (`Authorization: Bearer`) continuam iguais.

As mudanças são **aditivas** para leitura e serão acompanhadas pelo frontend na mesma entrega (FR-029).

Tipos usados neste documento:

```text
Segment  = { start: number, end: number, text: string }          # segundos (resolução 0,1)
Warning  = { code: "SPEECH_RATE_HIGH"|"SPEECH_RATE_LOW"|"LOW_COVERAGE"|"REPETITION",
             segment_index: number|null, detail: string }
NarrationDoc = { language: "pt-BR", duration_seconds: number, segments: Segment[],
                 warnings: Warning[], source: "generated"|"edited", model: string|null,
                 generated_at: string|null }
```

---

## 1. `POST /projects/{id}/narration` — solicitar a geração (muda)

- **Autenticação**: obrigatória. Sem token, a resposta é `401` e o Gemini não é chamado.
- **Corpo**: igual, `{ "overwrite": boolean }`.
  - `overwrite` passa a ser exigido quando já existe um **rascunho** (`narration_draft`). Sem ele, a resposta é `409 NARRATION_EXISTS`.
  - Se o projeto só tiver uma narração aprovada, não é preciso `overwrite`, porque a aprovada não é tocada.
- **Resposta**: `202 JobAccepted`, igual.

**Mudanças nas regras**:

| Situação | Antes | Agora |
|---|---|---|
| Projeto publicado | `409 PROJECT_PUBLISHED` | **permitido** (gera só o rascunho) |
| Configuração incompleta (chave, gratuidade, autorização de envio ou modelo) | `503 AI_UNAVAILABLE` (Ollama fora) | `503 AI_NOT_CONFIGURED`, checado antes do claim e sem rede |
| Vídeo ausente ou upload não pronto | `422 VIDEO_REQUIRED` | igual |
| Geração em andamento | `409 NARRATION_IN_PROGRESS` | igual (claim atômico) |
| Limite diário | `429 AI_DAILY_LIMIT` | igual |

## 2. `GET /projects/{id}/narration` — estado e conteúdo (aditivo)

- **Autenticação**: obrigatória.
- **Resposta**: `NarrationState`. Os campos atuais continuam; os campos novos estão marcados com ➕.

```json
{
  "project_id": "uuid",
  "narration_status": "pending|processing|completed|failed",
  "narration_error": "QUOTA_EXHAUSTED",
  "narration_error_message": "Cota gratuita do Gemini esgotada. Tente depois da meia-noite (horário do Pacífico).",   // ➕
  "narration_stage": "uploading",                       // ➕ null fora de processing
  "narration_started_at": "2026-12-01T22:00:00Z",
  "narration_generated_at": "2026-12-01T22:00:42Z",
  "prompt_version": "gemini-v1",
  "model": "gemini-3.5-flash-lite",                     // ➕
  "metrics": { "elapsed_ms": 41870, "input_tokens": 12544, "output_tokens": 812 },   // ➕ campos podem ser null
  "draft": { "...": "NarrationDoc" },                   // ➕ null se não houver rascunho
  "draft_updated_at": "2026-12-01T22:05:00Z",           // ➕
  "approved": { "...": "NarrationDoc" },                // ➕ null se nunca aprovada
  "approved_at": "2026-12-01T22:06:00Z",                // ➕
  "text": "texto corrido da aprovada (ou Markdown antigo)",
  "audio_status": "none", "audio_error": null, "audio_url": null
}
```

## 3. `PUT /projects/{id}/narration/draft` — salvar a edição (novo)

- **Autenticação**: obrigatória.
- **Corpo**: `{ "segments": Segment[] }`.
- **Base da edição**: é o rascunho atual. Se não houver rascunho, a base é a aprovada, copiada para o rascunho (Clarificação 4).
- **Regras** (FR-032, [data-model §3](../data-model.md)):
  - mesmo número de segmentos da base; senão `422 NARRATION_SEGMENT_COUNT`;
  - por segmento: `start < end`, ordem, sem sobreposição, `end ≤ duração + 1 s`, texto com 1 a 600 caracteres e sem HTML. Qualquer falha → `422 VALIDATION_ERROR`, com `details: [{ "field": "segments[3].end", "issue": "depois do fim do vídeo (00:41.6)" }]`.
- **Efeito**: grava o rascunho com `source = "edited"`, recalcula `warnings` e define `draft_updated_at = now()`. **Não publica nada.**
- **Durante uma geração**: a edição é aceita, e o resultado tardio da geração será descartado (FR-013).
- **Resposta**: `200 NarrationState`.
- **Erros**:
  - `404 PROJECT_NOT_FOUND`;
  - `422 NARRATION_DRAFT_REQUIRED`, quando não há rascunho nem aprovada.

## 4. `POST /projects/{id}/narration/approve` — aprovar (novo)

- **Autenticação**: obrigatória.
- **Corpo**: vazio.
- **Efeito**:
  - `approved = draft`;
  - `approved_at = now()`;
  - `projects.narration_text = assemble_text(draft)`;
  - o rascunho é mantido igual à aprovada, para continuar editável.
- **Projeto publicado**: a aprovação vale para ele, e o visitante passa a ver a nova versão imediatamente.
- **Resposta**: `200 NarrationState`.
- **Erros**:
  - `422 NARRATION_DRAFT_REQUIRED`;
  - `409 NARRATION_IN_PROGRESS`, se houver uma geração em curso, para não aprovar algo que está prestes a ser descartado.

## 5. Leitura pública (aditivo)

`GET /projects` e `GET /projects/{id}` sem token, só para projetos publicados:

```json
"narration": {
  "text": "texto corrido da aprovada (ou Markdown antigo)",
  "audio_url": null,
  "segments": [ { "start": 0.0, "end": 4.0, "text": "..." } ],   // ➕ só da APROVADA; null em narração antiga
  "format": "segments"                                            // ➕ "segments" | "markdown"
}
```

- **Origem dos dados**: o visitante **só** recebe dados persistidos e aprovados, sem rascunho, avisos, modelo nem métricas.
- **Rede**: nenhuma rota pública chama o Gemini (FR-007, SC-008).
- **`audio_url`**: continua existindo para narrações antigas com áudio Piper. Para `format = "segments"`, vale sempre `null`.

## 6. `PATCH /projects/{id}` — campo `narration_text` (muda)

- **Sem aprovada** (narração antiga ou escrita à mão): continua como hoje.
- **Com aprovada**: `409 NARRATION_SEGMENTED` ("A narração é editada por segmentos.").

## 7. Novos códigos de erro e mensagens (pt-BR)

### Erros HTTP

| Código | HTTP | Mensagem |
|---|---|---|
| `AI_NOT_CONFIGURED` | 503 | "A narração por IA não está configurada no servidor." `details` indica o item: `key`, `free_tier`, `upload_authorization` ou `model` |
| `NARRATION_SEGMENT_COUNT` | 422 | "A edição não pode criar nem excluir segmentos. Para mudar a estrutura, gere de novo." |
| `NARRATION_DRAFT_REQUIRED` | 422 | "Não há narração para editar ou aprovar. Gere uma narração primeiro." |
| `NARRATION_SEGMENTED` | 409 | "A narração é editada por segmentos." |

### Motivos de falha do job (`narration_error`)

O campo `narration_error_message` traz a mensagem já pronta para o usuário.

| Código | Mensagem |
|---|---|
| `KEY_MISSING` / `KEY_INVALID` | "Chave do Gemini ausente ou inválida. Confira GEMINI_API_KEY no servidor." |
| `PERMISSION_DENIED` | "A chave do Gemini não tem permissão para este recurso." |
| `MODEL_UNAVAILABLE` / `NO_FREE_MODEL` | "Nenhum modelo gratuito do Gemini está disponível para esta chave." |
| `BILLING_REQUIRED` | "O Google exigiu faturamento. A geração foi interrompida (só o plano gratuito é usado)." |
| `RATE_LIMITED` | "Limite de requisições por minuto do Gemini atingido. Aguarde um minuto e tente de novo." |
| `QUOTA_EXHAUSTED` | "Cota gratuita do Gemini esgotada. Tente depois da meia-noite (horário do Pacífico)." |
| `TIMEOUT` / `FILE_PROCESSING_TIMEOUT` | "O Gemini demorou mais que o limite. Tente de novo." |
| `CONNECTION_FAILED` / `SERVER_ERROR` / `API_ERROR` | "Falha de comunicação com o Gemini. Tente de novo." |
| `VIDEO_NOT_FOUND` | "O vídeo do projeto não foi encontrado. Envie o vídeo de novo." |
| `VIDEO_FORMAT` / `VIDEO_TOO_LONG` / `TOKEN_LIMIT` | "O vídeo não pôde ser usado pelo Gemini (formato ou duração)." |
| `UPLOAD_FAILED` | "Falha ao enviar o vídeo ao Gemini. Tente de novo." |
| `FILE_PROCESSING_FAILED` | "O Gemini não conseguiu processar o vídeo." |
| `EMPTY_RESPONSE` / `TRUNCATED` / `INVALID_JSON` | "O Gemini devolveu uma resposta incompleta. Tente de novo." |
| `BLOCKED` | "O Gemini bloqueou a resposta pelos filtros de segurança." |
| `TIMESTAMPS_INCONSISTENT` / `VALIDATION_FAILED` | "A narração gerada tinha horários ou formato inválidos. Tente de novo." |
| `PERSISTENCE_FAILED` | "A narração foi gerada, mas não pôde ser salva. Tente de novo." |
| `INTERRUPTED` | "A geração foi interrompida (o servidor reiniciou). Tente de novo." |

Os detalhes técnicos (o corpo da resposta do Google, o stack trace) aparecem só no log, sem a chave (FR-039).

## 8. Endpoints sem mudança

Não mudam: `POST /projects/{id}/narration/audio` (Piper; só para narração antiga, conforme research R8), publicação, despublicação, upload e mídia.
