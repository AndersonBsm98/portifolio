---

description: "Task list for 005-gemini-video-narration-poc"
---

# Tasks: POC de interpretação e narração de vídeo com a API do Google Gemini

**Input**: Design documents from `specs/005-gemini-video-narration-poc/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: incluídos. A spec (FR-028, FR-032, SC-008) e o plano pedem unit tests sem rede, com um cliente falso do SDK, e testes manuais marcados `gemini` com a API real, que são o entregável.

**Organization**: tarefas agrupadas por user story. Os caminhos são relativos a `D:\portifolio`. Os comandos rodam em `backend/` com `.\.venv\Scripts\python`.

## Format: `[ID] [P?] [Story] Description`

## Regras que valem para todas as tarefas

- **Não** alterar `backend/app/`, `backend/alembic/`, `frontend/`, `backend/tests/openrouter/` (só importar) nem o vídeo original (FR-029). Fora de `backend/tests/gemini/`, só mudam `backend/pytest.ini`, `backend/requirements-dev.txt`, `backend/.env.example`, `.gitignore` e `backend/.env`.
- A chave nunca aparece em `print`, exceção, log ou arquivo (FR-003). As exceções do SDK são convertidas usando só `code`, `status` e `message`.
- Proibido em qualquer geração: `tools`, `cached_content`, `processing="agentic"` e `fps` acima de 1 (FR-018a).
- Mensagens em pt-BR. Métricas ausentes aparecem como `"indisponível"`. O custo aparece **sempre** como `"indisponível (a API não informa)"`.
- Toda impressão no terminal usa `tests.openrouter.report.say` (tolerante ao console cp1252 do Windows).

---

## Phase 1: Setup

- [X] T001 Criar `backend/tests/gemini/__init__.py` (vazio). A pasta `results/` é criada em tempo de execução
- [X] T002 Em `backend/pytest.ini`, acrescentar o marcador `gemini: testes manuais da POC Gemini com rede (rodar com: pytest tests/gemini -m gemini -s)` e trocar o `addopts` para `-m "not ai_local and not openrouter and not gemini"`. Manter os demais marcadores
- [X] T003 [P] Em `backend/requirements-dev.txt`, acrescentar `google-genai>=3.6,<4` com o comentário `# POC 005 (experimental) — SDK oficial do Gemini; fora da aplicação`. Instalar com `.\.venv\Scripts\python -m pip install -r requirements-dev.txt` e confirmar `from google import genai`
- [X] T004 [P] Em `.gitignore`, acrescentar `backend/tests/gemini/results/` logo depois das linhas da POC 004
- [X] T005 [P] Em `backend/.env.example`, acrescentar no fim, **sem valores reais**: `# POC 005 — Gemini (experimental)`, `GEMINI_API_KEY=`, `GEMINI_MODEL=gemini-2.5-flash-lite`, `GEMINI_TIMEOUT_SECONDS=300`, `GEMINI_FREE_TIER_CONFIRMED=false`, `GEMINI_VIDEO_UPLOAD_AUTHORIZED=false`
- [X] T006 [P] Em `backend/.env`, conferir antes que não exista `GEMINI_*` (se existir, reaproveitar e não duplicar) e acrescentar no fim as mesmas 5 variáveis da T005, com `GEMINI_API_KEY=` vazio. Não alterar nem reordenar as linhas existentes
- [X] T007 [P] Criar `backend/tests/gemini/prompt.txt` com o prompt da seção 10 da descrição original, **palavra por palavra** (de "Você é um especialista em comunicação técnica…" até "…Retorne exclusivamente um JSON válido contendo a duração total do vídeo, o idioma e os segmentos da narração."), sem cabeçalho

---

## Phase 2: Foundational (bloqueia todas as stories)

- [X] T008 Criar `backend/tests/gemini/settings.py` com `GeminiSettings(BaseSettings)`:
  - `env_file=BACKEND_DIR/".env"` (importar `BACKEND_DIR` de `app.core.config`), `extra="ignore"`.
  - Campos e padrões exatamente como em data-model.md › GeminiSettings: `GEMINI_API_KEY: SecretStr=""`; `GEMINI_MODEL="gemini-2.5-flash-lite"` (validator: deve conter `flash-lite`); `GEMINI_TIMEOUT_SECONDS: int=300` (> 0); `GEMINI_FREE_TIER_CONFIRMED: bool=False`; `GEMINI_VIDEO_UPLOAD_AUTHORIZED: bool=False`; `GEMINI_VIDEO_PATH` = vídeo `0e07309e-…/video.mp4` (reusar `tests.openrouter.settings.REFERENCE_VIDEO`); `GEMINI_PROMPT_PATH = Path(__file__).parent/"prompt.txt"`; `GEMINI_STRUCTURED_OUTPUT: bool=True`; `GEMINI_MAX_OUTPUT_TOKENS: int=8192` (de 512 a 65536); `GEMINI_POLL_INTERVAL_SECONDS: float=5.0` (de 1 a 30); `GEMINI_MAX_RETRIES: int=1` (de 0 a 1); `GEMINI_MAX_VIDEO_MB: int=2048`; `FFPROBE_BIN="ffprobe"`.
  - Propriedade `api_key`.
  - Funções `load_settings()`, `results_dir()` (`Path(__file__).parent/"results"`, criada sob demanda) e `public_config(s)` (sem a chave; a chave aparece como `"configurada"` ou `"ausente"`).
- [X] T009 Criar `backend/tests/gemini/client.py`, parte base:
  - `GeminiError(Exception)` com `code`, `message`, `retryable`, `detail`, `retry_after`, mais o dicionário `MESSAGES` em pt-BR com **todos** os códigos de research R6: `KEY_MISSING`, `KEY_INVALID`, `PERMISSION_DENIED`, `MODEL_UNAVAILABLE`, `NO_FREE_MODEL`, `BILLING_REQUIRED`, `FREE_TIER_NOT_CONFIRMED`, `RATE_LIMITED`, `QUOTA_EXHAUSTED`, `TOKEN_LIMIT`, `TRUNCATED`, `TIMEOUT`, `CONNECTION_FAILED`, `VIDEO_NOT_FOUND`, `VIDEO_FORMAT`, `VIDEO_TOO_LARGE`, `VIDEO_TOO_LONG`, `UPLOAD_NOT_AUTHORIZED`, `UPLOAD_FAILED`, `FILE_PROCESSING_FAILED`, `FILE_PROCESSING_TIMEOUT`, `FILE_DELETE_FAILED`, `EMPTY_RESPONSE`, `BLOCKED`, `SCHEMA_UNSUPPORTED`, `INVALID_JSON`, `TIMESTAMPS_INCONSISTENT`.
  - `@dataclass GeminiCall` com os campos de data-model.md › GeminiCall (`kind: metadata|file|generation`; `purpose: model_get|model_list|text|upload|file_poll|narration|file_delete`) e `to_dict()`.
  - `map_exception(exc, *, purpose) -> GeminiError`:
    - `errors.APIError` com `code` 401, ou 400 com "API key not valid" → `KEY_INVALID`;
    - 403 citando o modelo, ou 404 → `MODEL_UNAVAILABLE`; 403 sem citar o modelo → `PERMISSION_DENIED`;
    - 400 com "billing" ou "free tier" → `BILLING_REQUIRED`;
    - 400 citando schema ou `response_json_schema` → `SCHEMA_UNSUPPORTED`;
    - 400 com "token" e "exceed" → `TOKEN_LIMIT`;
    - 429 com `quotaId` contendo `PerDay` → `QUOTA_EXHAUSTED` (não retentável); outro 429 → `RATE_LIMITED`, retentável **só** se `retryDelay` ≤ 30 s (ler `details[].retryDelay` como `"12s"`);
    - 500, 503, 504 → retentável;
    - `httpx.TimeoutException` → `TIMEOUT`; `httpx.TransportError` → `CONNECTION_FAILED`;
    - `detail` = `f"HTTP {code} {status}: {message}"`, com `message` cortada em 500 caracteres.
  - `class GeminiRunner(settings, client=None, sleep=time.sleep, clock=time.perf_counter)`:
    - `KEY_MISSING` no construtor se a chave estiver vazia, sem nenhuma chamada;
    - cria `genai.Client(api_key=settings.api_key, http_options=types.HttpOptions(timeout=settings.GEMINI_TIMEOUT_SECONDS*1000))`, a menos que receba um `client` falso;
    - `calls: list[GeminiCall]`; `GENERATION_BUDGET = 3`; um único contador de retentativas no ciclo, limitado por `GEMINI_MAX_RETRIES`;
    - `_call(kind, purpose, fn)` mede o tempo, registra, converte exceções com `map_exception`, aplica o orçamento (só `generation`) e repete no máximo uma vez se for retentável, esperando `retry_after` ou 5 s.
- [X] T010 [P] Criar `backend/tests/gemini/report.py`, parte base:
  - `write_text(name, text)` e `write_json(name, data)`: gravam em `results_dir()` em UTF-8, passando antes por `tests.openrouter.report.assert_no_secret(text, load_settings().api_key)`;
  - `read_json(name)`;
  - `ensure_human_template()`, que usa `tests.openrouter.report.human_template` e não sobrescreve;
  - reexportar `say`, `fmt`, `UNAVAILABLE`, `evaluate_human`, `CRITERIA` e `CRITERIA_LABELS` de `tests.openrouter.report`, sem copiar código.
- [X] T011 [P] Criar `backend/tests/gemini/test_unit_client.py` (sem marcador, sem rede), com um `FakeGenaiClient` (objetos `models`, `files` e métodos configuráveis), cobrindo:
  - chave vazia → `KEY_MISSING` sem chamada;
  - `map_exception` para 401, 403 citando o modelo, 403 genérico, 404, 400 de billing, 400 de schema, 429 `PerDay`, 429 com `retryDelay` "5s" (repete) e "60s" (não repete), 503 (repete uma vez no ciclo), timeout;
  - orçamento: a 4ª geração é bloqueada;
  - `repr(settings)` e as mensagens de erro não contêm a chave.

**Checkpoint**: `pytest tests/gemini -q` passa sem chave e sem rede

---

## Phase 3: User Story 1 - Conectividade com o modelo gratuito do Gemini (P1) 🎯 MVP

**Goal**: chave, confirmação de gratuidade, modelo (com troca única) e resposta de texto com métricas (spec US1; FR-005 a FR-009)

**Independent Test**: `pytest tests/gemini -m gemini -k connection -s` grava `results/connection.json` com `ok: true`, modelo usado, versão, tokens e tempo. Sem chave → `KEY_MISSING`; sem `GEMINI_FREE_TIER_CONFIRMED=true` → `FREE_TIER_NOT_CONFIRMED`, nos dois casos sem nenhuma geração

- [X] T012 [US1] Em `backend/tests/gemini/client.py`, implementar a seleção de modelo (research R1; data-model › ModelSelection):
  - constante `FREE_VIDEO_FLASH_LITE = ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite")` com o comentário `# fonte: ai.google.dev/gemini-api/docs/pricing e /models, consultados em 2026-12-01`;
  - `get_model(name)` (M1): lê `input_token_limit`, `output_token_limit`, `version`, `display_name`, `supported_actions`; calcula `max_video_seconds = input_token_limit*0.8/300`;
  - `pick_substitute(failed)` (M2): `models.list()` → nomes sem o prefixo `models/`, que contêm `flash-lite`, **não** contêm `tts`, `image`, `live`, `audio` nem `embedding`, têm `generateContent` em `supported_actions` e cuja **base** (sem sufixo de data ou `-preview`) está em `FREE_VIDEO_FLASH_LITE`; excluir `failed`; ordenar pela versão numérica, decrescente, preferindo os estáveis. Sem candidato → `NO_FREE_MODEL`;
  - `switch_model(reason)`: permitido **uma única vez** (`ModelSelection.switched`). Na segunda chamada → relança o erro original.
- [X] T013 [US1] Em `backend/tests/gemini/client.py`, implementar `generate(contents, *, purpose, config)`:
  - chama `client.models.generate_content(model=<em uso>, contents=..., config=...)` por `_call(kind="generation")`;
  - antes, confere que `config.tools` e `config.cached_content` estão vazios (`AssertionError` se não estiverem);
  - preenche `GeminiCall` com `model_version`, `response_id`, `usage_metadata` (`prompt_token_count`, `candidates_token_count`, `thoughts_token_count`, `total_token_count`, `prompt_tokens_details`→`{modality: token_count}`, `traffic_type`), `finish_reason` e `prompt_feedback.block_reason`;
  - `block_reason`, ou `finish_reason` em {`SAFETY`,`PROHIBITED_CONTENT`,`BLOCKLIST`,`SPII`,`RECITATION`} → `BLOCKED`; texto vazio → `EMPTY_RESPONSE`. `MAX_TOKENS` **não** gera exceção (vira regra de validação);
  - devolve `(response, call)`.
- [X] T014 [US1] Criar `backend/tests/gemini/test_connection.py` com `pytestmark = pytest.mark.gemini` e um teste `test_connection`:
  1. `load_settings()`; se `GEMINI_FREE_TIER_CONFIRMED` não for `true` → registra `FREE_TIER_NOT_CONFIRMED` com instruções (conferir no AI Studio que o projeto está sem faturamento e mudar para `true`), sem geração;
  2. `GeminiRunner`; `get_model`, e em `MODEL_UNAVAILABLE` → `switch_model`;
  3. G1 com o prompt da seção 7: *"Responda em português do Brasil confirmando o recebimento desta solicitação e explique brevemente sua capacidade de interpretação de vídeos."* e `GenerateContentConfig(temperature=0.2, max_output_tokens=512)`. Em `MODEL_UNAVAILABLE`, `PERMISSION_DENIED` citando o modelo ou `BILLING_REQUIRED` e ainda sem troca → `switch_model` e repetir G1 **uma vez**;
  4. imprimir a resposta, o modelo pedido e o usado, `model_version`, o tempo, os tokens e o custo "indisponível (a API não informa)". Avisar que a resposta de texto **não** prova que o modelo entende vídeo;
  5. gravar `connection.json` (contracts/results-files.md) com `free_tier={declared_by_owner, detected_by_api:false}`;
  6. em qualquer `GeminiError`, gravar `ok=false` com o erro e falhar com a mensagem pt-BR;
  7. no `finally`, gerar o relatório (depende de T024; até lá, protegido com `try/except ImportError`).
- [X] T015 [US1] (manual; precisa da chave e de `GEMINI_FREE_TIER_CONFIRMED=true` em `backend/.env`) Rodar `.\.venv\Scripts\python -m pytest tests/gemini -m gemini -k connection -s` **uma vez** e conferir `results/connection.json`. Se a chave não existir, registrar o impedimento (FR-032) e seguir só com as tarefas sem rede

**Checkpoint**: conectividade confirmada, ou impedimento documentado

---

## Phase 4: User Story 2 - Enviar o vídeo real e gerar a narração (P2)

**Goal**: validar e autorizar o vídeo, fazer o upload pela Files API, acompanhar o processamento com tempo limite, gerar a narração estruturada, validar, salvar e apagar o arquivo remoto (spec US2; FR-010 a FR-023)

**Independent Test**: com `connection.json` em `ok: true` e `GEMINI_VIDEO_UPLOAD_AUTHORIZED=true`, `pytest tests/gemini -m gemini -k narration -s` grava `raw_response.json` e `narracao.json`, com `strategy: video_direct` e `remote_file.deleted: true`. Sem autorização → `UPLOAD_NOT_AUTHORIZED`, nenhum upload

### Tests for User Story 2

- [X] T016 [P] [US2] Criar `backend/tests/gemini/test_unit_checks.py` (sem rede) para `checks.py`:
  - `not_truncated`: `STOP` aprova; `MAX_TOKENS` reprova (bloqueante);
  - `no_excess_repetition`: dois segmentos com o mesmo texto depois de normalizar → reprova (bloqueante); trigrama repetido em 3 segmentos → aviso; proporção de palavras distintas < 0,45 → aviso;
  - `speech_rate_target`: 2,2 palavras/s aprova; 1,2 e 3,2 → aviso;
  - `validate_all` junta as regras da 004 com as novas e reprova se qualquer bloqueante reprovar.
- [X] T017 [P] [US2] Em `backend/tests/gemini/test_unit_client.py`, acrescentar casos do fluxo de arquivo com o SDK falso:
  - upload → `PROCESSING` ×2 → `ACTIVE`: registra os estados, `upload_seconds` e `processing_seconds`;
  - `FAILED` → `FILE_PROCESSING_FAILED`;
  - preso em `PROCESSING` com relógio falso passando de `GEMINI_TIMEOUT_SECONDS` → `FILE_PROCESSING_TIMEOUT`, **sem** laço infinito;
  - `delete` é chamado em todos esses casos; uma exceção no `delete` → `deleted=false` e `delete_error` preenchido, sem relançar;
  - `upload` com exceção → `UPLOAD_FAILED` e nenhuma chamada de `delete`.

### Implementation for User Story 2

- [X] T018 [P] [US2] Criar `backend/tests/gemini/checks.py` (research R7):
  - importar `validate`, `extract_json`, `enrich_segments`, `words` e `parse_timestamp` de `tests.openrouter.narration`;
  - `check_not_truncated(finish_reason)`;
  - `check_repetition(narration)`, com `MIN_DISTINCT_RATIO = 0.45` e `MAX_TRIGRAM_SEGMENTS = 2`, usando só palavras com 4 letras ou mais nos trigramas;
  - `check_speech_rate_target(narration)`, com a faixa de `1.6` a `3.0` palavras/s, que só gera aviso;
  - `validate_all(narration, real_duration, finish_reason, json_ok)`, que chama `validate(...)` da 004 e acrescenta as 3 regras, recalculando `status`;
  - `NARRATION_SCHEMA`, exatamente como em contracts/gemini-requests.md;
  - `format_instruction(real_duration)`: duração real com 2 casas; timestamps `MM:SS` entre `00:00` e `fmt_mmss(duração)`; 120 a 150 palavras/min; pt-BR; JSON exato.
- [X] T019 [US2] Em `backend/tests/gemini/client.py`, implementar o ciclo do arquivo remoto (research R3; data-model › RemoteFile):
  - `upload_video(path)`: `files.upload(file=str(path), config={"mime_type":"video/mp4","display_name":f"poc005-{uuid4().hex[:8]}"})`, `kind="file"`;
  - `wait_active(file)`: consulta `files.get` a cada `GEMINI_POLL_INTERVAL_SECONDS` até `ACTIVE`, `FAILED` ou o tempo total passar de `GEMINI_TIMEOUT_SECONDS`, registrando `states`;
  - `delete_file(name)`: nunca lança; preenche `deleted` e `delete_error`;
  - context manager `remote_video(path)`, que garante `delete_file` no `finally` sempre que houver `name`;
  - `RemoteFile.to_dict()`.
- [X] T020 [US2] Criar `backend/tests/gemini/test_video_narration.py` com `pytestmark = pytest.mark.gemini` e um teste `test_video_narration`:
  1. `read_json("connection.json")`; se não estiver `ok` → `pytest.skip("Rode antes a etapa 1: pytest tests/gemini -m gemini -k connection -s")`. Apagar o `narracao.json` antigo;
  2. `GEMINI_FREE_TIER_CONFIRMED` precisa ser `true` (FR-007);
  3. `tests.openrouter.media.inspect_video(SimpleNamespace(OPENROUTER_VIDEO_PATH=s.GEMINI_VIDEO_PATH, FFPROBE_BIN=s.FFPROBE_BIN, OPENROUTER_MAX_VIDEO_SECONDS=10**6))`, convertendo `PocError` para `GeminiError` com o mesmo código;
  4. limites: tamanho > `GEMINI_MAX_VIDEO_MB` → `VIDEO_TOO_LARGE`. Usar o **modelo salvo em `connection.json`** (com a troca já feita); `get_model` dele → duração > `max_video_seconds` → `VIDEO_TOO_LONG`, registrando "estratégia alternativa necessária e não executada";
  5. `GEMINI_VIDEO_UPLOAD_AUTHORIZED` precisa ser `true`, senão `UPLOAD_NOT_AUTHORIZED` **antes** do upload;
  6. guardar a data de modificação e o tamanho do vídeo original;
  7. `with remote_video(...)`: depois de `ACTIVE`, chamar `generate([file, prompt.txt, format_instruction(dur)], purpose="narration", config=GenerateContentConfig(temperature=0.2, max_output_tokens=GEMINI_MAX_OUTPUT_TOKENS, response_mime_type="application/json", response_json_schema=NARRATION_SCHEMA))`. Os dois últimos campos só se `GEMINI_STRUCTURED_OUTPUT`;
  8. `extract_json(response.text)`, `validate_all(...)` e `enrich_segments`. `INVALID_JSON`, `TRUNCATED` ou `TIMESTAMPS_INCONSISTENT` são registrados como erro **depois** de gravar tudo. Nada é corrigido;
  9. gravar `raw_response.json` (`body = response.model_dump(mode="json", exclude_none=True)`, `remote_file`, `timings`) e `narracao.json` (`source` com `model_used` e `finish_reason`), inclusive quando a validação falha;
  10. conferir que a data de modificação e o tamanho do vídeo não mudaram (se mudaram → falha);
  11. imprimir no terminal o vídeo, o modelo, os estados do arquivo, os tempos de upload, processamento, geração e total, os tokens por modalidade, as regras e os segmentos;
  12. falhar o teste se houver erro ou se a validação não passar.
- [X] T021 [US2] (manual; depende de T015 com `ok: true`; precisa de `GEMINI_VIDEO_UPLOAD_AUTHORIZED=true`) Rodar `.\.venv\Scripts\python -m pytest tests/gemini -m gemini -k narration -s` **uma vez** e conferir `raw_response.json`, `narracao.json` e `remote_file.deleted`. Se houver impedimento, documentar (FR-032)

**Checkpoint**: narração real gerada, validada e salva, com o arquivo remoto apagado

---

## Phase 5: User Story 3 - Relatório, avaliação humana e recomendação (P3)

**Goal**: `relatorio.md` com 15 seções, comparação com a 004, 20 critérios de aceite e custo nunca presumido, regenerável sem a API (spec US3; FR-021, FR-024, FR-033; SC-010)

**Independent Test**: `python -m tests.gemini.report` gera o relatório a partir dos arquivos existentes, com "indisponível" onde faltar dado e a recomendação "pendente" até a avaliação humana

### Tests for User Story 3

- [X] T022 [P] [US3] Criar `backend/tests/gemini/test_unit_report.py` (sem rede; `monkeypatch` em `results_dir` e no caminho dos resultados da 004), cobrindo:
  - as 15 seções na ordem de contracts/results-files.md;
  - o custo aparece **"indisponível (a API não informa)"** mesmo com tokens presentes, e nunca "0";
  - a gratuidade aparece como "declarada pelo proprietário";
  - o aviso de uso dos dados pelo Google existe;
  - os 20 critérios da seção 17 estão presentes, e `⏳` aparece quando não há dados;
  - comparação com a 004 com e sem `tests/openrouter/results/connection.json`;
  - a troca de modelo aparece em destaque quando `switched=true`;
  - recomendação pendente com notas `null` e a conclusão com as notas 5,5,4,4.

### Implementation for User Story 3

- [X] T023 [US3] Em `backend/tests/gemini/report.py`, implementar `render_report(connection, raw, narracao, human, config, cmp004)` com as 15 seções de contracts/results-files.md:
  - seção 3: plano gratuito "declarado pelo proprietário (`GEMINI_FREE_TIER_CONFIRMED=true`)", "não detectável pela API", custo "indisponível (a API não informa)" e o aviso FR-033;
  - seção 6: tempos de upload, processamento, geração e total, mais os tokens de entrada (com detalhe por modalidade), saída, raciocínio e total, e o número de requisições por tipo (`metadata`, `file`, `generation`);
  - seção 13: comparação com a 004, que lê `tests/openrouter/results/connection.json` e `narracao.json` **só para leitura**: situação da etapa 1 (por exemplo, "429 upstream"), se gerou narração e o resultado da validação;
  - seção 14: os 20 critérios da seção 17 da descrição original, **na ordem e com o texto originais**, cada um com ✅, ❌ ou ⏳ e a evidência (campo e arquivo de origem). "A utilização ocorrer dentro do plano gratuito" = ✅ só se `declared_by_owner` **e** nenhum erro `BILLING_REQUIRED`, com a observação "declarado, não verificado pela API";
  - seção 15: recomendação pendente até as 4 notas existirem; depois, `viavel`, `viavel_com_ressalvas` ou `nao_viavel`, com a fundamentação;
  - `generate()` lê os arquivos e grava `relatorio.md`; bloco `__main__` para `python -m tests.gemini.report` (sem HTTP).
- [X] T024 [US3] Ligar o relatório às execuções: em `test_connection.py` e `test_video_narration.py`, chamar `generate()` no `finally` (retirar a proteção provisória da T014). Em `test_video_narration.py`, chamar também `ensure_human_template()`
- [X] T025 [US3] (manual, proprietário) Assistir ao vídeo, preencher `backend/tests/gemini/results/avaliacao_humana.json` e rodar `.\.venv\Scripts\python -m tests.gemini.report`. Conferir as seções 9, 14 e 15

---

## Phase 6: Polish

- [X] T026 [P] Criar `backend/tests/gemini/README.md` (FR-031, FR-033): pré-requisitos (instalar `requirements-dev.txt`), as 5 variáveis e as duas confirmações, o **aviso de privacidade do plano gratuito**, a nota de que o 2.5 Flash-Lite é restrito e da troca automática, os comandos (testes sem rede, etapa 1, etapa 2, relatório), os arquivos de resultado, a avaliação humana e a política de cota (no máximo 3 gerações, sem execução automática). Remeter a `specs/005-gemini-video-narration-poc/quickstart.md`
- [ ] T027 (PARCIAL 2026-12-01: unit tests 004+005 = 90 passed; suíte completa pendente — Docker Desktop desligado) Rodar `.\.venv\Scripts\python -m pytest tests/gemini tests/openrouter -q`: os unit tests das duas POCs passam, e `gemini` e `openrouter` ficam *deselected*. Rodar a suíte completa `pytest` com o Docker do banco de testes ligado (SC-008). Se o Docker não estiver disponível, registrar como pendência
- [X] T028 Verificar segurança e escopo:
  - buscar o valor de `GEMINI_API_KEY` em `backend/tests/gemini/`: zero ocorrências;
  - confirmar que `backend/app/`, `backend/alembic/`, `frontend/` e `backend/tests/openrouter/` (menos `results/`) não mudaram (datas de modificação);
  - confirmar que o vídeo original manteve a data de modificação e o tamanho;
  - confirmar que `.env.example` não tem valores reais;
  - confirmar que `.gitignore` cobre `backend/tests/gemini/results/`.
- [ ] T029 (PARCIAL: seções 2–4 executadas; 5–6 aguardam a avaliação humana e o Docker) Rodar o roteiro de `specs/005-gemini-video-narration-poc/quickstart.md` (seções 2 a 6) e marcar a checagem final. Resumir para o proprietário as seções 13, 14 e 15 do relatório

---

## Dependencies & Execution Order

- **Setup**: T001, depois T002 a T007 (T003 a T007 em paralelo).
- **Foundational**: T008, depois T009. T010 e T011 podem ser escritos em paralelo com T009 (T011 precisa de T008 a T010 para passar).
- **US1**: T012, T013, T014, T015 em sequência (T012 e T013 no mesmo arquivo).
- **US2**: T016, T017 e T018 em paralelo; T019 depende de T009 (mesmo arquivo, depois de T013); T020 depende de T018 e T019; T021 depende de T015 (`ok: true`) e de T020.
- **US3**: T022 em paralelo com T023; T024 depende de T014, T020 e T023; T025 depende de T021.
- **Polish**: T026 a qualquer momento depois da US1; T027 a T029 no fim.
- **Execuções reais em sequência**: T015, depois T021, depois T025. Cada uma uma vez só. Repetir só com aprovação do proprietário.

### User Story Dependencies

- **US1**: independente (MVP).
- **US2**: o código é independente; a execução exige a US1 em `ok: true` (FR-009) e usa o modelo escolhido nela.
- **US3**: o código é independente (lê arquivos); o conteúdo útil vem da US1 e da US2.

## Parallel Example: User Story 2

```text
Task: "T016 [US2] test_unit_checks.py"
Task: "T017 [US2] casos de arquivo em test_unit_client.py"
Task: "T018 [US2] checks.py (regras novas + schema + instrução de formato)"
# depois: T019 (client.py) → T020 (test_video_narration.py) → T021 (execução real)
```

## Implementation Strategy

1. Setup e Foundational, com os unit tests verdes sem rede.
2. US1 e T015: **parar e validar**. Se der `QUOTA_EXHAUSTED`, `NO_FREE_MODEL` ou `KEY_INVALID`, documentar e encerrar a parte real (FR-032); a US3 ainda gera o relatório parcial.
3. US2 e T021: narração real, com o arquivo remoto apagado.
4. US3 e T025: relatório com a avaliação humana, a comparação com a 004 e a recomendação.
5. Polish.

## Notes

- Nenhuma resposta real é simulada. Os testes com o SDK falso ficam só nos unit tests e não substituem a T015 nem a T021 (FR-032).
- A POC 004 é importada e nunca editada. Se um import da 004 precisar mudar, parar e consultar o proprietário.
