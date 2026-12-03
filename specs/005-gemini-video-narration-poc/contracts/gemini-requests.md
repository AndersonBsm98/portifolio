# Contrato: chamadas ao Google Gemini (POC 005)

Todas as chamadas usam o SDK `google-genai` (3.6.x) com `genai.Client(api_key=<GEMINI_API_KEY>, http_options=HttpOptions(timeout=GEMINI_TIMEOUT_SECONDS*1000))`. A chave nunca aparece em logs nem em arquivos. Não há retentativa automática do SDK (`retry_options=None`); a política de repetição é a de research R6.

## Metadados (fora do orçamento de geração)

| # | Chamada | Uso | Campos lidos |
|---|---|---|---|
| M1 | `client.models.get(model=GEMINI_MODEL)` | O modelo existe? Limites | `name`, `version`, `display_name`, `input_token_limit`, `output_token_limit`, `supported_actions` |
| M2 | `client.models.list()` | Só se for preciso trocar de modelo (R1) | `name`, `supported_actions` |

## Arquivos (fora do orçamento de geração)

| # | Chamada | Regras |
|---|---|---|
| F1 | `client.files.upload(file=GEMINI_VIDEO_PATH, config={"mime_type":"video/mp4","display_name":"poc005-<uuid8>"})` | Só com `GEMINI_VIDEO_UPLOAD_AUTHORIZED=true`, vídeo validado e texto ok |
| F2 | `client.files.get(name=…)` a cada `GEMINI_POLL_INTERVAL_SECONDS` | Para em `ACTIVE`, em `FAILED` ou quando a espera passar de `GEMINI_TIMEOUT_SECONDS` |
| F3 | `client.files.delete(name=…)` | Num `finally`, sempre que F1 tiver devolvido `name` |

## Geração (no máximo 3 por ciclo)

### G1 — Texto (etapa 1)

```python
client.models.generate_content(
    model=<modelo em uso>,
    contents="Responda em português do Brasil confirmando o recebimento desta solicitação e explique brevemente sua capacidade de interpretação de vídeos.",
    config=GenerateContentConfig(temperature=0.2, max_output_tokens=512),
)
```

### G2 — Narração (etapas 2 e 3)

```python
client.models.generate_content(
    model=<modelo em uso>,
    contents=[<file F1 ACTIVE>, <prompt.txt>, <instrução de formato com a duração real>],
    config=GenerateContentConfig(
        temperature=0.2, max_output_tokens=GEMINI_MAX_OUTPUT_TOKENS,
        response_mime_type="application/json",            # se GEMINI_STRUCTURED_OUTPUT
        response_json_schema=NARRATION_SCHEMA,              # idem
    ),
)
```

**Proibido em qualquer geração**: `tools` (Search, Maps, code execution, URL context), `cached_content`, `processing="agentic"` e `fps` acima de 1 (FR-018a). Se for usado, `media_resolution` fica no padrão.

`NARRATION_SCHEMA` (subconjunto compatível com o Gemini, equivalente a `specs/004-openrouter-narration-poc/contracts/narration.schema.json`):

```json
{"type":"object","required":["duration_seconds","language","segments"],
 "properties":{
   "duration_seconds":{"type":"number"},
   "language":{"type":"string"},
   "segments":{"type":"array","minItems":1,"items":{"type":"object","required":["start","end","text"],
     "properties":{"start":{"type":"string","pattern":"^\\d{2}:\\d{2}$"},
                   "end":{"type":"string","pattern":"^\\d{2}:\\d{2}$"},
                   "text":{"type":"string"}}}}}}
```

## Campos lidos da resposta

| Campo | Destino |
|---|---|
| `response.model_dump(mode="json", exclude_none=True)` | `raw_response.json` (depois de conferir que não contém a chave) |
| `response.text` | Extração do JSON em 3 passos (`tests.openrouter.narration.extract_json`) |
| `response.model_version`, `response.response_id` | `GeminiCall` |
| `candidates[0].finish_reason` | `STOP` ok; `MAX_TOKENS` → `TRUNCATED`; bloqueios → `BLOCKED` |
| `prompt_feedback.block_reason` | `BLOCKED` |
| `usage_metadata.prompt_token_count`, `candidates_token_count`, `thoughts_token_count`, `total_token_count`, `prompt_tokens_details[].{modality,token_count}`, `traffic_type` | Métricas. Ausente → "indisponível" |

## Exceções do SDK → códigos

`errors.APIError` (`ClientError` 4xx / `ServerError` 5xx), com `code`, `status`, `message` e `details`, é mapeado conforme a tabela de research R6. `httpx.TimeoutException` → `TIMEOUT`; `httpx.TransportError` → `CONNECTION_FAILED`. Só `code`, `status` e `message` vão para os resultados. Os `details` são resumidos a `quotaId` e `retryDelay`, quando existirem.
