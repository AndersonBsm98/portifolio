# Data Model: POC de narração de vídeo com a API do Google Gemini

**Feature**: `005-gemini-video-narration-poc` | **Date**: 2026-12-01

Nada aqui vai para o banco (FR-029). As entidades existem só em memória e em `backend/tests/gemini/results/`. Os formatos de arquivo estão em [contracts/results-files.md](./contracts/results-files.md). As entidades reaproveitadas da POC 004 só são referenciadas.

---

## GeminiSettings

Lida de `backend/.env` e das variáveis de ambiente, com `extra="ignore"`.

| Campo | Tipo | Padrão | Regras |
|---|---|---|---|
| `GEMINI_API_KEY` | `SecretStr` | `""` | Vazio → `KEY_MISSING`. Nunca é serializado |
| `GEMINI_MODEL` | `str` | `gemini-2.5-flash-lite` | Deve conter `flash-lite`, senão a POC recusa antes de qualquer chamada |
| `GEMINI_TIMEOUT_SECONDS` | `int` | `300` | > 0. Vale para o tempo limite de cada requisição **e** para a espera do processamento do arquivo |
| `GEMINI_FREE_TIER_CONFIRMED` | `bool` | `false` | Precisa ser `true` para qualquer geração (FR-007) |
| `GEMINI_VIDEO_UPLOAD_AUTHORIZED` | `bool` | `false` | Precisa ser `true` para o upload (FR-011) |
| `GEMINI_VIDEO_PATH` | `Path` | vídeo `0e07309e-…/video.mp4` | Lido no lugar, sem cópia |
| `GEMINI_PROMPT_PATH` | `Path` | `tests/gemini/prompt.txt` | FR-017 |
| `GEMINI_STRUCTURED_OUTPUT` | `bool` | `true` | `false` pede o JSON só pelo prompt (research R5) |
| `GEMINI_MAX_OUTPUT_TOKENS` | `int` | `8192` | De 512 a 65536 |
| `GEMINI_POLL_INTERVAL_SECONDS` | `float` | `5.0` | De 1 a 30 |
| `GEMINI_MAX_RETRIES` | `int` | `1` | De 0 a 1 |
| `GEMINI_MAX_VIDEO_MB` | `int` | `2048` | Limite gratuito da Files API |
| `FFPROBE_BIN` | `str` | `ffprobe` | Reaproveitado |

As 3 primeiras variáveis vêm da descrição. As duas confirmações (`*_CONFIRMED` e `*_AUTHORIZED`) também vão para o `.env` e o `.env.example`, porque são obrigatórias. As demais são opcionais.

## ModelSelection

| Campo | Tipo | Observação |
|---|---|---|
| `requested` | `str` | `GEMINI_MODEL` |
| `used` | `str` | Igual a `requested`, ou o substituto |
| `switched` | `bool` | |
| `switch_reason` | `str \| null` | Código e mensagem do erro que causou a troca |
| `candidates` | `list[str]` | Flash-Lite com `generateContent` encontrados em `models.list` |
| `free_video_allowlist` | `list[str]` | Constante de research R1, com a data da consulta |
| `input_token_limit` / `output_token_limit` | `int \| null` | De `models.get` |
| `max_video_seconds` | `float \| null` | `input_token_limit × 0,8 ÷ 300` |

Invariantes: no máximo **uma** troca; `used` sempre é um modelo da lista de permissão ou o próprio `requested`; nunca um modelo de outra família.

## GeminiCall

Mesmos campos da `ApiCall` da 004, com estas mudanças:

| Campo | Tipo | Observação |
|---|---|---|
| `kind` | `metadata \| file \| generation` | Só `generation` entra no orçamento de 3 |
| `purpose` | `model_get \| model_list \| text \| upload \| file_poll \| narration \| file_delete` | |
| `attempt`, `started_at`, `elapsed_seconds` | | |
| `status_code` / `status` | `int \| null` / `str \| null` | Do `errors.APIError`, por exemplo `429` / `RESOURCE_EXHAUSTED` |
| `model` / `model_version` | `str \| null` | Pedido / `response.model_version` |
| `response_id` | `str \| null` | |
| `prompt_tokens` / `output_tokens` / `thoughts_tokens` / `total_tokens` | `int \| null` | `usage_metadata.*` |
| `prompt_tokens_by_modality` | `dict[str,int] \| null` | Por exemplo `{"TEXT": 600, "VIDEO": 10800, "AUDIO": 1330}` |
| `traffic_type` | `str \| null` | Registrado, mas **não** usado para afirmar gratuidade |
| `finish_reason` / `block_reason` | `str \| null` | |
| `error` | `{code, message, retryable, detail} \| null` | |

## RemoteFile

| Campo | Tipo | Observação |
|---|---|---|
| `name` | `str` | `files/<id>`. Nenhum segredo |
| `display_name` | `str` | `poc005-<uuid8>` |
| `size_bytes`, `mime_type`, `sha256_hash` | | Do `File` |
| `states` | `list[{state, at_seconds}]` | Histórico da consulta |
| `final_state` | `ACTIVE \| FAILED \| PROCESSING (timeout) \| null` | |
| `upload_seconds` / `processing_seconds` | `float \| null` | |
| `expiration_time` | `str \| null` | Expira em 48 h |
| `deleted` | `bool \| null` | `null` se o arquivo nunca foi criado |
| `delete_error` | `str \| null` | |

Estados: `(nenhum) → upload → PROCESSING* → ACTIVE | FAILED | timeout → delete (sempre que houver name)`.

## VideoInfo, Narration, ValidationResult

Reaproveitados da POC 004 (`specs/004-openrouter-narration-poc/data-model.md`). Na 005, `VideoInfo.audio_sent = true` sempre que houver upload, porque o MP4 vai inteiro. O `ValidationResult` ganha as regras `not_truncated`, `no_excess_repetition` e `speech_rate_target` (research R7).

## HumanEvaluation

Igual à da 004 (FR-021): mesmos 4 critérios, notas de 1 a 5 e a mesma regra de aprovação. O arquivo é `tests/gemini/results/avaliacao_humana.json`.

## RunReport

Junta `GeminiSettings` (sem a chave), `ModelSelection`, `VideoInfo`, `RemoteFile`, os `GeminiCall`, o `ValidationResult`, a `HumanEvaluation`, um `FreeTierStatus` = `{declared_by_owner: bool, declared_in: "GEMINI_FREE_TIER_CONFIRMED", detected_by_api: false, cost: "indisponível"}` e uma `Comparison004` (leitura de `tests/openrouter/results/*`, se existir).

### Fluxo de uma execução

```text
config ─► key ─► free_tier_confirmed ─► model_get ─(falha)─► switch(1x) ─┐
                                            │                             │
                                            ▼                             ▼
                                         text_test ─(erro de acesso ao modelo, sem troca anterior)─► switch(1x) ─► text_test
                                            │ ok
                                            ▼
video_check ─► upload_authorized ─► upload ─► poll(≤ timeout) ─► ACTIVE ─► narration ─► validate ─► results
                                     │            │ FAILED/timeout                 │
                                     └────────────┴──────────────► delete (finally) ◄┘
Qualquer erro ► grava o que existe ► relatório (sem simular respostas)
```
