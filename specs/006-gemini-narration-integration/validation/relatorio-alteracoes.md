# Relatório de alterações — Feature 006 (T074)

Comparação feita com o backup `D:\portifolio\_backup\pre-006-2026-12-02.zip`, gerado antes da
implementação. O levantamento cobre arquivos de código, testes, configuração e documentação, sem
`.venv`, `node_modules`, `dist`, resultados de testes e `backend/.env`. O repositório git **não** foi
criado, a pedido do proprietário.

## Backend

**Criados**

- `alembic/versions/0003_gemini_narration.py`: migração aditiva (ver abaixo).
- `app/integrations/ai/gemini.py`: cliente e narrador Gemini (Files API, troca única de modelo gratuito,
  1 nova tentativa só em falha de conexão ou servidor, `scrub` da chave, remoção do arquivo remoto).
- `app/integrations/ai/narration.py`: regras de validação do documento, avisos, `validate_edit`,
  `to_document`, `extract_json` e `fmt_clock`.
- `app/integrations/ai/narration_messages.py`: mensagens em pt-BR por código de falha.
- `scripts/narration_ab.py`: comparação A/B manual (T038).
- `tests/live/__init__.py`, `tests/live/test_gemini_live.py`: chamada real, marcador `gemini_live`.
- `tests/test_gemini.py`, `tests/test_gemini_security.py`, `tests/test_narration_review.py`,
  `tests/test_narration_rules.py`, `tests/test_prompts.py`.

**Alterados**

- `app/core/config.py`: variáveis `GEMINI_*`, `AI_PROVIDER` limitado a `gemini` e lista de modelos
  gratuitos validada. As variáveis do Ollama foram removidas.
- `app/core/exceptions.py`: o filtro de log também mascara `AIza…`, `?key=`/`api_key=`,
  `x-goog-api-key`, `GEMINI_API_KEY` e `GOOGLE_API_STUDIO`.
- `app/integrations/ai/base.py`: interface `Narrator`, `NarrationFailed`, `NarratorNotConfigured` e
  `NarrationResult`. O `Presenter`, o `PresenterError`/`PresenterUnavailable` e o `sanitize_output` foram removidos.
- `app/integrations/ai/media_processor.py`: `extract_frames` e `frame_count` removidos.
- `app/integrations/ai/prompts.py`: só o prompt do Gemini (`gemini-v1`). Os prompts do Ollama foram removidos.
- `app/main.py`: `GeminiNarrator` como padrão, `/health?deep=1` com `ai`, CORS com `PUT`.
- `app/projects/{jobs,models,repository,router,schemas,service}.py`: etapas, rascunho e aprovação,
  descarte de resultado tardio e rotas `PUT …/narration/draft` e `POST …/narration/approve`.
- `requirements.txt` (`google-genai>=3.6,<4`), `requirements-dev.txt`, `pytest.ini` (sem `ai_local`, com
  `gemini_live`), `.env.example` (sem as variáveis do Ollama e com as `GEMINI_*`, sem valores reais).
- `tests/conftest.py`, `tests/fakes.py` (`FakeNarrator`, sem `FakePresenter`), `tests/test_ai.py`,
  `tests/test_contract.py`, `tests/test_flow.py`, `tests/test_logging.py`.
- `README.md`: seção "Narração por IA (Google Gemini)" e variáveis.
- `tests/gemini/README.md`, `tests/openrouter/README.md`: só o aviso "POC congelada" no topo.
- `tests/gemini/test_unit_client.py` (POC congelada): **uma linha**. A chave falsa de teste virou
  `"AIza" "-teste…"` para que a varredura de segredo (SC-009) dê zero. O comportamento não mudou.

**Removidos** (cópias em `specs/006-gemini-narration-integration/archive/ollama/backend/`)

- `app/integrations/ai/local.py` (`OllamaPresenter`).
- `scripts/spike_ai.py` (spike da feature 001, que dependia do `OllamaPresenter`).
- `tests/test_ai_local.py`.

## Frontend

**Criados**

- `app/api/mock/docs.ts`: documento de narração simulado, avisos e validação de edição.
- `app/features/narration/SegmentList.tsx`, `SegmentEditor.tsx`, `VoiceToggle.tsx`: peças visuais
  novas, aprovadas pelo proprietário.
- `app/features/narration/useSyncedNarration.ts`: voz do navegador sincronizada com o vídeo.
- `tests/unit/segment-time.test.ts`, `tests/unit/synced-narration.test.ts`,
  `tests/visual/narration-006.spec.ts`.

**Alterados**

- `app/api/{types,http}.ts`, `app/api/http/narration.ts`: tipos `Segment`, `NarrationDoc` e
  `NarrationStage`, 25 motivos de falha novos, 4 códigos de erro novos, `saveDraft` e `approve`.
- `app/api/mock/{db,jobs,narration}.ts`: etapas, rascunho, aprovação e gatilhos `#nao-configurado`/`#falha:`.
- `app/features/narration/{NarrationPanel,OwnerNarrationPanel}.{tsx,css}`, `useNarration.ts`: revisão,
  edição, aprovação, aviso de privacidade, etapas e visão pública segmentada.
- `app/features/media/VideoPlayer.tsx`: prop `onVideoElement`.
- `app/features/studio/ProjectStudio.tsx`: sem o aviso "despublique para regerar".
- `app/lib/{actions,errors,format}.ts`, `app/routes/projeto.tsx`.
- `tests/e2e/us2-projeto-publico.spec.ts`, `tests/e2e/us6-narracao.spec.ts`,
  `tests/unit/{actions,errors}.test.ts`.
- `BACKEND_INTEGRATION.md`: resumo da feature 006 em §6 e §7.5.

## Banco — migração `0003_gemini_narration`

Só `ADD COLUMN IF NOT EXISTS` em `public.projects`: `narration_draft` (JSONB),
`narration_draft_updated_at`, `narration_approved` (JSONB), `narration_approved_at`,
`narration_stage` (VARCHAR 30), `narration_model` (VARCHAR 60), `narration_elapsed_ms`,
`narration_input_tokens` e `narration_output_tokens`. Também cria os CHECKs `projects_narration_stage_check` e
`projects_narration_elapsed_ms_check`. Nenhuma tabela nova, e nenhuma coluna existente muda. O
downgrade remove só isso. **Ainda não foi aplicada** ao banco real: depende do consentimento do
proprietário e do Docker para os testes.

## Variáveis de ambiente

- **Novas**: `GEMINI_API_KEY` (alias `GOOGLE_API_STUDIO`), `GEMINI_MODEL`, `GEMINI_TIMEOUT_SECONDS`,
  `GEMINI_POLL_INTERVAL_SECONDS`, `GEMINI_FREE_TIER_CONFIRMED` e `GEMINI_VIDEO_UPLOAD_AUTHORIZED`.
- **Removidas**: `AI_MODEL`, `AI_BASE_URL`, `AI_MAX_FRAMES`, `AI_TARGET_OUTPUT_CHARS` e `AI_NUM_CTX`.
  O `backend/.env` **não foi alterado**: o código ignora essas variáveis, e o proprietário pode apagá-las.
- `AI_PROVIDER` aceita só `gemini`, e o padrão de `AI_JOB_TIMEOUT_SECONDS` passou a 900 s.

## Contrato da API

- `POST /projects/{id}/narration`: `503 AI_NOT_CONFIGURED` (com `details[0].field`) antes de tudo.
  `PROJECT_PUBLISHED` deixou de bloquear, então um projeto publicado pode ser regerado sem sair do ar.
  `NARRATION_EXISTS` só aparece quando já há rascunho.
- Novas rotas: `PUT /projects/{id}/narration/draft` e `POST /projects/{id}/narration/approve`.
- `PATCH /projects/{id}`: `409 NARRATION_SEGMENTED` ao editar `narration_text` quando há narração segmentada aprovada.
- `NarrationState` ganhou campos aditivos: `narration_error_message`, `narration_stage`, `model`,
  `metrics`, `draft`, `draft_updated_at`, `approved` e `approved_at`.
- `narration` pública: `segments` e `format` (`"segments"` | `"markdown"`).
- Erros novos: `AI_NOT_CONFIGURED`, `NARRATION_SEGMENTED`, `NARRATION_DRAFT_REQUIRED` e
  `NARRATION_SEGMENT_COUNT`, além dos motivos de falha de job do Gemini.

## Documentos de especificação

- `.specify/memory/constitution.md`: emenda do Princípio VI (narração segmentada, aprovação, voz no navegador).
- `specs/006-gemini-narration-integration/`: `deployment.md`, `validation/live-run.md`,
  `validation/direcionamento-B.txt`, `validation/visual/*.png` (21 capturas) e este relatório.
