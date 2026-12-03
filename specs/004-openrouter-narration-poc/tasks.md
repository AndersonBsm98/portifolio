---

description: "Task list for 004-openrouter-narration-poc"
---

# Tasks: POC de narração de vídeo com modelo gratuito via OpenRouter

**Input**: Design documents from `specs/004-openrouter-narration-poc/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: incluídos. A spec (FR-023, SC-008) e o plano pedem unit tests sem rede para as regras (validação, frames, cliente, relatório) e testes manuais marcados `openrouter`, que são o próprio entregável da POC.

**Organization**: tarefas agrupadas por user story. Todos os caminhos são relativos à raiz do repositório (`D:\portifolio`). Os comandos rodam em `backend/` com `.\.venv\Scripts\python`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivo diferente, sem dependência de tarefa incompleta)
- **[Story]**: US1, US2 ou US3 (spec.md)

## Regras que valem para todas as tarefas

- **Não** alterar nada em `backend/app/`, `backend/alembic/`, `frontend/` ou nas rotas (FR-024). Fora de `backend/tests/openrouter/`, só mudam `backend/pytest.ini`, `.gitignore` e `backend/.env`.
- **Nenhuma dependência nova**: usar apenas `httpx`, `pydantic-settings`, a biblioteca padrão e o FFmpeg/ffprobe chamados por `subprocess` com lista de argumentos.
- A chave nunca aparece em `print`, log, exceção ou arquivo (FR-002, research R11).
- Todas as mensagens ao usuário são em pt-BR. Métricas ausentes aparecem como `"indisponível"`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: estrutura da POC e isolamento da suíte padrão

- [X] T001 Criar `backend/tests/openrouter/__init__.py` (vazio) e a pasta `backend/tests/openrouter/prompts/`. Não criar `results/` nem `assets/` no código: são criadas em tempo de execução com `mkdir(parents=True, exist_ok=True)`
- [X] T002 Em `backend/pytest.ini`, registrar o marcador `openrouter: testes manuais da POC OpenRouter com rede (rodar com: pytest tests/openrouter -m openrouter -s)` e trocar `addopts = -m "not ai_local"` por `addopts = -m "not ai_local and not openrouter"`. Manter o marcador `ai_local` e o restante do arquivo como estão
- [X] T003 [P] Em `.gitignore` (raiz), na seção "Mídia do portfólio … e segredos", acrescentar `backend/tests/openrouter/results/` e `backend/tests/openrouter/assets/`
- [X] T004 [P] Criar `backend/tests/openrouter/prompts/narration.md` com o prompt da seção 10 da descrição original, palavra por palavra (de "Você é um especialista em comunicação técnica…" até "…Retorne exclusivamente um JSON válido contendo a duração total do vídeo, o idioma e os segmentos da narração."), sem cabeçalho nem comentários, para que o arquivo inteiro seja o prompt (FR-013)
- [X] T005 [P] No **final** de `backend/.env`, acrescentar `OPENROUTER_API_KEY=` (vazio, o proprietário preenche), `OPENROUTER_BASE_URL=https://openrouter.ai/api/v1` e `OPENROUTER_MODEL=google/gemma-4-26b-a4b-it:free`, depois de um comentário `# POC 004 — OpenRouter (experimental)`. Antes, ler o arquivo e conferir que nenhuma variável `OPENROUTER_*` já existe. Não alterar nem reordenar as linhas existentes (`AI_*` e as demais)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: configuração, cliente HTTP com erros, retentativa e orçamento, e escrita segura de resultados. As três user stories dependem disso

**⚠️ CRITICAL**: nenhuma user story começa antes do fim desta fase

- [X] T006 Criar `backend/tests/openrouter/settings.py` com `PocSettings(BaseSettings)`:
  - `model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")`, importando `BACKEND_DIR` de `app.core.config` (só leitura).
  - Campos e padrões **exatamente** como em data-model.md › PocSettings:
    - `OPENROUTER_API_KEY: SecretStr = SecretStr("")`
    - `OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"` (remover a `/` final num validator)
    - `OPENROUTER_MODEL: str = "google/gemma-4-26b-a4b-it:free"`
    - `OPENROUTER_VIDEO_PATH: Path = Path(r"D:\portifolio\video\projects\0e07309e-7a90-4c16-9d2a-59151ce67ae1\video.mp4")`
    - `OPENROUTER_PROMPT_PATH: Path`, com padrão `Path(__file__).parent / "prompts" / "narration.md"`
    - `OPENROUTER_STRATEGY: Literal["auto","video","frames"] = "auto"`
    - `OPENROUTER_TIMEOUT_SECONDS: int = 180` (> 0)
    - `OPENROUTER_MAX_RETRIES: int = 1`, restrito a "De 0 a 1"
    - `OPENROUTER_MAX_FRAMES: int = 20`, restrito a "De 1 a 20"
    - `OPENROUTER_FRAME_INTERVAL_SECONDS: float = 2.0` (> 0)
    - `OPENROUTER_FRAME_DIFF_THRESHOLD: float = 4.0`, restrito a "De 0 a 255"
    - `OPENROUTER_MAX_VIDEO_MB: int = 20`
    - `OPENROUTER_MAX_VIDEO_SECONDS: int = 120`
    - `FFMPEG_BIN: str = "ffmpeg"`, `FFPROBE_BIN: str = "ffprobe"`
  - Funções `load_settings() -> PocSettings`, `results_dir() -> Path` (`Path(__file__).parent / "results"`, criada sob demanda) e `public_config(s) -> dict`, que devolve todos os campos **menos** a chave, para o relatório.
- [X] T007 Criar `backend/tests/openrouter/client.py`, parte base:
  - `class PocError(Exception)` com `code`, `message`, `retryable`, `detail`. Os códigos (constantes ou `Literal`) são exatamente os da tabela de research R5: `KEY_MISSING`, `KEY_INVALID`, `MODEL_UNAVAILABLE`, `MODEL_NOT_FREE`, `MODEL_NO_VISUAL_INPUT`, `CREDITS_REQUIRED`, `RATE_LIMITED`, `TIMEOUT`, `CONNECTION_FAILED`, `VIDEO_NOT_FOUND`, `VIDEO_FORMAT`, `VIDEO_TOO_LARGE`, `VIDEO_TOO_LONG`, `FRAMES_FAILED`, `EMPTY_RESPONSE`, `INVALID_JSON`, `TIMESTAMPS_INCONSISTENT`, `VIDEO_REJECTED`, cada um com a mensagem pt-BR da tabela.
  - `@dataclass ApiCall` com os campos de data-model.md › ApiCall (`kind: "metadata"|"generation"`, `purpose: "key_check"|"model_check"|"text"|"video"|"frames"`, `attempt`, `started_at`, `elapsed_seconds`, `http_status`, `requested_model`, `used_model`, `generation_id`, `prompt_tokens`, `completion_tokens`, `reasoning_tokens`, `cost`, `finish_reason`, `error`) e `to_dict()`.
  - `class OpenRouterClient(settings, transport: httpx.BaseTransport | None = None)`:
    - Se a chave estiver vazia, levanta `KEY_MISSING` **no construtor**, sem nenhuma requisição.
    - Se `OPENROUTER_MODEL` não terminar em `:free`, levanta `MODEL_NOT_FREE` no construtor (FR-003).
    - Guarda `calls: list[ApiCall]` e o contador `generation_calls`, com `GENERATION_BUDGET = 5` (SC-006). Passar do orçamento levanta `PocError("RATE_LIMITED", "Orçamento de 5 requisições de geração da POC esgotado")`, sem chamar a API.
    - Tem um único contador de retentativas para o ciclo inteiro, limitado por `OPENROUTER_MAX_RETRIES`.
    - Um método `_request(method, path, *, kind, purpose, json=None)` que mede o tempo com `time.perf_counter` e mapeia: 401 → `KEY_INVALID`; 402 → `CREDITS_REQUIRED`; 404 → `MODEL_UNAVAILABLE`; 429 → `RATE_LIMITED`; 400 → `VIDEO_REJECTED` quando `purpose == "video"`, senão um erro genérico com `detail = error.message`; 5xx → retentável; `httpx.TimeoutException` → `TIMEOUT`; `httpx.TransportError` → `CONNECTION_FAILED`.
    - Retentativa (research R5): só em TIMEOUT, CONNECTION_FAILED, 5xx, ou 429 com `Retry-After` ≤ 30 s. Espera `Retry-After` ou 5 s. Nunca em 400/401/402/403/404.
    - A chave só entra no cabeçalho `Authorization`. As mensagens de erro nunca trazem cabeçalhos.
- [X] T008 [P] Criar `backend/tests/openrouter/report.py`, parte base:
  - `UNAVAILABLE = "indisponível"` e `fmt(value)`, que devolve `UNAVAILABLE` para `None`.
  - `assert_no_secret(text: str, secret: str)`: levanta `RuntimeError("conteúdo contém a chave; arquivo não gravado")` se `secret` não for vazio e aparecer no texto.
  - `write_json(name, data, secret)` e `write_text(name, text, secret)`: gravam em `results_dir()` em UTF-8 (JSON com `ensure_ascii=False, indent=2`), sempre passando antes por `assert_no_secret`.
  - `read_json(name) -> dict | None`.
- [X] T009 [P] Criar `backend/tests/openrouter/test_client.py` (sem marcador, sem rede, com `httpx.MockTransport`), cobrindo:
  - chave vazia → `KEY_MISSING` sem requisição;
  - modelo sem `:free` → `MODEL_NOT_FREE`;
  - mapeamento 401, 402, 404, 429 e timeout;
  - 5xx repetido só 1 vez no ciclo; 400 nunca repetido;
  - a 6ª geração é bloqueada pelo orçamento;
  - `assert_no_secret` barra a gravação;
  - `repr(settings)` não contém a chave.

**Checkpoint**: `pytest tests/openrouter -q` passa sem chave e sem rede

---

## Phase 3: User Story 1 - Confirmar conectividade com o modelo gratuito (Priority: P1) 🎯 MVP

**Goal**: autenticar, confirmar que o modelo existe, é gratuito e aceita entrada visual, e receber uma resposta de texto em pt-BR com métricas (spec US1, FR-004 a FR-007)

**Independent Test**: `pytest tests/openrouter -m openrouter -k connection -s` mostra a resposta em pt-BR, o tempo, o modelo usado, os tokens e o custo, e grava `results/connection.json` com `"ok": true`. Com a chave vazia, termina em `KEY_MISSING` sem requisição

- [X] T010 [US1] Em `backend/tests/openrouter/client.py`, implementar os métodos de metadados (contracts/openrouter-requests.md › M1 e M2):
  - `get_key() -> dict`: `GET /key`, `kind="metadata"`, `purpose="key_check"`. Devolve só `is_free_tier`, `limit`, `usage` e `rate_limit`, quando existirem. **Nunca** devolve nem grava `label`.
  - `get_model_info() -> dict`: `GET /models/{OPENROUTER_MODEL}/endpoints`, `purpose="model_check"`. Devolve `available`, `input_modalities`, `free`, `provider`, `context_length`, `max_completion_tokens`. Endpoints vazios → `MODEL_UNAVAILABLE`. Algum `pricing.prompt` ou `pricing.completion` diferente de `"0"` → `MODEL_NOT_FREE`. Nenhum endpoint com `status == 0` → `MODEL_UNAVAILABLE`.
- [X] T011 [US1] Em `backend/tests/openrouter/client.py`, implementar `chat(messages, *, purpose, max_tokens, response_format=None) -> tuple[dict, ApiCall]`:
  - `POST /chat/completions` com corpo `{"model": OPENROUTER_MODEL, "temperature": 0.2, "max_tokens": max_tokens, "messages": messages}`, mais `response_format` quando passado. **Proibido** enviar `models`, `route` ou `provider`.
  - Preenche `ApiCall` a partir de `id`, `model`, `choices[0].finish_reason`, `usage.prompt_tokens`, `usage.completion_tokens`, `usage.completion_tokens_details.reasoning_tokens` e `usage.cost`.
  - Trava de modelo pago (research R3): se `usage.cost > 0`, ou se `used_model` não for o pedido nem o mesmo id sem `:free` (comparação sem diferenciar maiúsculas), levanta `MODEL_NOT_FREE` **depois** de registrar a chamada.
  - Conteúdo vazio → `EMPTY_RESPONSE`.
  - Devolve o corpo original e a `ApiCall`.
- [X] T012 [US1] Criar `backend/tests/openrouter/test_connection.py` com `pytestmark = pytest.mark.openrouter` e um teste `test_connection` que:
  1. carrega `load_settings()`; se a chave estiver vazia, grava `connection.json` com `ok=false, error=KEY_MISSING` e chama `pytest.fail` com a mensagem clara;
  2. chama `get_key()` e `get_model_info()`;
  3. se `input_modalities` não tiver `image` nem `video`, registra `MODEL_NO_VISUAL_INPUT` (`ok=false`);
  4. envia G1 com o prompt da spec §7, *"Responda em português do Brasil confirmando que a integração com o OpenRouter está funcionando e explique brevemente sua capacidade de interpretação visual."*, com `max_tokens=512`;
  5. imprime no terminal a resposta, o modelo pedido e o usado, o tempo, os tokens e o custo (usando `fmt`);
  6. grava `results/connection.json` no formato de contracts/results-files.md › connection.json, com `executed_at` em ISO e fuso local e `calls`;
  7. em qualquer `PocError`, grava `ok=false` com `error={code,message,detail}` e falha com a mensagem pt-BR, **sem** tentar outro modelo.
- [ ] T013 [US1] ⏳ PENDENTE: chave ainda não fornecida; execução sem chave validada (`KEY_MISSING`, nenhuma requisição). (manual, precisa da chave do proprietário em `backend/.env`) Rodar `.\.venv\Scripts\python -m pytest tests/openrouter -m openrouter -k connection -s` e conferir `backend/tests/openrouter/results/connection.json` (`ok=true`, modalidades, `cost` 0 ou `null`). Se a chave ainda não existir, registrar a pendência e seguir só com as tarefas sem rede, **sem simular resultados**

**Checkpoint**: conectividade confirmada. A US2 só pode rodar de verdade com `connection.json` em `ok=true`

---

## Phase 4: User Story 2 - Gerar narração segmentada a partir do vídeo real (Priority: P2)

**Goal**: validar o vídeo, enviá-lo (estratégia A, ou B com até 20 frames), receber o JSON, validar com as regras R9 e gravar `raw_response.json` e `narracao.json` (spec US2, FR-008 a FR-015, FR-017, FR-018)

**Independent Test**: com `connection.json` em `ok=true`, `pytest tests/openrouter -m openrouter -k narration -s` grava `raw_response.json` e `narracao.json`, com a estratégia e o resultado da validação. Com `OPENROUTER_VIDEO_PATH` inexistente, termina em `VIDEO_NOT_FOUND` sem requisição

### Tests for User Story 2

- [X] T014 [P] [US2] Criar `backend/tests/openrouter/test_narration_rules.py` (sem marcador, sem rede) com casos para `narration.py`:
  - `parse_timestamp`: `"00:05"`→5, `"1:02:03"`→3723, `7.5`→7.5, `"abc"`→erro;
  - `extract_json`: os 3 modos `direct`, `fenced_block` e `brace_slice`, e `failed`;
  - cada regra de research R9 aprovada e reprovada: `json_valid`, `required_fields`, `has_segments`, `timestamp_format`, `start_before_end`, `chronological`, `no_overlap` (encostar é permitido), `within_duration` (tolerância de 1 s), `declared_duration` (aviso com mais de 2 s de diferença), `text_non_empty` (< 3 palavras reprova), `language_pt_br` (texto em inglês reprova), `speech_rate` (> 3,5 palavras/s reprova; < 1,0 só avisa), `coverage` (< 70% só avisa);
  - o status é `failed` com uma regra bloqueante reprovada e `passed` quando só há avisos.
- [X] T015 [P] [US2] Criar `backend/tests/openrouter/test_frame_selection.py` (sem marcador, sem rede) com casos para as funções puras de `media.py`:
  - `candidate_timestamps(41.57, 2.0, 20)` devolve 20 instantes crescentes dentro de (0, 41.57), redistribuídos a partir dos 21 candidatos `1, 3, …, 41`;
  - `candidate_timestamps(10, 2.0, 20)` devolve `[1,3,5,7,9]`;
  - `select_distinct(thumbs, threshold=4.0)` sempre mantém o primeiro, descarta um frame com diferença < 4,0 **em relação ao último mantido** e mantém um com diferença ≥ 4,0;
  - `mean_abs_diff` entre bytes iguais dá 0;
  - `fmt_mmss(65.4) == "01:05"`.

### Implementation for User Story 2

- [X] T016 [P] [US2] Criar `backend/tests/openrouter/narration.py` com funções puras (research R8 e R9; contracts/narration.schema.json):
  - `parse_timestamp(value) -> float`;
  - `fmt_mmss(seconds) -> str`;
  - `extract_json(content: str) -> tuple[dict | None, Literal["direct","fenced_block","brace_slice","failed"]]`, com uma única tentativa, nesta ordem;
  - `validate(narration: dict | None, real_duration: float) -> dict` devolvendo `{"status": "passed"|"failed"|"not_run", "checks": [{"rule","severity":"blocking"|"warning","passed","message","segment_index"?}]}`, com as 13 regras e limites de R9. Constantes no topo: `END_TOLERANCE_S = 1.0`, `DECLARED_DURATION_TOLERANCE_S = 2.0`, `MIN_WORDS = 3`, `MAX_WPS = 3.5`, `MIN_WPS_WARN = 1.0`, `MIN_COVERAGE = 0.70`, e as listas de palavras comuns PT e EN para `language_pt_br`. Se `language` não estiver em {`pt-BR`, `pt_BR`, `pt`} ou o texto tiver mais palavras comuns em inglês que em português, a regra reprova;
  - `enrich_segments(narration) -> list[dict]`, que acrescenta `index`, `start_seconds`, `end_seconds`, `word_count` e `words_per_second` sem mudar o `text`;
  - `format_instruction(real_duration: float, frames: bool) -> str`, a instrução fixa de contracts/openrouter-requests.md › G2: duração real em segundos com 2 casas, timestamps `MM:SS` entre `00:00` e `fmt_mmss(duração)`, JSON exato `{duration_seconds, language:"pt-BR", segments:[{start,end,text}]}`, cerca de 2 a 3 palavras por segundo, e, se `frames=True`, a frase *"Os frames são amostras do vídeo; use os timestamps indicados como referência temporal."*;
  - `build_messages(prompt: str, visual_parts: list[dict], real_duration: float, frames: bool) -> list[dict]`, com uma única mensagem `user`: texto do prompt, depois as partes visuais, depois `format_instruction`. **Nenhum** outro contexto do projeto (Clarificação 1, FR-012).
- [X] T017 [P] [US2] Criar `backend/tests/openrouter/media.py`, parte vídeo:
  - `@dataclass VideoInfo` (data-model.md › VideoInfo: `path`, `exists`, `size_bytes`, `format`, `codec`, `duration_seconds`, `width`, `height`, `has_audio`, `audio_sent=False`);
  - `inspect_video(settings) -> VideoInfo`, com validações nesta ordem:
    1. não existe → `PocError("VIDEO_NOT_FOUND")`, com o caminho esperado na mensagem;
    2. `app.integrations.ai.media_processor.probe(path, settings.FFPROBE_BIN, settings.OPENROUTER_MAX_VIDEO_SECONDS)`, convertendo `MediaError` para `UNSUPPORTED_MEDIA`/codec → `VIDEO_FORMAT`, `VIDEO_TOO_LONG` → `VIDEO_TOO_LONG` e os demais → `VIDEO_FORMAT`;
    3. `has_audio` por `ffprobe -v error -select_streams a -show_entries stream=codec_type -of json`;
  - `check_direct_limits(info, settings)`: tamanho > `OPENROUTER_MAX_VIDEO_MB` MB → `VIDEO_TOO_LARGE`;
  - `video_part(info) -> dict`, que devolve `{"type":"video_url","video_url":{"url":"data:video/mp4;base64,…"}}`.
- [X] T018 [US2] Em `backend/tests/openrouter/media.py`, parte frames (research R7; depende de T017, mesmo arquivo):
  - `candidate_timestamps(duration, interval, max_frames)`: centros das janelas `interval/2 + k*interval < duration`; se houver mais que `max_frames`, redistribuir em `max_frames` pontos uniformes `duration*(i+0.5)/max_frames`;
  - `extract_frame(path, t, out_dir, ffmpeg) -> (jpeg_path, thumb_bytes)`, com duas execuções FFmpeg: JPEG `-ss t -frames:v 1 -vf "scale='if(gt(iw,ih),min(768,iw),-2)':'if(gt(iw,ih),-2,min(768,ih))'" -q:v 3`, e miniatura `-vf scale=32:32,format=gray -f rawvideo -` lida do stdout (1024 bytes);
  - `mean_abs_diff(a, b) -> float`;
  - `select_distinct(items, threshold)`, que preenche `kept` e `diff_from_previous_kept`;
  - `extract_frames(info, settings, out_dir) -> list[Frame]` (`@dataclass Frame` de data-model.md: `index`, `timestamp_seconds`, `timestamp_label`, `path`, `diff_from_previous_kept`, `kept`), devolvendo todos os candidatos com `kept`. Falha do FFmpeg, ou nenhum frame, → `PocError("FRAMES_FAILED")`;
  - `frame_parts(frames) -> list[dict]`, com os pares `{"type":"text","text":"Frame N — t=MM:SS"}` e `{"type":"image_url","image_url":{"url":"data:image/jpeg;base64,…"}}`, só dos frames mantidos e em ordem.
- [X] T019 [US2] Criar `backend/tests/openrouter/test_video_narration.py` com `pytestmark = pytest.mark.openrouter` e um teste `test_video_narration` que segue research R6 e o diagrama de estados de data-model.md:
  1. `read_json("connection.json")`; se não existir ou não tiver `ok`, chama `pytest.skip("Rode antes a etapa 1: pytest tests/openrouter -m openrouter -k connection -s")`;
  2. `inspect_video`, cujo erro termina **antes** de qualquer requisição;
  3. cria `OpenRouterClient` e chama `get_model_info()` de novo (o modelo pode ter mudado);
  4. escolhe a estratégia: `video` se `OPENROUTER_STRATEGY` for `video`, ou se for `auto` e `video` estiver nas modalidades; senão `frames`;
  5. na estratégia `video`, roda `check_direct_limits` e depois `chat(build_messages(prompt, [video_part], …), purpose="video", max_tokens=4096, response_format={"type":"json_object"})`. Se der `VIDEO_REJECTED`, `VIDEO_TOO_LARGE` ou `VIDEO_TOO_LONG` **e** a estratégia for `auto`, registra o erro como achado e passa para `frames`;
  6. na estratégia `frames`, extrai os frames num `tempfile.TemporaryDirectory()` e chama `chat(…frame_parts…, purpose="frames", …)`, imprimindo quantos frames foram mantidos e quantos descartados;
  7. aplica `extract_json`, `validate(…, info.duration_seconds)` e `enrich_segments`;
  8. grava `raw_response.json` (`strategy` e `responses[]` com `purpose`, `attempt`, `http_status`, `elapsed_seconds` e `body`) e `narracao.json` (`source`, `extraction`, `narration` original ou `null`, `segments_enriched`, `validation`) com `write_json`, **inclusive quando a validação falha** (FR-018);
  9. imprime no terminal a estratégia, a duração, o tamanho, a resolução, o áudio, os frames, o tempo total, os tokens, o custo, cada regra e os segmentos;
  10. o teste falha (`pytest.fail`) se `validation.status != "passed"` ou se houver `PocError`, depois de gravar tudo o que foi obtido. Respostas da API nunca são simuladas nem "corrigidas".
- [ ] T020 [US2] ⏳ PENDENTE (depende de T013). Fluxo das estratégias A e B ensaiado offline com API simulada — não substitui a execução real. (manual, depende de T013 com `ok=true`) Rodar `.\.venv\Scripts\python -m pytest tests/openrouter -m openrouter -k narration -s` com o vídeo de referência e conferir `results/raw_response.json` e `results/narracao.json`. Contar as requisições de geração em `raw_response.json` e em `connection.json` (≤ 5, SC-006)

**Checkpoint**: narração gerada, validada e salva, com a estratégia registrada

---

## Phase 5: User Story 3 - Relatório técnico e recomendação (Priority: P3)

**Goal**: `relatorio.md` com todas as métricas, as validações, a avaliação humana e a recomendação, regenerável sem chamar a API (spec US3, FR-016, FR-019, FR-020; contracts/results-files.md)

**Independent Test**: com `connection.json`, `raw_response.json` e `narracao.json` já existentes, `python -m tests.openrouter.report` gera `relatorio.md` com as 12 seções, "indisponível" onde faltar dado e a recomendação "pendente de avaliação humana" enquanto houver notas `null`

### Tests for User Story 3

- [X] T021 [P] [US3] Criar `backend/tests/openrouter/test_report.py` (sem marcador, sem rede, com `tmp_path` e `monkeypatch` em `results_dir`), cobrindo:
  - `evaluate_human`: as 4 notas 5,4,4,4 → média 4,25, `aprovada`; as notas 5,5,5,4 com `ausencia_de_invencoes`=4 → `reprovada`; qualquer nota `null` → `pendente`; nota fora de 1 a 5 → erro;
  - `render_report` com métricas `None` mostra "indisponível";
  - o relatório contém os 12 títulos de seção na ordem de contracts/results-files.md;
  - "Recomendação final" diz "pendente de avaliação humana" quando a avaliação está pendente;
  - `ensure_human_template` não sobrescreve um arquivo já preenchido.

### Implementation for User Story 3

- [X] T022 [US3] Em `backend/tests/openrouter/report.py`, implementar:
  - `ensure_human_template()`, que cria `avaliacao_humana.json` no formato de contracts/results-files.md só se ele não existir;
  - `evaluate_human(data) -> {"media": float|None, "estado": "aprovada"|"reprovada"|"pendente", "notas": {...}}`, aprovando com `media >= 4 and ausencia_de_invencoes == 5` (FR-016, SC-005);
  - `render_report(connection, raw, narracao, human, config) -> str`, com as 12 seções **nesta ordem**: 1 Resumo; 2 Configuração (de `public_config`, sem a chave); 3 Vídeo; 4 Métricas por requisição (tabela de `ApiCall`, total de gerações e de metadados, tempo total); 5 Validações automáticas; 6 Narração gerada; 7 Avaliação humana; 8 Erros encontrados; 9 Limitações identificadas (incluir sempre: limites da cota informados por `GET /key`; se o áudio estava presente e foi enviado junto na estratégia A; limites próprios de 20 MB e 120 s; que os timestamps na estratégia B têm resolução de cerca de 2 s); 10 Pontos positivos e Pontos negativos (derivados das validações, das métricas e dos comentários humanos, ou "a definir após avaliação humana"); 11 Critérios de aceite da spec (os 16 itens da seção 16 da descrição original, cada um ✅, ❌ ou ⏳ calculado a partir dos arquivos); 12 Recomendação final ("pendente de avaliação humana" até as 4 notas existirem; depois, `viavel`, `viavel_com_ressalvas` ou `nao_viavel` do avaliador, com a justificativa pela aprovação, pelas métricas e pelos erros);
  - `generate() -> Path`, que lê os 4 arquivos, renderiza e grava `relatorio.md` com `write_text` (secret = a chave das settings);
  - bloco `if __name__ == "__main__":` que chama `generate()` e imprime o caminho, para rodar com `python -m tests.openrouter.report` em `backend/` **sem nenhuma chamada HTTP**.
- [X] T023 [US3] Ligar o relatório às execuções:
  - em `backend/tests/openrouter/test_video_narration.py`, num `finally`, chamar `ensure_human_template()` e `generate()`, mesmo depois de erro ou validação reprovada;
  - em `backend/tests/openrouter/test_connection.py`, chamar `generate()` também quando `ok=false`, para que uma falha na etapa 1 gere um relatório parcial com o erro.
- [ ] T024 [US3] ⏳ PENDENTE (depende de T020). (manual, proprietário) Assistir ao vídeo de referência, preencher `backend/tests/openrouter/results/avaliacao_humana.json` (4 notas de 1 a 5, comentários, `recomendacao`) e rodar `.\.venv\Scripts\python -m tests.openrouter.report`. Conferir que a seção 7 mostra média e estado, e que a seção 12 deixou de estar pendente

**Checkpoint**: relatório completo, com a recomendação fundamentada

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T025 [P] Criar `backend/tests/openrouter/README.md` com as instruções de reprodução (entregável 7): pré-requisitos, as 3 variáveis do `.env`, as variáveis opcionais (com link para `specs/004-openrouter-narration-poc/data-model.md`), os comandos da etapa 1, da etapa 2 e do relatório, como preencher a avaliação humana, onde ficam os resultados e o aviso de que a pasta `results/` não é versionada. Pode remeter a `specs/004-openrouter-narration-poc/quickstart.md` sem repetir tudo
- [ ] T026 ⚠️ PARCIAL (2026-12-01): os 46 testes novos sem rede passam e os `openrouter` ficam *deselected*; a suíte existente não rodou porque o banco de testes (Docker `postgres:17`) estava desligado — repetir com o Docker ativo. Rodar a suíte padrão do backend (`.\.venv\Scripts\python -m pytest` em `backend/`) e confirmar que ela passa como antes, com os testes `openrouter` *deselected* e os novos unit tests (`test_client.py`, `test_narration_rules.py`, `test_frame_selection.py`, `test_report.py`) aprovados (SC-008)
- [X] T027 Verificar a segurança e o escopo:
  - buscar o valor da chave em `backend/tests/openrouter/` (incluindo `results/`): nenhuma ocorrência;
  - confirmar que `backend/app/`, `backend/alembic/` e `frontend/` não mudaram (comparar datas de modificação com o início da feature ou usar `git status`, se houver repositório);
  - confirmar que `.gitignore` cobre `backend/.env`, `results/` e `assets/` (FR-002, FR-024, FR-026).
- [ ] T028 ⏳ PARCIAL: seção 2 (sem rede) e cenários de chave vazia e vídeo inexistente verificados; seções 3–6 dependem da chave. Rodar o roteiro de `specs/004-openrouter-narration-poc/quickstart.md` (seções 2 a 6, incluindo os cenários de chave vazia, modelo sem `:free` e vídeo inexistente) e marcar a checagem final. Resumir para o proprietário o resultado da seção "Critérios de aceite" e a recomendação do `relatorio.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências. T002, T003, T004 e T005 são independentes entre si depois de T001.
- **Foundational (Phase 2)**: depende da Phase 1. T006 vem antes de T007. T008 e T009 podem rodar em paralelo com T007 (arquivos diferentes; T009 precisa de T006, T007 e T008 prontos para passar).
- **US1 (Phase 3)**: depende da Phase 2. T010 → T011 → T012 → T013.
- **US2 (Phase 4)**: depende da Phase 2 para o código. A **execução real** (T020) depende de T013 (`connection.json` com `ok=true`), como pede a FR-007. T014, T015, T016 e T017 podem rodar em paralelo; T018 depende de T017; T019 depende de T011, T016 e T018.
- **US3 (Phase 5)**: o código (T021–T023) depende só da Phase 2 e dos formatos de contracts/. T023 depende de T012 e T019. T024 depende de T020.
- **Polish (Phase 6)**: depois das stories que se quer entregar. T026 pode rodar a qualquer momento depois da Phase 2, e de novo no fim.

### User Story Dependencies

- **US1 (P1)**: independente. É o MVP.
- **US2 (P2)**: o código é independente. A execução precisa da US1 confirmada (regra de negócio FR-007, não acoplamento de código).
- **US3 (P3)**: o código é independente (renderiza a partir de arquivos). O conteúdo útil depende de execuções da US1 e da US2.

### Parallel Opportunities

- Phase 1: T003, T004 e T005.
- Phase 2: T008 e T009, enquanto T007 é escrito.
- US2: T014, T015, T016 e T017, que são quatro arquivos diferentes.
- US3: T021 em paralelo com T022 (o teste é escrito contra o contrato).
- Depois da Phase 2, o código de US2 e US3 pode ser escrito em paralelo com US1. Só as execuções manuais (T013 → T020 → T024) são sequenciais.

---

## Parallel Example: User Story 2

```text
Task: "T014 [US2] Unit tests das regras em backend/tests/openrouter/test_narration_rules.py"
Task: "T015 [US2] Unit tests da seleção de frames em backend/tests/openrouter/test_frame_selection.py"
Task: "T016 [US2] Regras e extração de JSON em backend/tests/openrouter/narration.py"
Task: "T017 [US2] Inspeção do vídeo em backend/tests/openrouter/media.py"
# depois: T018 (frames, mesmo arquivo de T017) → T019 (teste de integração) → T020 (execução)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 e Phase 2, com a suíte sem rede verde.
2. Phase 3 (US1) e T013 com a chave real.
3. **PARAR e VALIDAR**: se `MODEL_UNAVAILABLE`, `MODEL_NO_VISUAL_INPUT`, `KEY_INVALID` ou `CREDITS_REQUIRED` aparecerem, a POC termina aqui com esse achado (Clarificação 2), e o relatório parcial é gerado depois da US3.

### Incremental Delivery

1. Setup e Foundational → base testada sem rede.
2. US1 → conectividade comprovada (MVP).
3. US2 → narração real validada e salva.
4. US3 → relatório e avaliação humana → recomendação final.
5. Polish → README, suíte completa, verificação de segurança e escopo.

### Orçamento de cota durante a implementação

- Rodar as tarefas manuais (T013, T020) **uma vez cada**. Ajustes de código devem ser validados pelos unit tests, sem rede.
- Repetir a T020 (por exemplo, com `OPENROUTER_STRATEGY=frames` para comparar) **só com aprovação do proprietário**, e registrar a repetição no relatório.

---

## Notes

- [P] = arquivos diferentes, sem dependência pendente.
- Toda resposta real da API fica gravada como veio. Nada é simulado, e nada passa a valer sem a avaliação humana.
- Se a chave ainda não tiver sido fornecida, implementar tudo e parar antes de T013, avisando o proprietário.
