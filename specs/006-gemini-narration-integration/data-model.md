# Data Model: Integração definitiva do Google Gemini para narração

**Feature**: `006-gemini-narration-integration` | **Date**: 2026-12-01

Este documento descreve o que muda no banco e nas estruturas em memória.

**Princípio**: nenhuma tabela nova. Tudo cabe em `public.projects`, com **uma** migração aditiva, a `0003_gemini_narration`.

Decisões de origem:
- A estrutura reflete as Clarificações 1 a 4 da spec: só o essencial; uma narração aprovada e outra em revisão; edição de texto e horários.
- Os detalhes estão em [research.md](./research.md), R4 a R6.

---

## 1. Colunas existentes reaproveitadas (sem mudança de tipo)

| Coluna | Uso a partir desta feature |
|---|---|
| `narration_status` (`pending`/`processing`/`completed`/`failed`) | Estado da **última geração**, sem mudar o significado (FR-010). `completed` quer dizer que existe uma narração em revisão gerada com sucesso. Aprovar **não** muda este estado |
| `narration_started_at` | Identifica a geração em curso e serve de "token" para descartar resultados atrasados (FR-013) |
| `narration_generated_at` | Fim da última geração bem-sucedida |
| `narration_error` | Código da falha (ver §5). A mensagem é derivada do código e nunca traz detalhes internos |
| `narration_prompt_version` | Passa a valer `gemini-v1` |
| `narration_text` | **Texto corrido da narração aprovada**, montado pela junção dos segmentos (FR-041). É usado pela página pública, pela regra de publicação e pelas narrações antigas do Ollama (Markdown, sem segmentos) |
| `ai_context` | O campo de direcionamento que já existe (FR-017). Não muda |
| `technical_spec`, `technologies`, `title`, `description` | Contexto do projeto no prompt (FR-014) |
| `duration_seconds` | Duração arredondada do upload. A validação usa a duração **medida de novo** (`ffprobe`) no início da geração (R6) |
| `audio_status`, `audio_error`, `audio_started_at`, `narration_path` | Pertencem ao áudio Piper do Markdown, que fica **aposentado** (R8). As colunas não são removidas (migração aditiva). Na geração Gemini, `audio_status` vira `none` |

## 2. Colunas novas (migração `0003_gemini_narration`)

| Coluna | Tipo | Nulo | Regra |
|---|---|---|---|
| `narration_draft` | `JSONB` | sim | Narração **em revisão** (§3). É substituída a cada geração bem-sucedida ou edição salva |
| `narration_draft_updated_at` | `timestamptz` | sim | Momento da última **edição manual** salva. Usado no FR-013: um resultado cuja geração começou antes desse momento é descartado |
| `narration_approved` | `JSONB` | sim | Narração **aprovada**, a que o visitante vê (§3). Só muda pela operação "aprovar" |
| `narration_approved_at` | `timestamptz` | sim | Data da aprovação |
| `narration_stage` | `varchar(30)` | sim | Etapa atual (§4). Fica `NULL` fora do `processing` |
| `narration_model` | `varchar(60)` | sim | Modelo efetivamente usado na última geração (por exemplo `gemini-3.5-flash-lite`) |
| `narration_elapsed_ms` | `integer` | sim | Duração total da última geração (≥ 0) |
| `narration_input_tokens` | `integer` | sim | Tokens de entrada informados pela API (`NULL` se ausente) |
| `narration_output_tokens` | `integer` | sim | Tokens de saída informados pela API (`NULL` se ausente) |

Constraint nova: `narration_stage IN (...)` ou `NULL` (§4).

O tamanho dos JSONs não tem limite próprio. Com no máximo cerca de 120 segmentos (600 s ÷ 5 s) e no máximo 600 caracteres por segmento, o documento fica abaixo de 80 KB.

Pela Clarificação 3, **não há** tabela de gerações nem histórico de versões. Os dados de uma geração anterior são sobrescritos pela seguinte.

## 3. Documento `Narration` (formato de `narration_draft` e `narration_approved`)

```text
Narration {
  version: 1                       # versão do formato
  language: "pt-BR"
  duration_seconds: float          # duração real medida localmente (não a declarada pelo modelo)
  segments: [Segment, ...]         # 1..N, em ordem
  warnings: [Warning, ...]         # avisos não bloqueantes, recalculados a cada gravação
  source: "generated" | "edited"   # edited depois de qualquer edição salva
  model: str | null                # modelo da geração que originou o documento
  generated_at: datetime           # quando a geração terminou
}

Segment {
  start: float   # segundos, ≥ 0, resolução de 0,1 s
  end: float     # segundos, > start
  text: str      # 1..600 caracteres, sem HTML, espaços normalizados
}

Warning {
  code: "SPEECH_RATE_HIGH" | "SPEECH_RATE_LOW" | "LOW_COVERAGE" | "REPETITION"
  segment_index: int | null
  detail: str    # por exemplo "4,0 palavras/s (meta 2,0–2,5; limite 3,0)"
}
```

### Regras de validação

Valem na geração e em toda edição salva (FR-020, FR-021, FR-032).

| Regra | Tipo | Na edição |
|---|---|---|
| Ao menos 1 segmento | bloqueante | número de segmentos **igual** ao da versão em revisão (ou ao da aprovada, se ela for a base). Criar ou excluir → `422 NARRATION_SEGMENT_COUNT` |
| `start < end` | bloqueante | idem |
| Ordem cronológica (`start[i] ≥ start[i-1]`) | bloqueante | idem |
| Sem sobreposição (`start[i] ≥ end[i-1]`) | bloqueante | idem |
| Dentro da duração (`end ≤ duration + 1,0 s`) | bloqueante | idem |
| Texto não vazio, até 600 caracteres, sem HTML | bloqueante | idem |
| Idioma `pt-BR` e texto em português | bloqueante | só na geração |
| JSON válido, campos obrigatórios e não truncado (`finish_reason = STOP`) | bloqueante | só na geração |
| Ritmo > 3,0 palavras/s → `SPEECH_RATE_HIGH` | aviso | recalculado |
| Ritmo < 1,0 palavra/s → `SPEECH_RATE_LOW` | aviso | recalculado |
| Cobertura < 70% da duração → `LOW_COVERAGE` | aviso | recalculado |
| Segmentos repetidos → `REPETITION` | aviso | recalculado |

### Texto corrido (FR-041)

`assemble_text(narration)` junta os `text` dos segmentos, em ordem, separados por uma linha em branco. Esse texto vai para `narration_text` **só na aprovação**. Na página pública, se existir `narration_approved`, o texto vem dos segmentos. Se não existir, vem do `narration_text` antigo, em Markdown.

## 4. Etapas (`narration_stage`)

Só existem durante `processing`, sem percentual (FR-011):

| Valor | Rótulo exibido | Quando |
|---|---|---|
| `validating_video` | Validando vídeo | localização do arquivo, `ffprobe`, limites |
| `uploading` | Enviando vídeo ao Gemini | `files.upload` |
| `processing_remote` | Processando conteúdo | espera até `ACTIVE` |
| `generating` | Gerando narração | `generate_content` (o "Interpretando a aplicação" da descrição acontece dentro desta chamada e não é distinguível dela; ver R5) |
| `validating_response` | Validando resposta | `validate_all` |
| `saving` | Salvando resultado | gravação condicional |

## 5. Transições de estado (`narration_status`)

```text
              solicitar (claim atômico)
pending ─────────────────────────────────► processing ──sucesso + gravação condicional──► completed
completed ───────── solicitar ───────────► processing ──falha / timeout / interrupção────► failed
failed ──────────── solicitar ───────────► processing
processing ── resultado atrasado (started_at mudou ou houve edição depois do início) ──► (descartado; nada muda)
```

- **Claim**: `UPDATE ... WHERE narration_status <> 'processing' AND upload_status <> 'uploading' AND audio_status <> 'processing'`, que já existe (`repository.claim_narration`). Também grava `narration_stage = 'validating_video'`, `narration_model = NULL` e zera as métricas.
- **Sucesso**: grava `narration_draft`, `narration_generated_at`, `narration_model`, as métricas e `narration_stage = NULL`. O status vai para `completed` **só se** `narration_started_at = :started_at` **e** (`narration_draft_updated_at IS NULL` ou `narration_draft_updated_at < :started_at`). Senão o resultado é descartado e registrado em log (FR-013). Nesse caso o status volta a `completed` (havia uma edição) ou fica com a geração mais nova.
- **Falha**: `failed` + `narration_error = <código>` + `narration_stage = NULL`. **`narration_draft` e `narration_approved` não são tocados** (FR-025).
- **Timeout**: o watchdog já existe (`expire_stale`, `AI_JOB_TIMEOUT_SECONDS`, novo padrão 900 s). A **interrupção** é tratada no boot pelo `recover_interrupted`, que também já existe. Os dois passam a limpar `narration_stage`.
- **Edição** (`PUT .../narration/draft`): permitida em qualquer estado, inclusive durante `processing` (a edição prevalece). Grava `narration_draft` com `source = edited` e `narration_draft_updated_at = now()`. Não mexe em `narration_status`.
- **Aprovação** (`POST .../narration/approve`): copia `narration_draft` para `narration_approved`, grava `narration_approved_at = now()` e `narration_text = assemble_text(draft)`. Vale também para um projeto publicado (FR-024). É recusada se não houver narração em revisão (`422 NARRATION_DRAFT_REQUIRED`).

### Códigos de erro (`narration_error`)

Saem da classificação da POC (`map_exception`):

`KEY_MISSING`, `KEY_INVALID`, `PERMISSION_DENIED`, `MODEL_UNAVAILABLE`, `NO_FREE_MODEL`, `BILLING_REQUIRED`, `RATE_LIMITED`, `QUOTA_EXHAUSTED`, `TOKEN_LIMIT`, `TIMEOUT`, `CONNECTION_FAILED`, `SERVER_ERROR`, `VIDEO_NOT_FOUND`, `VIDEO_FORMAT`, `VIDEO_TOO_LONG`, `UPLOAD_FAILED`, `FILE_PROCESSING_FAILED`, `FILE_PROCESSING_TIMEOUT`, `EMPTY_RESPONSE`, `BLOCKED`, `TRUNCATED`, `INVALID_JSON`, `TIMESTAMPS_INCONSISTENT`, `VALIDATION_FAILED`, `PERSISTENCE_FAILED`, `INTERRUPTED` (que já existe) e `API_ERROR`.

A mensagem em pt-BR de cada código fica no contrato ([contracts/narration-api.md](./contracts/narration-api.md) §6).

## 6. Entidades em memória (não persistidas)

| Entidade | Origem | Campos principais |
|---|---|---|
| `GeminiSettings` (dentro de `Settings`) | `.env` | `GEMINI_API_KEY` (SecretStr), `GEMINI_MODEL` (padrão `gemini-3.5-flash-lite`, lista de permissão), `GEMINI_TIMEOUT_SECONDS` (300), `GEMINI_POLL_INTERVAL_SECONDS` (5), `GEMINI_FREE_TIER_CONFIRMED` (bool), `GEMINI_VIDEO_UPLOAD_AUTHORIZED` (bool) |
| `ProjectContext` | já existe, ampliado | `title`, `description`, `technologies`, `technical_spec` (cortado em 4.000 caracteres), `ai_context`, `duration_seconds` (medida) |
| `NarrationResult` | resultado do narrador | `narration` (documento §3), `model`, `input_tokens`, `output_tokens`, `elapsed_ms`, `remote_file_deleted` |
| `GeminiError` | promovido da POC | `code`, `message` (pt-BR, segura), `retryable`, `detail` (só em log, sem segredo) |

## 7. Compatibilidade

- **Narrações antigas do Ollama**: `narration_text` em Markdown com `narration_approved = NULL`. Continuam aparecendo como estão, sem voz sincronizada (FR-041), e podem ser editadas pelo `PATCH /projects/{id}`, como hoje.
- **`PATCH /projects/{id}` com `narration_text`**: só é aceito enquanto não existir `narration_approved`. Depois disso, o texto é derivado dos segmentos e a edição passa pelo rascunho (`409 NARRATION_SEGMENTED`).
- **Regra de publicação**: continua exigindo `narration_text` não vazio. Uma narração aprovada sempre preenche esse campo.
