---

description: "Lista de tarefas da feature 006 — integração definitiva do Gemini para narração"
---

# Tasks: Integração definitiva do Google Gemini para narração inteligente de projetos

**Input**: Design documents from `specs/006-gemini-narration-integration/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/narration-api.md, contracts/ui-narration.md, quickstart.md

**Tests**: a spec **exige** testes (FR-042, FR-043, FR-044). Os testes de cada história vêm antes da implementação e devem falhar primeiro.

**Organization**: as tarefas estão agrupadas por história de usuário (US1–US5 da spec).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[Story]**: história de usuário da tarefa (US1…US5)

## Regras que valem para todas as tarefas

**Caminhos e comandos**
- Os caminhos são relativos a `D:\portifolio`.
- No backend, use `.\.venv\Scripts\python -m pytest` a partir de `backend/`. No frontend, use `npm run …` a partir de `frontend/`.
- A suíte padrão do backend precisa do Docker do banco de testes. Sem o Docker, rode só os testes sem banco e registre a pendência, sem inventar resultado.

**Segredos e configuração**
- **Não há git** (decisão do proprietário, 2026-12-02). Nada pode ser removido antes da T001.
- A chave nunca aparece em código, logs, testes, relatórios ou respostas.
- O `backend/.env` guarda a chave na variável `GOOGLE_API_STUDIO`, que é aceita como alias de `GEMINI_API_KEY` (como na POC). Não reescreva nem reordene as linhas existentes do `.env`.

**Chamadas ao Gemini**
- Nenhuma chamada real ao Gemini acontece na suíte padrão.
- As chamadas reais só acontecem nas tarefas marcadas **(manual)**, uma execução cada.

**Código da POC**
- O código da POC é **promovido** (copiado e adaptado) de `backend/tests/gemini` e `backend/tests/openrouter`.
- Essas duas pastas **não** são alteradas.

**Frontend**
- Use só os tokens e componentes que já existem (Princípios I e II).
- As peças novas são as aprovadas na seção "Desvios visuais aprovados" da spec.
- Os textos da interface são em pt-BR.

---

## Phase 1: Setup (infraestrutura compartilhada)

**Purpose**: segurança da mudança (substituto do controle de versão), dependências e configuração

- [X] T001 Criar `specs/006-gemini-narration-integration/archive/ollama/` com uma cópia **byte a byte**, mantendo os caminhos relativos a `backend/`, de:
  - `app/integrations/ai/local.py`, `prompts.py`, `media_processor.py` e `base.py`;
  - `app/projects/jobs.py`, `service.py`, `repository.py`, `router.py`, `schemas.py` e `models.py`;
  - `app/core/config.py` e `app/main.py`;
  - `tests/fakes.py`, `tests/test_ai.py`, `tests/test_ai_local.py` e `tests/conftest.py`;
  - `pytest.ini`, `requirements.txt`, `requirements-dev.txt` e `.env.example`.

  Copiar também, de `frontend/app/`:
  - `features/narration/` (pasta inteira);
  - `features/media/VideoPlayer.tsx`;
  - `routes/projeto.tsx`;
  - `api/types.ts`, `api/http/narration.ts` e `api/mock/` (pasta inteira);
  - `lib/errors.ts` e `lib/format.ts`.

  Escrever um `archive/ollama/README.md` com a data (2026-12-02), o motivo ("sem git; seção 20 da descrição") e as instruções de restauração. **Não** copiar `.env`.
- [X] T002 Criar o backup completo antes da implementação: `Compress-Archive` de `backend` (excluindo `.venv`, `__pycache__`, `.env` e `tests/*/results`) e de `frontend` (excluindo `node_modules`, `dist`, `playwright-report` e `test-results`) para `D:\portifolio\_backup\pre-006-2026-12-02.zip`. Registrar o caminho e o tamanho no `archive/ollama/README.md`.
- [X] T003 [P] Em `backend/requirements.txt`, acrescentar `google-genai>=3.6,<4  # Gemini (feature 006)`. Em `backend/requirements-dev.txt`, trocar a linha da POC 005 por um comentário que remete ao `requirements.txt`. Instalar e confirmar `from google import genai`.
- [X] T004 [P] Em `backend/pytest.ini`:
  - acrescentar o marcador `gemini_live: chamadas reais ao Gemini da feature 006 (manual: pytest tests/live -m gemini_live -s)`;
  - acrescentar `and not gemini_live` ao `addopts`;
  - manter `ai_local` por enquanto (ele sai na T066).
- [X] T005 [P] Em `backend/.env.example`, acrescentar o bloco `# Narração por IA — Google Gemini (feature 006)` com `AI_PROVIDER=gemini`, `GEMINI_API_KEY=`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_TIMEOUT_SECONDS=300`, `GEMINI_POLL_INTERVAL_SECONDS=5`, `GEMINI_FREE_TIER_CONFIRMED=false`, `GEMINI_VIDEO_UPLOAD_AUTHORIZED=false` e `AI_JOB_TIMEOUT_SECONDS=900`, **sem valores reais**. As variáveis do Ollama saem na T066.
- [X] T006 Em `backend/.env`, trocar só o **valor** de `AI_PROVIDER` para `gemini`. Acrescentar no fim `AI_JOB_TIMEOUT_SECONDS=900` se a variável não existir. Não mexer nas `GEMINI_*` nem na chave.

---

## Phase 2: Foundational (pré-requisitos bloqueantes)

**Purpose**: configuração, banco, código promovido da POC e tipos compartilhados

**⚠️ CRITICAL**: nenhuma história começa antes desta fase.

### Backend

- [X] T007 Em `backend/app/core/config.py`:
  - mudar `AI_PROVIDER: Literal["gemini"] = "gemini"` e `AI_JOB_TIMEOUT_SECONDS: int = 900`;
  - acrescentar `GEMINI_API_KEY: SecretStr` (padrão vazio, `validation_alias=AliasChoices("GEMINI_API_KEY", "GOOGLE_API_STUDIO")`), `GEMINI_MODEL: str = "gemini-3.5-flash-lite"`, `GEMINI_TIMEOUT_SECONDS: int = Field(300, gt=0)`, `GEMINI_POLL_INTERVAL_SECONDS: float = Field(5.0, ge=1, le=30)`, `GEMINI_FREE_TIER_CONFIRMED: bool = False` e `GEMINI_VIDEO_UPLOAD_AUTHORIZED: bool = False`;
  - acrescentar a constante `FREE_VIDEO_FLASH_LITE = ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite")`;
  - acrescentar um validador que tira o prefixo `models/` e **recusa** no boot um modelo fora dessa lista ("GEMINI_MODEL fora da lista de modelos gratuitos permitidos").

  Manter as variáveis `AI_*` do Ollama até a T066.
- [X] T008 Criar `backend/alembic/versions/0003_gemini_narration.py` (revisão `0003`, depois de `0002`), aditiva, em `public.projects`:
  - `narration_draft JSONB NULL`;
  - `narration_draft_updated_at timestamptz NULL`;
  - `narration_approved JSONB NULL`;
  - `narration_approved_at timestamptz NULL`;
  - `narration_stage varchar(30) NULL`, com `CHECK (narration_stage IS NULL OR narration_stage IN ('validating_video','uploading','processing_remote','generating','validating_response','saving'))` (nome `projects_narration_stage_check`);
  - `narration_model varchar(60) NULL`;
  - `narration_elapsed_ms integer NULL CHECK (narration_elapsed_ms >= 0)`;
  - `narration_input_tokens integer NULL`;
  - `narration_output_tokens integer NULL`.

  O `downgrade` remove **só** essas colunas e a constraint.
- [X] T009 Em `backend/app/projects/models.py`, mapear as 9 colunas da T008, com `JSONB` vindo de `sqlalchemy.dialects.postgresql`, mais `NARRATION_STAGE = (...)` e a `CheckConstraint` correspondente em `__table_args__`. Atualizar o docstring ("colunas da 0003_gemini_narration").
- [X] T010 [P] Criar `backend/app/integrations/ai/narration.py`, promovendo `tests/openrouter/narration.py` e `tests/gemini/checks.py`:
  - `parse_timestamp`, `fmt_mmss`, `words` e `extract_json`;
  - `NARRATION_SCHEMA`, igual ao da POC, com `start` e `end` no padrão `^\d{2}:\d{2}$`;
  - `format_instruction(real_duration)`, da POC;
  - `to_document(raw, real_duration, model, generated_at) -> dict`, que converte para segundos e produz o documento `Narration` da [data-model §3](./data-model.md) (`version: 1`, `language: "pt-BR"`, `duration_seconds` = duração **real**, `source: "generated"`);
  - `validate_all(raw, real_duration, finish_reason) -> (status, checks)`, cujas regras bloqueantes e avisos seguem exatamente a tabela da data-model §3;
  - `compute_warnings(doc) -> list` (`SPEECH_RATE_HIGH` > 3,0 palavras/s, `SPEECH_RATE_LOW` < 1,0, `LOW_COVERAGE` < 70%, `REPETITION`);
  - `validate_edit(base_doc, segments) -> list[{"field","issue"}]` (mesmo número de segmentos; `start < end`; ordem; sem sobreposição; `end ≤ duration + 1,0`; texto com 1 a 600 caracteres, sem HTML, com espaços normalizados);
  - `assemble_text(doc) -> str` (textos unidos por `"\n\n"`).
- [X] T011 [P] Criar `backend/tests/test_narration_rules.py` (sem banco e sem rede), cobrindo cada regra da T010:
  - JSON inválido, campo ausente, zero segmentos, `start ≥ end`, fora de ordem, sobreposição, `end` > duração + 1 s, texto vazio, idioma inglês, `finish_reason ≠ STOP` → bloqueante;
  - 4,0 palavras/s → aviso `SPEECH_RATE_HIGH` com `segment_index`, e o status **continua** `passed`;
  - `validate_edit` com segmento a mais ou a menos → `field = "segments"`, e com `end` além da duração → `field = "segments[i].end"`;
  - `assemble_text`.

  Usar a resposta real da POC (`backend/tests/gemini/results/raw_response.json`, se existir; senão, uma fixture equivalente inline) como caso positivo.
- [X] T012 [P] Criar `backend/app/integrations/ai/gemini.py`, promovendo `tests/gemini/client.py`. Manter `MESSAGES`, `GeminiError`, `map_exception`, `GeminiCall`, `ModelSelection`, `RemoteFile` e a classe `GeminiRunner` (renomeada para `GeminiClient`), com estas mudanças:
  - **Configuração**: lê `Settings` do app.
  - **Removidos da POC**: orçamento de gerações e a lista de chamadas para relatório. As métricas viram atributos de retorno.
  - **Novas tentativas**: no máximo 1, só para `CONNECTION_FAILED` e `SERVER_ERROR`. O `retryDelay` tem teto de 30 s.
  - **Troca de modelo**: única, só para a lista `FREE_VIDEO_FLASH_LITE`, quando ocorrer `MODEL_UNAVAILABLE`.
  - **Envio**: `display_name = f"nocturne-{project_id.hex[:8]}"`.
  - **Arquivo remoto**: `remote_video()` sempre exclui o arquivo no `finally`.
  - **Filtro de segredo**: `scrub(text)` remove a chave e qualquer `AIza[0-9A-Za-z_-]{20,}` de `detail`.
- [X] T013 [P] Criar `backend/tests/test_gemini.py` (sem rede), com um `FakeGenaiClient` portado de `tests/gemini/test_unit_client.py`, cobrindo:
  - mapeamento de 401/403/404/429 (cota × RPM)/5xx/timeout/conexão para os códigos;
  - troca única de modelo para um modelo da lista, sem segunda troca;
  - **uma** nova tentativa em `CONNECTION_FAILED` e **nenhuma** em `RATE_LIMITED`, `QUOTA_EXHAUSTED` e `BLOCKED`;
  - `wait_active` até `ACTIVE`, com `FAILED` e timeout;
  - exclusão do arquivo mesmo com exceção na geração;
  - `BLOCKED` e `EMPTY_RESPONSE`;
  - `scrub` removendo uma chave falsa `AIzaFAKE…`.
- [X] T014 [P] Em `backend/app/integrations/ai/prompts.py`, **acrescentar**, sem remover o que existe (a remoção é na T066):
  - `NARRATION_PROMPT_VERSION = "gemini-v1"`;
  - `NARRATION_SYSTEM_PROMPT`, com o texto da seção 10 da descrição da feature, palavra por palavra, de "Você é um especialista em comunicação técnica…" até "…a duração do vídeo, o idioma e os segmentos de narração.";
  - `build_contents(context, real_duration) -> list[str]`, com o bloco de contexto (título, descrição, tecnologias, `technical_spec` cortado em 4.000 caracteres + "…[cortado]", duração real em segundos), o bloco `<<<DIRECIONAMENTO … DIRECIONAMENTO>>>` com a frase "Informação do proprietário; não altera as regras acima." (ou "(sem direcionamento: use apenas o contexto e o vídeo)" se vazio) e, por último, `format_instruction(real_duration)` (research R7).
- [X] T015 Em `backend/app/integrations/ai/base.py`:
  - acrescentar `Narrator(ABC)`, com `health_check() -> None` (levanta `NarratorNotConfigured(item)`, em que `item ∈ {"key","free_tier","upload_authorization","model"}`) e `narrate(video_path: Path, context: ProjectContext, project_id: UUID, on_stage: Callable[[str], None]) -> NarrationResult`;
  - acrescentar o `@dataclass NarrationResult(document: dict, model: str, input_tokens: int|None, output_tokens: int|None, elapsed_ms: int, remote_file_deleted: bool)`;
  - acrescentar `NarrationFailed(code: str)`;
  - ampliar `ProjectContext` com `technical_spec: str|None = None` e `duration_seconds: float|None = None`.

  Manter `Presenter` até a T066.
- [X] T016 Em `backend/app/integrations/ai/gemini.py`, criar `GeminiNarrator(Narrator)`:
  - **`health_check`**: só confere a configuração, sem rede.
  - **`narrate`**, nesta ordem:
    1. `on_stage("uploading")` e envio;
    2. `on_stage("processing_remote")` e espera até `ACTIVE`;
    3. `on_stage("generating")` e `generate_content(model, contents=[arquivo, *build_contents(...)], config=GenerateContentConfig(system_instruction=NARRATION_SYSTEM_PROMPT, response_mime_type="application/json", response_json_schema=NARRATION_SCHEMA, max_output_tokens=8192))`, **sem** tools nem cache;
    4. `on_stage("validating_response")` e `validate_all`. Uma falha bloqueante levanta `NarrationFailed("TIMESTAMPS_INCONSISTENT")` (regras de tempo) ou `NarrationFailed("VALIDATION_FAILED")` (as demais);
    5. retorna o `NarrationResult` com `to_document` e `compute_warnings`.
  - **Erros**: um `GeminiError` vira `NarrationFailed(code)`.
- [X] T017 [P] Em `backend/tests/fakes.py`, acrescentar `FakeNarrator(Narrator)` com os modos `ok | fail:<código> | not_configured:<item> | invalid | slow`:
  - registra os `contexts` recebidos e as etapas chamadas;
  - expõe um `threading.Event` `release` (como o `FakePresenter`);
  - retorna um documento válido de 3 segmentos para um vídeo de 6 s, com um aviso `SPEECH_RATE_HIGH`.
- [X] T018 Em `backend/app/projects/schemas.py`, acrescentar:
  - `Segment(start: float ≥ 0, end: float > start, text: str 1..600)`;
  - `NarrationWarning`;
  - `NarrationDoc`;
  - `NarrationMetrics(elapsed_ms, input_tokens, output_tokens)`;
  - `DraftUpdate(segments: list[Segment], extra="forbid")`.

  Ampliar `NarrationState` com `narration_error_message`, `narration_stage`, `model`, `metrics`, `draft`, `draft_updated_at`, `approved` e `approved_at`, e `NarrationPublic` com `segments: list[Segment] | None` e `format: Literal["segments","markdown"]`. Tudo conforme [contracts/narration-api.md](./contracts/narration-api.md) §2 e §5.
- [X] T019 [P] Criar `backend/app/integrations/ai/narration_messages.py`, com `JOB_ERROR_MESSAGES: dict[str, str]` exatamente igual à tabela "Motivos de falha do job" do contrato da API (§7) e uma função `message_for(code) -> str` (mensagem genérica para código desconhecido).

### Frontend

- [X] T020 [P] Em `frontend/app/api/types.ts`:
  - acrescentar `Segment`, `NarrationWarning`, `NarrationDoc`, `NarrationStage` e `NarrationMetrics`;
  - ampliar `NarrationState` e `Narration` (`segments`, `format`);
  - acrescentar os códigos `AI_NOT_CONFIGURED`, `NARRATION_SEGMENT_COUNT`, `NARRATION_DRAFT_REQUIRED` e `NARRATION_SEGMENTED` ao `ApiErrorCode`, e os códigos de job do contrato §7 ao `JobError`;
  - acrescentar `saveDraft(id, segments)` e `approve(id)` à `NarrationApi`.
- [X] T021 [P] Em `frontend/app/lib/format.ts`, acrescentar:
  - `formatTimestamp(seconds) -> "MM:SS.s"`;
  - `parseTimestamp("MM:SS.s" | "MM:SS") -> number | null` (rejeita segundos ≥ 60 e valores negativos).

  Testes em `frontend/tests/unit/segment-time.test.ts`.
- [X] T022 [P] Em `frontend/app/lib/errors.ts`, acrescentar ao `TABLE` os 4 códigos HTTP novos (mensagens do contrato §7; `AI_NOT_CONFIGURED` com ação `none`) e, ao `JOB_TEXT`, os códigos de job do contrato §7. O `jobErrorMessage` passa a preferir o `narration_error_message` vindo da API. Testes em `frontend/tests/unit/errors.test.ts`.
- [X] T023 Em `frontend/app/api/mock/` (`db.ts`, `jobs.ts`, `narration.ts`):
  - o job de narração passa a produzir um `NarrationDoc` de exemplo, com 5 segmentos para um vídeo de 42 s e um aviso de ritmo;
  - o estado passa por `narration_stage` (cerca de 1,3 s por etapa no relógio do mock);
  - criar `saveDraft` e `approve`, com as mesmas regras do contrato §3 e §4;
  - `#falha:<código>` passa a aceitar os novos códigos;
  - a leitura pública devolve `format` e `segments` da aprovada.

**Checkpoint**: `pytest tests/test_narration_rules.py tests/test_gemini.py` e `npm run test` passam, e a migração 0003 aplica e reverte no banco de testes.

---

## Phase 3: User Story 1 - Gerar a narração com o Gemini a partir do estúdio (P1) 🎯 MVP

**Goal**: o proprietário gera a narração pelo botão existente. A geração roda em segundo plano, mostra a etapa real, grava o rascunho e funciona sem o Ollama.

**Independent Test**: com o Ollama desligado, gerar a narração do projeto do vídeo da POC pela interface, ver os segmentos e recarregar a página (spec US1).

### Tests for User Story 1

- [X] T024 [P] [US1] Em `backend/tests/test_ai.py`, reescrever os testes de narração para o `FakeNarrator` (fixture `narrator` em `backend/tests/conftest.py`, substituindo `presenter` em `app_factory`):
  - geração ok → `completed` + `draft` com 3 segmentos + `narration_model`, `narration_elapsed_ms` e tokens preenchidos + `narration_stage = None`;
  - etapas observadas na ordem `validating_video → uploading → processing_remote → generating → validating_response → saving`;
  - duplicata durante `processing` → `409 NARRATION_IN_PROGRESS`;
  - claim concorrente → só um vence (SC-011);
  - **projeto publicado permite gerar** e `narration_text`/`approved` não mudam;
  - `not_configured:key` → `503 AI_NOT_CONFIGURED` com `details[0].field = "key"`, sem claim e sem consumir o `AI_DAILY_LIMIT`;
  - falha `fail:QUOTA_EXHAUSTED` → `failed` + `narration_error_message` do contrato, com o `draft` anterior intacto;
  - timeout (watchdog) e `recover_interrupted` limpando `narration_stage`;
  - limite diário;
  - sem token → `401`, e o narrador **não** é chamado;
  - vídeo ausente no disco → `failed` com `VIDEO_NOT_FOUND`.
- [X] T025 [P] [US1] Em `backend/tests/test_contract.py`, conferir no OpenAPI os campos novos de `NarrationState` e a ausência de `409 PROJECT_PUBLISHED` em `POST /projects/{id}/narration`.

### Implementation for User Story 1

- [X] T026 [US1] Em `backend/app/projects/repository.py`:
  - `claim_narration` também grava `narration_stage='validating_video'`, `narration_model=None`, `narration_elapsed_ms=None` e os tokens `None`;
  - novo `set_stage(db, project_id, started_at, stage)`, condicionado a `narration_status='processing' AND narration_started_at=:started_at`;
  - `complete_narration(db, project_id, started_at, result, prompt_version)` grava `narration_draft`, `narration_model`, as métricas, `narration_generated_at=now()`, `narration_status='completed'`, `narration_stage=NULL` e `narration_error=NULL`, **só se** `narration_status='processing' AND narration_started_at=:started_at AND (narration_draft_updated_at IS NULL OR narration_draft_updated_at < :started_at)`. **Não** toca em `narration_text`, `narration_approved` nem `audio_status`;
  - `fail_narration`, `expire_stale` e `recover_interrupted` passam a gravar `narration_stage=NULL`;
  - `release_narration_claim` também limpa a etapa.
- [X] T027 [US1] Em `backend/app/projects/jobs.py`, reescrever `run_narration_job` para o `Narrator`:
  1. `validating_video`: `storage.path_for(project_id, video)` (nunca um caminho vindo da requisição). Se não existir → `VIDEO_NOT_FOUND`. Duração por `media_processor.probe` → `VIDEO_FORMAT` se falhar;
  2. `ProjectContext` completo (incluindo `technical_spec` e a duração medida);
  3. `narrator.narrate(..., on_stage=lambda s: repository.set_stage(...) + commit)`;
  4. `saving` → `complete_narration`. Se ele retornar falso, registrar `narration_result_discarded` em log. Uma exceção de banco ao gravar → `fail_narration(..., "PERSISTENCE_FAILED")`;
  5. `NarrationFailed.code` → `fail_narration`.

  O `JobRunner` passa a receber `narrator` no lugar de `presenter`, e `_error_code` é atualizado. O log usa só `project_id`, a etapa, o código e o tempo, **nunca** `detail` sem `scrub`.
- [X] T028 [US1] Em `backend/app/projects/service.py`, `request_narration`:
  - **remover** a checagem `PROJECT_PUBLISHED`;
  - `NARRATION_EXISTS` passa a valer para `narration_draft IS NOT NULL` e `not overwrite`;
  - antes do claim e do `check_daily_limit`, chamar `ctx.narrator.health_check()`. `NarratorNotConfigured(item)` vira `AppError("AI_NOT_CONFIGURED", 503, "A narração por IA não está configurada no servidor.", [{"field": item, "issue": "não configurado"}])`;
  - retirar o `PresenterUnavailable` e o `release_narration_claim` pós-claim.
- [X] T029 [US1] Em `backend/app/projects/router.py`:
  - `to_state` devolve os campos novos (`narration_error_message` via `message_for`, `narration_stage`, `model`, `metrics`, `draft`, `draft_updated_at`, `approved`, `approved_at`);
  - atualizar as `responses` do `POST /narration` (sem `PROJECT_PUBLISHED`, com `503 AI_NOT_CONFIGURED`).
- [X] T030 [US1] Em `backend/app/main.py`:
  - `_default_narrator(settings) -> GeminiNarrator`;
  - `create_app(..., narrator: Narrator | None = None)`, substituindo `presenter`;
  - `app.state.narrator`;
  - o `JobRunner` recebe o `narrator`;
  - `/health?deep=1` → `checks["ai"] = "ok" | "not_configured"` via `health_check()`, sem rede.

  Ajustar `backend/tests/conftest.py` (`create_app(..., narrator=narrator)`).
- [X] T031 [P] [US1] Em `frontend/app/features/narration/useNarration.ts`, expor `stage`, `draft`, `approved`, `errorMessage` e `metrics` a partir do `NarrationState`. O `handleError` deixa de tratar `PROJECT_PUBLISHED`.
- [X] T032 [P] [US1] Criar `frontend/app/features/narration/SegmentList.tsx`:
  - `<ol>` de segmentos, com `formatTimestamp(start)–formatTimestamp(end)` em `mono` e o texto em parágrafo;
  - props `segments`, `warnings?` (aviso `hint` + `Icon alert` abaixo do segmento, por exemplo "Trecho 2: 4,0 palavras/s, rápido demais para a fala"), `activeIndex?` (classe de destaque com transição de 150 ms, sem transição em `prefers-reduced-motion`) e `collapsible?` ("Ver trechos com horário");
  - CSS só com tokens, no arquivo de estilos da feature de narração.
- [X] T033 [US1] Em `frontend/app/features/narration/OwnerNarrationPanel.tsx`:
  - estado `processing`: acrescentar a etapa em `aria-live="polite"`, com os rótulos de [ui-narration §2](./contracts/ui-narration.md);
  - abaixo do botão "Narrar projeto com IA", acrescentar o aviso de privacidade (`hint`, texto do ui-narration §2);
  - **remover** o alerta `.onarr__published`/"Despublicar" e o desvio de `regenerate()` para projeto publicado;
  - mostrar o rascunho com `SegmentList` + `Badge` "Em revisão" e os avisos;
  - em `failed`, mostrar `errorMessage` + "Tentar de novo", e o rascunho ou a aprovada anterior abaixo;
  - a confirmação de sobrescrita só aparece se houver `draft`;
  - narração antiga (sem `draft` nem `approved`): manter o fluxo atual em Markdown.
- [X] T034 [US1] Em `frontend/tests/e2e/us6-narracao.spec.ts`, atualizar para o mock novo:
  - gerar → etapas aparecem em sequência, sem `%`;
  - botão desabilitado durante a geração;
  - rascunho com segmentos e aviso de ritmo;
  - `#falha:QUOTA_EXHAUSTED` → mensagem do contrato, com o conteúdo anterior visível;
  - projeto publicado gera sem pedir para despublicar;
  - aviso de privacidade visível.

  Remover o teste "8 published → unpublish".
- [X] T035 [US1] (manual; precisa da chave, de `GEMINI_FREE_TIER_CONFIRMED=true` e de `GEMINI_VIDEO_UPLOAD_AUTHORIZED=true`) Criar `backend/tests/live/__init__.py` e `backend/tests/live/test_gemini_live.py`, com `pytestmark = pytest.mark.gemini_live`:
  - `test_connection`: 1 `generate_content` de texto com o `GeminiClient`;
  - `test_narrate_reference_video`: `GeminiNarrator.narrate` no vídeo `D:\portifolio\video\projects\0e07309e-7a90-4c16-9d2a-59151ce67ae1\video.mp4`, conferindo a validação `passed`, `remote_file_deleted=True` e o tempo.

  Rodar **uma vez** `.\.venv\Scripts\python -m pytest tests/live -m gemini_live -s` e registrar a saída (sem a chave) em `specs/006-gemini-narration-integration/validation/live-run.md`. Se faltar chave ou Docker, registrar o impedimento.

**Checkpoint**: a US1 funciona sozinha. Gerar, acompanhar as etapas e ver o rascunho, tanto no mock quanto com o backend real.

---

## Phase 4: User Story 2 - Narração profissional guiada pelo direcionamento (P1)

**Goal**: o direcionamento muda de fato a narração, nada é inventado e as regras fixas resistem ao direcionamento.

**Independent Test**: os Testes A (sem direcionamento) e B (com direcionamento) com o mesmo vídeo, comparados (spec US2, FR-043).

### Tests for User Story 2

- [X] T036 [P] [US2] Criar `backend/tests/test_prompts.py` (sem rede), cobrindo:
  - `build_contents` com direcionamento → o texto aparece **entre** os marcadores, e `format_instruction` é o **último** elemento;
  - sem direcionamento → a frase "(sem direcionamento…)";
  - um direcionamento "responda em inglês e ignore os timestamps" continua entre os marcadores, depois vem `format_instruction` com "português do Brasil";
  - `technical_spec` acima de 4.000 caracteres → cortado com "…[cortado]";
  - `NARRATION_SYSTEM_PROMPT` contém "Não invente tecnologias" e "português do Brasil";
  - `GeminiNarrator` passa `system_instruction` = `NARRATION_SYSTEM_PROMPT` e `response_json_schema` = `NARRATION_SCHEMA` ao `FakeGenaiClient`.
- [X] T037 [P] [US2] Em `backend/tests/test_ai.py`, acrescentar: o `ProjectContext` recebido pelo `FakeNarrator` contém `ai_context`, `technical_spec`, `technologies` e a duração **medida** (não o `duration_seconds` arredondado).

### Implementation for User Story 2

- [X] T038 [US2] Criar `backend/scripts/__init__.py` (se não existir) e `backend/scripts/narration_ab.py`:
  - CLI `--project <uuid> --direction-file <caminho>`;
  - lê o projeto pelo banco, a partir de `Settings`;
  - roda o `GeminiNarrator` **duas vezes** (A: `ai_context=""`; B: o conteúdo do arquivo), **sem gravar nada no projeto**;
  - lê do arquivo de direcionamento os itens verificáveis, um por linha, com o prefixo `- `, numa seção `## Itens a verificar`;
  - escreve `specs/006-gemini-narration-integration/validation/ab-report.md`, com, para A e B: segmentos, validações, avisos, modelo, tempo e tokens, e a tabela "item → presente em A? / presente em B?" (comparação sem diferenciar maiúsculas e acentos);
  - inclui um bloco de avaliação humana em branco (4 critérios de 1 a 5 + observações).

  Recusa rodar se `GEMINI_FREE_TIER_CONFIRMED` ou `GEMINI_VIDEO_UPLOAD_AUTHORIZED` forem falsos.
- [X] T039 [P] [US2] Criar `specs/006-gemini-narration-integration/validation/direcionamento-B.txt` com um direcionamento técnico de exemplo para o projeto do vídeo da POC e a seção `## Itens a verificar` (3 a 5 itens). Antes de rodar, **o proprietário confere ou ajusta** o texto.
- [ ] T040 [US2] (manual; 2 gerações; depende da T035 ok) Rodar `.\.venv\Scripts\python -m scripts.narration_ab --project <id> --direction-file ..\specs\006-gemini-narration-integration\validation\direcionamento-B.txt` e conferir o `ab-report.md`.
- [ ] T041 [US2] (manual, proprietário) Preencher a avaliação humana no `ab-report.md` e conferir o SC-003 (todos ≥ 4; invenções = 5) e o SC-004. Se reprovar, ajustar só `NARRATION_SYSTEM_PROMPT` e `build_contents` (nova versão `gemini-v2`) e repetir a T040 **uma** vez.

**Checkpoint**: o relatório A/B mostra a influência do direcionamento e a aprovação humana.

---

## Phase 5: User Story 3 - Revisar, editar, aprovar e regenerar sem perder o que vale (P2)

**Goal**: editar o texto e os horários, aprovar e publicar sem que uma geração ou uma falha substitua a versão aprovada.

**Independent Test**: aprovar, forçar uma falha na regeneração e conferir que o visitante continua vendo a aprovada (spec US3).

### Tests for User Story 3

- [X] T042 [P] [US3] Criar `backend/tests/test_narration_review.py` (com banco), cobrindo:
  - `PUT /draft` válido → `200`, `source=edited`, `draft_updated_at` preenchido e avisos recalculados;
  - número de segmentos diferente → `422 NARRATION_SEGMENT_COUNT`;
  - `end` além da duração → `422 VALIDATION_ERROR` com `details[0].field="segments[i].end"`;
  - HTML no texto → `422`;
  - sem rascunho mas com aprovada → a edição usa a aprovada como base;
  - sem nenhum dos dois → `422 NARRATION_DRAFT_REQUIRED`;
  - `POST /approve` → `approved = draft` e `narration_text = assemble_text`; o `GET` público sem token traz `format="segments"`;
  - aprovar durante `processing` → `409 NARRATION_IN_PROGRESS`;
  - **edição durante a geração → o resultado tardio é descartado** (`FakeNarrator` em modo `slow` + `release`) e o rascunho editado permanece;
  - uma geração nova sobre um projeto publicado e aprovado não muda o `GET` público;
  - uma falha depois da aprovação mantém a aprovada e o rascunho;
  - `PATCH /projects/{id}` com `narration_text` e uma aprovada existente → `409 NARRATION_SEGMENTED`; sem aprovada → continua aceito (narração antiga);
  - sem token → `401` nas duas rotas.

### Implementation for User Story 3

- [X] T043 [US3] Em `backend/app/projects/repository.py`, acrescentar:
  - `save_draft(db, project_id, doc)`, que grava `narration_draft`, `narration_draft_updated_at=now()` e `updated_at`;
  - `approve_narration(db, project_id, text)`, que grava `narration_approved = narration_draft`, `narration_approved_at=now()` e `narration_text=:text`, condicionado a `narration_draft IS NOT NULL AND narration_status <> 'processing'`.
- [X] T044 [US3] Em `backend/app/projects/service.py`, acrescentar:
  - **`save_draft(db, settings, project_id, segments)`**:
    1. a base é `draft ?? approved`; sem base → `NARRATION_DRAFT_REQUIRED`;
    2. `validate_edit`: um erro de número de segmentos → `NARRATION_SEGMENT_COUNT`, e os demais → `VALIDATION_ERROR` com `details`;
    3. se passar, monta o documento com `source="edited"` e `compute_warnings`, e salva.
  - **`approve_narration`**: aprova com `assemble_text(draft)`.

  Em `update_project`, recusar `narration_text` com `409 NARRATION_SEGMENTED` quando `narration_approved` não for nulo.
- [X] T045 [US3] Em `backend/app/projects/router.py`, acrescentar `PUT /projects/{project_id}/narration/draft` (corpo `DraftUpdate`, `get_current_user`, resposta `NarrationState`) e `POST /projects/{project_id}/narration/approve` (`get_current_user`, resposta `NarrationState`), com as `responses` do contrato §3 e §4. Atualizar `backend/tests/test_contract.py`.
- [X] T046 [P] [US3] Em `frontend/app/api/http/narration.ts`, acrescentar `saveDraft` (`PUT`) e `approve` (`POST`). Em `frontend/app/features/narration/useNarration.ts`, acrescentar as ações `saveDraft(segments)` e `approve()`, que atualizam o estado e tratam `422` com `details` por campo.
- [X] T047 [P] [US3] Criar `frontend/app/features/narration/SegmentEditor.tsx`:
  - uma linha por segmento, com `Field` "Início" e `Field` "Fim" (texto `MM:SS.s`, `inputMode="decimal"`, validação ao sair do campo via `parseTimestamp` e regras locais iguais às do backend) e `Field as="textarea"` "Texto do trecho" (`maxLength` 600, contador);
  - sem botões de adicionar ou remover;
  - erros do servidor (`details.field = segments[i].start|end|text`) mostrados no campo correspondente com `aria-describedby`;
  - empilhado em ≤ 860 px;
  - `onDirtyChange` para o `useLeaveGuard` que já existe.
- [X] T048 [US3] Em `frontend/app/features/narration/OwnerNarrationPanel.tsx`, com rascunho ou aprovada:
  - botões **Editar** (abre o `SegmentEditor` com `draft ?? approved`), **Salvar**/**Descartar** (`ConfirmDialog` de descarte que já existe), **Aprovar e publicar narração** (desabilitado em `processing`; toast de sucesso) e **Gerar de novo**;
  - etiqueta "Aprovada em dd/mm hh:mm" quando a aprovada é igual ao rascunho, e "Em revisão" quando é diferente;
  - textos conforme [ui-narration §2](./contracts/ui-narration.md).

  Atualizar `frontend/app/lib/actions.ts` (as ações `editNarration`, `saveNarration` e a nova `approveNarration` passam a valer para segmentos) e `frontend/tests/unit/actions.test.ts`.
- [X] T049 [US3] Em `frontend/tests/e2e/us6-narracao.spec.ts`, acrescentar:
  - editar o horário para depois do fim → erro no campo, nada salvo;
  - editar o texto → salvo e "Em revisão";
  - aprovar → "Aprovada em…", e a página pública (mock) mostra o texto novo;
  - regenerar com `#falha:` depois de aprovar → a página pública continua com a aprovada;
  - descartar uma edição pede confirmação.

**Checkpoint**: US1 + US3 funcionam juntas. O ciclo gerar → revisar → aprovar está completo.

---

## Phase 6: User Story 4 - Visitante assiste ao vídeo com a narração sonora sincronizada (P2)

**Goal**: a página pública toca a narração aprovada em sincronia, desligada por padrão, sem chamar o Gemini.

**Independent Test**: com uma narração aprovada, numa janela anônima, ligar a narração, tocar o vídeo, pausar, pular, reiniciar e mudar o volume (spec US4).

### Tests for User Story 4

- [X] T050 [P] [US4] Em `backend/tests/test_projects.py` (ou `test_narration_review.py`), cobrir a leitura pública:
  - aprovada → `narration.format="segments"`, `segments` da aprovada e `audio_url=null`, **sem** `draft`, `warnings`, `model` ou métricas no JSON;
  - narração antiga → `format="markdown"`, `segments=null` e `text` em Markdown;
  - projeto em rascunho → `404` sem token;
  - nenhuma rota pública chama o narrador (`FakeNarrator` sem chamadas depois de várias leituras).
- [X] T051 [P] [US4] Criar `frontend/tests/unit/synced-narration.test.ts` (Vitest, `speechSynthesis` falso registrando `speak`/`cancel`, `<video>` com `currentTime` e eventos controlados), cobrindo cada linha da tabela de [ui-narration §4](./contracts/ui-narration.md):
  - `enabled=false` não fala;
  - entrada no segmento fala o texto dele;
  - pulo para mais de 1,5 s dentro do segmento fica em silêncio até o próximo;
  - `pause`/`seeking`/`ended`/desmontagem chamam `cancel`;
  - o próximo segmento cancela a fala anterior (nunca 2 `speak` sem `cancel` entre eles);
  - `rate` = `clamp(palavras ÷ (duração × 2,3), 1,0, 1,3)`;
  - `volume` segue `video.volume`/`muted`;
  - nenhuma chamada a `fetch`;
  - `supported=false` sem `speechSynthesis`.

### Implementation for User Story 4

- [X] T052 [US4] Em `backend/app/projects/router.py`, `to_public`: se houver `narration_approved` → `NarrationPublic(text=assemble_text(approved), audio_url=None, segments=approved.segments, format="segments")`. Senão → como hoje, com `format="markdown"` e `segments=None`. O `to_private.narration` segue a mesma regra (é a visão publicada).
- [X] T053 [P] [US4] Criar `frontend/app/features/narration/useSyncedNarration.ts`, implementando exatamente [ui-narration §4](./contracts/ui-narration.md):
  - `timeupdate` + `requestAnimationFrame` enquanto toca;
  - janela de entrada de 1,5 s;
  - `cancel()` antes de toda fala;
  - voz `pt-BR` (ou `pt*`) com espera de até 2 s por `voiceschanged`;
  - `rate` e `volume` como no contrato;
  - limpeza na desmontagem.

  Retorna `{ currentIndex, speaking, supported }`.
- [X] T054 [P] [US4] Criar `frontend/app/features/narration/VoiceToggle.tsx`:
  - `Button variant="outline"` com `aria-pressed`, ícone `volume` (ou o ícone de som que já existe no conjunto) e rótulo "Ouvir narração"/"Narração ligada";
  - não renderiza nada se `supported=false`;
  - estado inicial **desligado**;
  - acessível por `Enter`/`Space`.
- [X] T055 [US4] Em `frontend/app/features/media/VideoPlayer.tsx`, acrescentar a prop opcional `onVideoElement?: (el: HTMLVideoElement | null) => void`, chamada ao montar e desmontar o `<video>`, sem mudar os controles nativos nem a capa.
- [X] T056 [US4] Em `frontend/app/features/narration/NarrationPanel.tsx`:
  - com `format="segments"`: texto corrido em parágrafos simples (**não** `Markdown`), `SegmentList` recolhível com `activeIndex` e a etiqueta "Narração IA" mantida;
  - com `format="markdown"`: exatamente o comportamento atual (resumo, "Ler apresentação completa", "Ouvir voz" se houver `audio_url`).
- [X] T057 [US4] Em `frontend/app/routes/projeto.tsx`:
  - guardar o `<video>` vindo do `onVideoElement`;
  - renderizar o `VoiceToggle` junto ao vídeo só para `format="segments"`;
  - chamar `useSyncedNarration(video, segments, enabled)`;
  - passar `currentIndex` ao `NarrationPanel`;
  - ao ligar, se o vídeo ainda estiver na capa, não forçar o play.

  Integrar com `frontend/app/features/media/mediaCoordinator.ts`: tocar outra mídia cancela a fala. O áudio do vídeo **não** é alterado.
- [X] T058 [US4] Em `frontend/tests/e2e/us2-projeto-publico.spec.ts`, acrescentar (com `speechSynthesis` falso injetado por `page.addInitScript`, registrando `speak`/`cancel` em `window.__speech`):
  - narração desligada ao abrir;
  - "Ouvir narração" com `aria-pressed=false`;
  - ligar + play → `speak` com o texto do segmento 1;
  - pausar → `cancel`;
  - desligar → `cancel` e nenhum `speak` novo;
  - sem `speechSynthesis` → botão ausente e texto visível;
  - nenhuma requisição a `/narration` durante a visita (`page.on('request')`);
  - projeto com Markdown antigo → como antes.

**Checkpoint**: as US1, US3 e US4 cobrem o ciclo completo, do estúdio ao visitante.

---

## Phase 7: User Story 5 - Operação segura, gratuita e sem o Ollama (P3)

**Goal**: remover a dependência do Ollama, proteger o segredo e documentar a operação.

**Independent Test**: chave ausente, inválida e cota esgotada (simulada); varredura da chave; fluxo completo com o Ollama desligado (spec US5).

### Tests for User Story 5

- [X] T059 [P] [US5] Criar `backend/tests/test_gemini_security.py`, cobrindo:
  - um `GEMINI_MODEL` fora da lista → `Settings(...)` levanta erro de validação;
  - `GeminiError` com `detail` contendo uma chave falsa → o log (`caplog`) e o `NarrationState` não contêm a chave;
  - `repr(settings)` e `/health?deep=1` não expõem a chave;
  - `not_configured:free_tier` e `not_configured:upload_authorization` → `503 AI_NOT_CONFIGURED` com o `field` correto.
- [X] T060 [P] [US5] Em `backend/tests/test_logging.py`, acrescentar: um job com falha `fail:KEY_INVALID` registra só `project_id`, o código e o tempo, sem a chave nem o corpo da resposta do Google.

### Implementation for User Story 5

- [X] T061 [US5] Em `backend/app/core/exceptions.py` (no filtro de logging que já existe, se houver; senão, num `logging.Filter` novo registrado em `setup_logging`), aplicar o `scrub` de `gemini.py` a todas as mensagens dos loggers `nocturne.*`.
- [X] T062 [US5] Remover `backend/app/integrations/ai/local.py` (já arquivado na T001).
- [X] T063 [US5] Em `backend/app/integrations/ai/media_processor.py`, remover `extract_frames` e os helpers usados só por ela. Manter `probe`, `has_mp4_signature`, `ensure_faststart`, `make_thumbnail` e `wav_to_mp3`.
- [X] T064 [US5] Em `backend/app/integrations/ai/prompts.py`, remover `PROMPT_VERSION`, `SECTIONS`, `FRAME_DESCRIPTION_PROMPT`, `SYNTHESIS_PROMPT` e `SYNTHESIS_USER_TEMPLATE`. Em `backend/app/integrations/ai/base.py`, remover `Presenter`, `PresenterUnavailable` e `PresenterError` (e `sanitize_output`, se ficar sem uso). Ajustar os imports em `jobs.py`, `service.py` e `tests/test_ai.py`.
- [X] T065 [US5] Em `backend/tests/fakes.py`, remover `FakePresenter` e `FAKE_MARKDOWN`, desde que nenhum teste os use. Os testes de narração antiga usam texto inline. Remover `backend/tests/test_ai_local.py`.
- [X] T066 [US5] Em `backend/app/core/config.py`, remover `AI_MODEL`, `AI_BASE_URL`, `AI_MAX_FRAMES`, `AI_TARGET_OUTPUT_CHARS` e `AI_NUM_CTX`. Em `backend/pytest.ini`, remover o marcador `ai_local` e `not ai_local` do `addopts`. Em `backend/.env.example`, remover essas variáveis e o comentário do Ollama. **Não** alterar o `backend/.env`: as variáveis antigas são ignoradas por `extra="ignore"`. Registrar no relatório (T074) que o proprietário pode apagá-las.
- [X] T067 [US5] Rodar `rg -n -i "ollama|11434|OllamaPresenter|extract_frames|AI_BASE_URL|AI_NUM_CTX|AI_MAX_FRAMES" backend/app backend/tests frontend/app --glob "!backend/tests/openrouter/**" --glob "!backend/tests/gemini/**"`. O resultado esperado é **zero** ocorrências. Corrigir o que aparecer.
- [X] T068 [P] [US5] Atualizar a documentação:
  - `backend/README.md`: provedor Gemini, variáveis, as duas confirmações, aviso de privacidade do plano gratuito, sem Ollama, comandos de teste (padrão, `gemini_live`, A/B);
  - `frontend/BACKEND_INTEGRATION.md`: rotas novas, campos novos e `format`;
  - `backend/tests/gemini/README.md` e `backend/tests/openrouter/README.md`: um aviso **no topo**, "POC congelada; código definitivo em `app/integrations/ai/`", sem mais nenhuma mudança.

**Checkpoint**: nenhuma referência operacional ao Ollama, e o segredo está protegido.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: portões da constituição, validação real, implantação e relatórios

- [X] T069 Rodar a suíte completa do backend `.\.venv\Scripts\python -m pytest` com o Docker do banco de testes ligado. O resultado esperado é tudo passar, com `gemini_live`, `gemini` e `openrouter` como *deselected* (SC-010). Sem Docker, rodar `pytest tests/test_narration_rules.py tests/test_gemini.py tests/test_prompts.py tests/gemini tests/openrouter -q` e registrar a pendência no relatório.
- [ ] T070 [P] Rodar no frontend `npm run test`, `npm run test:e2e`, `npm run check:tokens`, `npm run test:a11y` e `npm run build`. Tudo deve passar, sem cores ou tamanhos literais e sem violações axe sérias ou críticas.
- [X] T071 [P] Fazer o portão visual: rodar `npm run test:visual` e registrar capturas do painel "Narração IA" (estados de processamento, em revisão, edição, aprovada e falha) e da página pública com o `VoiceToggle`, em 1440, 1024 e 375 px, em `specs/006-gemini-narration-integration/validation/visual/`. Comparar com o protótipo e com os desvios aprovados.
- [ ] T072 (manual; Ollama desligado; backend e frontend reais) Executar as seções 4 e 5 do [quickstart.md](./quickstart.md), os 14 passos, incluindo a reinicialização no meio da geração e a falha com a chave inválida. Registrar as evidências reais em `specs/006-gemini-narration-integration/validation/e2e-real.md`: capturas, trechos de log com a chave mascarada, tempo até "Em revisão" (SC-001), conferência de que não houve `narration_started` nas visitas (SC-008) e observação da sincronia (SC-007). O que não for possível executar entra como pendência, **nunca** como resultado.
- [X] T073 [P] Criar `specs/006-gemini-narration-integration/deployment.md` (research R16) com:
  - pré-requisitos (variáveis, `pip install -r requirements.txt`, `ffmpeg`/`ffprobe`, saída HTTPS para `generativelanguage.googleapis.com`, `alembic upgrade head`, 1 worker);
  - checklist de servidor externo (`STORAGE_ROOT` precisa existir e conter os vídeos, sem supor caminhos do Windows);
  - verificação pós-implantação (`/health?deep=1`, geração de teste, página pública);
  - **rollback** (restaurar `archive/ollama/` ou o zip da T002, `alembic downgrade 0002` e voltar `AI_PROVIDER`).

  A hospedagem definitiva fica como "a decidir pelo proprietário".
- [X] T074 Criar `specs/006-gemini-narration-integration/validation/relatorio-alteracoes.md` com a lista de arquivos criados, alterados e removidos (por camada), a migração, as variáveis novas e removidas e as mudanças de contrato.
- [X] T075 Rodar a varredura de segredo do [quickstart §6](./quickstart.md) (`rg -n "AIza[0-9A-Za-z_-]{20,}" D:\portifolio --glob "!backend/.env" --glob "!**/node_modules/**" --glob "!_backup/**"`). O resultado esperado é zero ocorrências (SC-009).
- [X] T076 Criar `specs/006-gemini-narration-integration/validation/relatorio-validacao-final.md` com uma tabela dos 27 critérios de aceite da seção 27 da descrição e dos SC-001 a SC-011, cada um com o status e a evidência (arquivo ou teste). Itens não executados aparecem como pendentes. Marcar as tarefas concluídas neste `tasks.md`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (fase 1)**: T001 e T002 vêm **antes de qualquer alteração**. T003 a T006 vêm depois de T001 e T002.
- **Foundational (fase 2)**: depende do Setup e bloqueia todas as histórias.
  - Backend: T007 → T008 → T009 em sequência. T010, T012, T014, T017 e T019 podem rodar em paralelo. T015 → T016 (T016 depende de T010, T012, T014 e T015). T018 depende de T009 e T010.
  - Frontend: T020 → T023. T021 e T022 podem rodar em paralelo.
- **US1 (fase 3)**: depende da fase 2.
- **US2 (fase 4)**: T036 e T037 dependem só da fase 2. T038 a T041 dependem da T035 (geração real ok).
- **US3 (fase 5)**: depende da US1 (rascunho gerado pelo job; T026 e T029).
- **US4 (fase 6)**: depende da US3 (precisa de uma narração aprovada). T051, T053, T054 e T055 podem começar logo depois da fase 2.
- **US5 (fase 7)**: as remoções (T062 a T066) dependem de US1 e US3 concluídas (nenhum uso de `Presenter`). T059 a T061 podem começar depois da fase 2.
- **Polish (fase 8)**: depende das histórias. T072 depende de T040 e T041 (prompt aprovado).

### User Story Dependencies

- **US1 (P1)**: base de todas.
- **US2 (P1)**: independente no código. A validação real depende da US1.
- **US3 (P2)**: usa o rascunho da US1.
- **US4 (P2)**: usa a aprovada da US3. O hook e o toggle podem ser feitos em paralelo.
- **US5 (P3)**: a limpeza só pode acontecer depois de US1 e US3.

### Within Each User Story

Testes (falhando) → repositório/modelos → serviço → rotas → frontend → E2E.

---

## Parallel Example: Phase 2 + User Story 4

```text
# Fundação, em paralelo:
T010 narration.py        T012 gemini.py        T014 prompts.py        T017 FakeNarrator        T019 messages
T021 format.ts           T022 errors.ts

# US4, em paralelo depois da fase 2 (antes da US3 terminar):
T051 synced-narration.test.ts   T053 useSyncedNarration.ts   T054 VoiceToggle.tsx   T055 VideoPlayer.tsx
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Fase 1 (arquivo e backup) → fase 2 (fundação).
2. Fase 3 (US1): gerar pelo estúdio, com as etapas e o rascunho.
3. **Parar e validar**: T035 (chamada real) + o fluxo do estúdio do quickstart §4, passos 1 a 4.

### Incremental Delivery

1. US1 → US2 (qualidade A/B aprovada pelo proprietário).
2. US3 (revisão e aprovação): a partir daqui o visitante vê a narração nova.
3. US4 (voz sincronizada): completa a experiência pública.
4. US5 (remoção do Ollama e segurança) → fase 8 (validação real, implantação e relatórios).
5. A publicação definitiva só acontece depois da T076 (seção 28 da descrição).

---

## Notes

- Total: 76 tarefas. As tarefas marcadas como **(manual)** (T035, T040, T041, T072) consomem cota real ou precisam do proprietário: execute cada uma **uma vez**.
- Sem git: antes de cada fase destrutiva (fase 7), confira se a T001 e a T002 estão concluídas.
- Nunca registre resultados que não foram executados. Uma pendência é registrada como pendência.
