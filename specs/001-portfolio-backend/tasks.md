---

description: "Lista de tarefas do Backend Nocturne V1"
---

# Tasks: Backend do Portfólio Nocturne (V1)

**Input**: Documentos de design em `specs/001-portfolio-backend/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/rest-api.md](./contracts/rest-api.md),
[quickstart.md](./quickstart.md)

**Tests**: **incluídos**. O plano (§10), o briefing (seção 14) e o portão funcional da constituição
exigem testes automatizados. Cada módulo tem testes na própria fase, para ser validado sozinho. A
fase 9 cobre os testes integrados e transversais.

**Organization**: as 10 fases seguem a ordem pedida pelo proprietário. Cada tarefa de fase funcional
leva o rótulo da história da spec que atende:

| Rótulo | História (spec.md) | Fases |
|--------|--------------------|-------|
| [US1] | Visitante consulta o portfólio (P1) | 5, 6 |
| [US2] | Proprietário entra e sai do estúdio (P1) | 4 |
| [US3] | Proprietário cria projeto e envia o vídeo (P2) | 5, 6 |
| [US4] | IA gera a apresentação técnica e o áudio opcional (P2) | 7, 8 |
| — | US5 (vídeo sincronizado) e US6 (contato) | **Fora da V1** (plan D-04, D-08) |

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes e nenhuma dependência pendente)
- **[Story]**: história da spec atendida
- Caminhos relativos à raiz do repositório (`D:\portifolio`). O código fica em `backend/`
- **(P-xx aprovada)**: decisão do [plan §13](./plan.md#13-decisões-validação-do-proprietário) já aprovada que a tarefa implementa

## Regras gerais (valem para todas as tarefas)

- **Não** modificar `frontendRef/nocturne-prototipo-v2.html` nem `frontend/`.
- **Não** executar DDL no Supabase real sem a aprovação correspondente. Os testes **nunca** usam
  `DATABASE_URL`.
- Toda nova dependência fora de `requirements*.txt` exige justificativa no plano.
- Nenhum segredo, caminho absoluto ou credencial no código. Tudo vem de `core/config.py`.
- Erros sempre no envelope `{"error":{"code","message","details"}}` (contrato §1.1).

---

## Phase 1: Configuração inicial do ambiente e dependências

**Purpose**: liberar as aprovações bloqueantes e preparar o esqueleto, as dependências e as
ferramentas.

- [x] T001 Registrar no [plan §13](./plan.md#13-decisões-validação-do-proprietário) a decisão do proprietário sobre P-01, P-03, P-04 e P-06, incluindo as escolhas dos padrões não bloqueantes, em specs/001-portfolio-backend/plan.md
- [x] T002 Atualizar specs/001-portfolio-backend/spec.md conforme as divergências D-01 a D-13 aprovadas (login por username, JWT de 120 min, só publicados são públicos, narração em Markdown com áudio opcional, MP4 ≤ 500 MB/600 s, limites dos cards, US5 e US6 fora da V1) e reavaliar specs/001-portfolio-backend/checklists/requirements.md *(concluída em 2026-11-27 na revisão pós-analyze, apontamento I1)*
- [X] T003 Criar .gitignore na raiz com `video/`, `backend/.env`, `backend/.venv/`, `__pycache__/`, `.pytest_cache/` e `*.part`
- [X] T004 Criar a estrutura de pacotes do plan §8 com `__init__.py` vazios em backend/app/, backend/app/core/, backend/app/auth/, backend/app/projects/, backend/app/integrations/, backend/app/integrations/storage/, backend/app/integrations/ai/ e o diretório backend/scripts/ e backend/tests/
- [X] T005 Criar backend/requirements.txt com versões mínimas fixadas: `fastapi`, `uvicorn`, `pydantic-settings`, `sqlalchemy>=2.0`, `psycopg[binary]>=3.2`, `alembic`, `pyjwt>=2.9`, `argon2-cffi`, `python-multipart`, `httpx` (sem bibliotecas extras, research §1)
- [X] T006 [P] Criar backend/requirements-dev.txt com `-r requirements.txt` e `pytest`
- [X] T007 [P] Criar backend/.env.example com **todas** as variáveis do plan §9, valores de exemplo não sensíveis e `DATABASE_URL`, `TEST_DATABASE_URL`, `JWT_SECRET_KEY` e `MEDIA_SIGNING_KEY` vazios
- [X] T008 [P] Criar backend/pytest.ini com `testpaths = tests`, o marcador `ai_local` registrado e `addopts = -m "not ai_local"`
- [X] T009 Criar o ambiente `backend/.venv` (Python 3.13), instalar os requirements e registrar em backend/README.md (seção "Pré-requisitos", inicial) as versões confirmadas de Python, FFmpeg/ffprobe e Ollama

**Critério de conclusão**: T001 com P-01, P-03, P-04 e P-06 decididas; `pip install -r requirements-dev.txt` sem erros; `python -c "import fastapi, sqlalchemy, psycopg, jwt, argon2, httpx"` funciona; `.env` e `video/` ignorados.

**Depende de**: nada. **Bloqueia**: todas as fases.

---

## Phase 2: Estruturação do backend FastAPI

**Purpose**: aplicação inicializável com configuração validada, tratamento de erros, logging seguro,
CORS e `/health`, ainda sem banco.

- [X] T010 Implementar `Settings` (pydantic-settings, lendo `backend/.env`) com todas as variáveis do plan §9, mais os validadores: `JWT_SECRET_KEY` e `MEDIA_SIGNING_KEY` obrigatórias com ≥ 32 bytes, `JWT_ALGORITHM` só `HS256`, `CORS_ORIGINS` como lista sem `*`, `STORAGE_ROOT` gravável, `TTS_PROVIDER` ∈ {`local`,`none`} e `get_settings()` em cache, em backend/app/core/config.py
- [X] T011 Implementar `AppError(code, status_code, message, details=None)`, handlers globais (AppError → envelope; `RequestValidationError` → 422 `VALIDATION_ERROR` com `details` por campo; exceção não tratada → 500 `INTERNAL_ERROR` sem stack trace), middleware de `X-Request-ID` e `setup_logging()` com filtro que mascara `Authorization`, `password`, `access_token` e `DATABASE_URL`, em backend/app/core/exceptions.py
- [X] T012 Implementar `create_app()` com `lifespan` (por enquanto só carrega as configurações e o logging), CORS com `allow_origins=CORS_ORIGINS`, `allow_credentials=False`, métodos `GET, POST, PATCH, DELETE`, `expose_headers=["Content-Range","Accept-Ranges","Location","X-Request-ID"]`, middleware de cabeçalhos `X-Content-Type-Options: nosniff` e `Referrer-Policy: no-referrer`, e `GET /health` → `{"status":"ok"}` (P-04 aprovada), em backend/app/main.py
- [X] T013 Criar backend/tests/conftest.py com o fixture `settings` (variáveis de teste e `STORAGE_ROOT=tmp_path`), o fixture `client` (`TestClient(create_app())`) e a verificação de isolamento que aborta a sessão se `TEST_DATABASE_URL` estiver vazio ou for igual a `DATABASE_URL`
- [X] T014 [P] Escrever backend/tests/test_core.py cobrindo: Settings recusa chave com menos de 32 bytes e `CORS_ORIGINS=*`; rota inexistente e corpo inválido respondem no envelope de erro; `X-Request-ID`, `nosniff` e `no-referrer` presentes; `/health` 200; `/docs` e `/openapi.json` disponíveis

**Critério de conclusão**: `uvicorn app.main:app` sobe e falha com mensagem clara sem as variáveis obrigatórias; `pytest tests/test_core.py` verde.

**Depende de**: Phase 1. **Bloqueia**: Phases 3–10.

---

## Phase 3: Conexão com Supabase PostgreSQL

**Purpose**: acesso ao banco com role restrito, mapeamento das 2 tabelas existentes, baseline do
Alembic e um banco de testes isolado.

- [ ] T015 Executar a verificação **somente leitura** do [quickstart §3](./quickstart.md#3-verificar-o-schema-real-somente-leitura) no Supabase e registrar o resultado e as diferenças numa nova seção "Schema verificado em AAAA-MM-DD" em specs/001-portfolio-backend/data-model.md, incluindo: se a `0002_job_control` (ou parte dela) já foi aplicada, e nesse caso planejar uma `0003` para as colunas que faltarem, sem editar o histórico; e a contagem de registros fora dos limites da D-13 (`char_length(title) > 80`, `char_length(description) > 280`, `cardinality(technologies) > 8`, `char_length(narration_text) > 12000`), **sem truncar nada**
- [ ] T016 Aplicar (proprietário, manualmente no SQL Editor) o DDL de segurança da [data-model §4](./data-model.md#4-segurança-no-banco): role `nocturne_api`, GRANTs mínimos, REVOKE de `anon` e `authenticated`, RLS e policies `api_all`, e conferir que o schema `private` não está em *Exposed schemas*. Registrar a conclusão em specs/001-portfolio-backend/data-model.md
- [X] T017 Implementar `engine` (URL `DATABASE_URL` com `sslmode=require`, `pool_size=5`, `max_overflow=2`, `pool_pre_ping=True`), `SessionLocal`, a dependência `get_db()` com commit/rollback e `check_connection()`, em backend/app/core/database.py
- [X] T018 Mapear `User` (`schema="private"`, `users`: `id` UUID PK `gen_random_uuid()`, `username` VARCHAR(100) UNIQUE NOT NULL, `password_hash` TEXT NOT NULL, `is_active` BOOLEAN NOT NULL DEFAULT true, `created_at`/`updated_at` TIMESTAMPTZ NOT NULL DEFAULT now()) e `Project` (`public.projects`, todas as colunas da data-model §2.1 com `CheckConstraint` de `status IN ('draft','published')`, `narration_status IN ('pending','processing','completed','failed')` e `duration_seconds > 0`) em backend/app/projects/models.py
- [X] T019 Adicionar a `Project` as **11** colunas da data-model §2.2: `icon` VARCHAR(30) NOT NULL DEFAULT 'layers' (sem CHECK no banco; a lista é validada na aplicação), `upload_status` VARCHAR(20) NOT NULL DEFAULT 'empty' com `CHECK IN ('empty','uploading','ready','failed')`, `narration_error` VARCHAR(500), `narration_started_at`, `narration_generated_at`, `narration_prompt_version` VARCHAR(20), `audio_status` VARCHAR(20) NOT NULL DEFAULT 'none' com `CHECK IN ('none','processing','completed','failed','outdated')`, `audio_error` VARCHAR(500), `audio_started_at`, `video_size_bytes` BIGINT, `video_original_filename` VARCHAR(255)) e o índice `projects_status_published_at_idx (status, published_at DESC)` em backend/app/projects/models.py (P-03 aprovada, ajuste C1/U1)
- [X] T020 Configurar o Alembic em backend/alembic.ini e backend/alembic/env.py: URL lida de `-x db_url=...` (role de migração, nunca `nocturne_api`), `version_table_schema="private"`, `include_schemas=True` e `include_name`/`include_object` restritos aos schemas `public`/`private` e às tabelas `projects`/`users`
- [X] T021 [P] Criar a revisão vazia backend/alembic/versions/0001_baseline.py (`upgrade`/`downgrade` com `pass` e uma docstring explicando que o uso é `alembic stamp 0001_baseline`)
- [X] T022 Criar backend/alembic/versions/0002_job_control.py só com `ADD COLUMN IF NOT EXISTS` das **11** colunas da data-model §2.2 (incluindo `icon` e `upload_status`), os `CHECK` de `upload_status` e `audio_status` e `CREATE INDEX IF NOT EXISTS projects_status_published_at_idx`. Nenhuma coluna existente é alterada (os limites da D-13 ficam na aplicação). O `downgrade` remove só essas colunas, os constraints e o índice, **nunca** tabelas. Aplicar no Supabase só depois de T015; se T015 mostrar que a 0002 já foi aplicada, criar `0003_` com o que faltar
- [X] T023 Adicionar ao `lifespan` a chamada a `check_connection()` no boot, que falha rápido com uma mensagem clara (sem expor a URL), em backend/app/main.py
- [X] T024 Estender backend/tests/conftest.py com os fixtures `db_engine` (cria os schemas `public`/`private` e as tabelas a partir de `Base.metadata` em `TEST_DATABASE_URL`, por exemplo Docker `postgres:17`, conforme P-07) e `db_session` (TRUNCATE entre testes), mais o override de `get_db`
- [X] T025 [P] Escrever backend/tests/test_database.py cobrindo: conexão com o banco de teste; ida e volta de `Project` e `User`; defaults `icon='layers'` e `upload_status='empty'`; `CHECK` recusando `status='archived'`, `upload_status='x'` e `audio_status='x'`; `username` duplicado recusado

**Critério de conclusão**: `alembic -x db_url=<teste> upgrade head` aplica 0001 e 0002 num banco vazio criado pelo metadata sem erro; `pytest tests/test_database.py` verde; T015/T016 registrados (o Supabase real só recebe `stamp 0001_baseline` e, se aprovado, `upgrade 0002`).

**Depende de**: Phase 2. **Bloqueia**: Phases 4–10.

---

## Phase 4: Autenticação e segurança [US2]

**Goal**: o proprietário entra com username e senha, recebe um JWT de 120 min e só com ele executa
escritas.

**Independent Test**: criar um usuário com o script, logar com credenciais certas e erradas, acessar
`/auth/me` com token válido, expirado e inválido, e bloquear depois de 5 falhas.

- [X] T026 [P] [US2] Implementar `hash_password`, `verify_password` e `needs_rehash` com `argon2.PasswordHasher()` (parâmetros padrão Argon2id), mais `DUMMY_HASH` pré-calculado para verificação em tempo constante, em backend/app/core/security.py
- [X] T027 [US2] Implementar `create_access_token(user_id)` (claims `sub`, `iat`, `exp` = agora + `ACCESS_TOKEN_EXPIRE_MINUTES`, `typ="access"`, HS256) e `decode_access_token(token)` (valida assinatura, `exp`, `typ` e a presença de `sub`, `iat` e `exp`; qualquer falha gera `AppError` 401 `UNAUTHORIZED`) em backend/app/core/security.py
- [X] T028 [P] [US2] Implementar `get_by_username` (comparação em minúsculas), `get_by_id` e `update_password_hash` (também atualiza `updated_at`) em backend/app/auth/repository.py
- [X] T029 [P] [US2] Definir `LoginRequest` (`username`: 3–100 caracteres, `^[a-zA-Z0-9._-]+$`; `password`: 1–1024 caracteres; `extra="forbid"`), `TokenResponse` (`access_token`, `token_type="bearer"`, `expires_in`) e `MeResponse` (`id`, `username`, `expires_at`) em backend/app/auth/schemas.py
- [X] T030 [US2] Implementar `LoginRateLimiter` em memória e thread-safe: `LOGIN_MAX_ATTEMPTS` (5) falhas por username e 20 por IP numa janela de 15 min → bloqueio de `LOGIN_LOCKOUT_MINUTES` com `AppError` 429 `TOO_MANY_ATTEMPTS` e cabeçalho `Retry-After`; sucesso zera o contador do username. Em backend/app/auth/service.py
- [X] T031 [US2] Implementar `authenticate(username, password, ip)` em backend/app/auth/service.py: rate limit; busca; `verify_password` contra `DUMMY_HASH` se o usuário não existir; a mesma resposta 401 `INVALID_CREDENTIALS` com `message = "Usuário ou senha inválidos."` para inexistente, inativo ou senha errada, sem revelar qual caso ocorreu; rehash se `needs_rehash`; logs `login_success`/`login_failure`/`login_locked` com o username mascarado (`an***`) e o IP
- [X] T032 [US2] Implementar as dependências `get_current_user` (exige `Authorization: Bearer`, decodifica, carrega o usuário por `sub`, exige `is_active`; falha → 401 com `WWW-Authenticate: Bearer`) e `get_optional_user` (sem cabeçalho → `None`; cabeçalho presente e inválido → 401) em backend/app/core/security.py
- [X] T033 [US2] Implementar `POST /auth/login` (200 `TokenResponse`; 401; 429; 422) e `GET /auth/me` (P-04 aprovada) em backend/app/auth/router.py e registrar o router em backend/app/main.py
- [X] T034 [P] [US2] Implementar backend/scripts/create_user.py: pede o username (valida o padrão de T029 e recusa duplicado), lê a senha com `getpass` duas vezes (mínimo de 12 caracteres, as duas iguais), grava com `hash_password` e `is_active=true`; **não** aceita senha por argumento e nunca imprime a senha nem o hash
- [X] T035 [US2] Escrever backend/tests/test_auth.py cobrindo: login válido; senha errada com `message == "Usuário ou senha inválidos."`; usuário inativo; usuário inexistente com resposta idêntica à de senha errada; 6ª tentativa → 429 com `Retry-After`; bloqueio por IP; token válido em `/auth/me`; token inválido, adulterado, com `typ` errado e expirado (`exp` no passado) → 401; sem token → 401; usuário desativado depois da emissão do token → 401; rehash quando os parâmetros mudam; `create_user` recusa senha curta e username duplicado

**Critério de conclusão**: `pytest tests/test_auth.py` verde; login manual via `/docs` com um usuário criado por `create_user.py`; nenhum log contém senha ou token.

**Depende de**: Phase 3. **Bloqueia**: as escritas das Phases 5–8.

---

## Phase 5: Gerenciamento de projetos [US1] [US3]

**Goal**: CRUD de rascunhos pelo proprietário, publicação e despublicação, e leitura pública só dos
publicados (ainda sem arquivos físicos).

**Independent Test**: criar, editar, listar e excluir rascunhos com token; confirmar que visitantes
não veem rascunhos (lista e `GET /{id}` → 404); publicar um projeto com `video_path` preenchido pelo
fixture e vê-lo em `GET /projects` sem `ai_context`.

- [X] T036 [P] [US3] Definir `ProjectCreate`/`ProjectUpdate` (`extra="forbid"`) com as regras verbatim do contrato §2.3 (D-13, limites de **rascunho**): `title` "string de **3–80** caracteres, trim" (obrigatório no create); `description` "string de **0–280** caracteres" (padrão `""`); `technologies` "lista de **0–8** strings de 1–40 caracteres, deduplicada sem diferenciar maiúsculas"; `icon` um de `layers`, `network`, `bar`, `database`, `cloud`, `code`, `parking`, `book`, `rocket`, `film` (padrão `layers`; nunca HTML/SVG); `ai_context` "até 5000 caracteres"; `technical_spec` "Markdown de até 50000 caracteres, sem HTML bruto, links só `http(s)`"; `narration_text` "Markdown de até 12000 caracteres" (`NARRATION_TEXT_MAX_CHARS`, proibido no create); `null` aceito só em `ai_context`, `technical_spec` e `narration_text`. Constantes `ALLOWED_ICONS`, `NARRATION_TEXT_MAX_CHARS = 12000` e os limites de publicação (descrição 1–280, tecnologias 1–8) num só lugar. Validador compartilhado `validate_markdown` (rejeita tags HTML e links que não sejam `http:`/`https:`) em backend/app/projects/schemas.py
- [X] T037 [US1] Depois de T036 (mesmo arquivo), definir `ProjectPublic` (contrato §2.1: `id`, `icon`, `title`, `description`, `technologies`, `technical_spec`, `duration_seconds`, `video_url`, `thumbnail_url`, `narration{text,audio_url}|null`, `published_at`; **sem** `ai_context`, `status`, `upload_status`, `narration_status`, `audio_status`, erros, caminhos ou dados do arquivo), `ProjectPrivate` (contrato §2.2, com **todos** os estados: `status`, `upload_status`, `narration_status`, `audio_status`, erros e datas), `NarrationState`, `JobAccepted` e `PublishResponse` (`ProjectPrivate` + `warnings: list[str]`) em backend/app/projects/schemas.py (URLs de mídia ficam `null` até a Phase 6)
- [X] T038 [US3] Implementar `create`, `get`, `list_published` (`status='published'` ORDER BY `published_at DESC`), `list_drafts` (`status='draft'` ORDER BY `updated_at DESC`), `update` (sempre atualiza `updated_at`) e `delete` em backend/app/projects/repository.py
- [X] T039 [US3] Implementar em backend/app/projects/service.py: `create_project` (status `draft`, `upload_status='empty'`, `narration_status='pending'`, `audio_status='none'`, `icon='layers'` se não informado; basta título válido para salvar o rascunho); `update_project` (409 `NARRATION_IN_PROGRESS` ao editar `narration_text` com `narration_status='processing'`; mudar `narration_text` com `audio_status='completed'` → `audio_status='outdated'`); `delete_project` (409 `JOB_IN_PROGRESS` se houver texto ou áudio em `processing`; 409 `UPLOAD_IN_PROGRESS` se `upload_status='uploading'`); o `PATCH` só valida os campos enviados e nunca trunca valores antigos
- [X] T040 [US3] Implementar `publish_project` em backend/app/projects/service.py com as pré-condições da data-model §3.1 (título 3–80, descrição **1–280**, tecnologias **1–8**, `icon` na lista; `upload_status='ready'` e `video_path` presente; nada em `processing`/`uploading`; `narration_text` não vazio conforme P-08 aprovada; valores antigos fora do limite listados, sem truncar): falha → 422 `PUBLISH_VALIDATION_FAILED` com `details` listando cada item; já publicado → 409 `ALREADY_PUBLISHED`; seção "Pontos a confirmar" com conteúdo → `warnings=["NARRATION_HAS_OPEN_POINTS"]` (P-09 aprovada); preenche `published_at`. Também `unpublish_project` (→ `draft`, mantém `published_at` nulo) (P-04 aprovada)
- [X] T041 [US1] Implementar o mapeamento entidade → `ProjectPublic`/`ProjectPrivate` (`to_public`, `to_private`) em backend/app/projects/router.py
- [X] T042 [US1] [US3] Implementar as rotas em backend/app/projects/router.py, **nesta ordem de declaração**: `GET /projects` (público, `ProjectPublic[]`); `GET /projects/drafts` (privado); `GET /projects/{id}` (condicional via `get_optional_user`: sem token e não publicado → 404 `PROJECT_NOT_FOUND`; token válido → `ProjectPrivate`; `{id}` que não é UUID → 404, e não 422); `POST /projects` (201 + `Location`); `PATCH /projects/{id}`; `DELETE /projects/{id}` (204); `POST /projects/{id}/publish`; `POST /projects/{id}/unpublish` (P-04 aprovada). Registrar em backend/app/main.py
- [X] T043 [US3] Adicionar logs `project_created`, `project_updated`, `project_published`, `project_unpublished` e `project_deleted` (com `project_id`, sem conteúdo) em backend/app/projects/service.py
- [X] T044 [US1] [US3] Escrever backend/tests/test_projects.py cobrindo: criar e validar cada limite do contrato §2.3 (título com 2 e 81 caracteres → 422, com 3 e 80 → ok; descrição com 281 → 422; 9 tecnologias → 422; `narration_text` com 12001 → 422; `icon` fora da lista ou `"<svg>"` → 422; HTML bruto e link `javascript:` → 422; campo extra → 422; `narration_text` no create → 422); rascunho criado **só com título** (descrição vazia e sem tecnologias) é salvo; publicar esse rascunho → 422 listando descrição e tecnologias; registro antigo com título de 120 caracteres (inserido direto no banco) continua legível, não é truncado e bloqueia a publicação; `ProjectPublic` contém `icon` e não contém estados; editar; excluir; rascunho ausente de `GET /projects` e `GET /projects/{id}` sem token → 404; `GET /projects/drafts` não é capturado por `{id}`; `{id}` inválido → 404; publicar sem os requisitos → 422 com a lista; publicar com `video_path` (fixture) → aparece no público sem `ai_context`; `ALREADY_PUBLISHED`; aviso "Pontos a confirmar"; despublicar; `audio_status` → `outdated` ao editar o texto; bloqueios por `processing`

**Critério de conclusão**: `pytest tests/test_projects.py` verde; no `/docs`, o fluxo criar → editar → publicar (com `video_path` ajustado no banco de teste) → listar publicamente funciona.

**Depende de**: Phase 4. **Bloqueia**: Phases 6–8.

---

## Phase 6: Storage local [US3] [US1]

**Goal**: upload validado de vídeo MP4, capa automática, entrega com HTTP Range, URLs assinadas para
rascunhos e consistência entre arquivo e banco.

**Independent Test**: enviar MP4s válidos e inválidos (formato, tamanho, duração), tocar o vídeo com
seek (206), negar mídia de rascunho sem assinatura e confirmar que a exclusão do projeto remove a
pasta.

- [X] T045 [P] [US3] Definir `MediaKind` (`video` → `video.mp4`, `audio` → `narration.mp3`, `thumbnail` → `thumbnail.webp`) e a interface `MediaStorage` (`temp_path(suffix)`, `save_from_temp(project_id, kind, temp_file)`, `path_for(project_id, kind)`, `exists`, `delete_project`, `cleanup(existing_ids, older_than=24h)`, `relative_path`) em backend/app/integrations/storage/base.py
- [X] T046 [US3] Implementar `LocalMediaStorage` em backend/app/integrations/storage/local.py: caminho montado **só** com `UUID` validado + nome fixo do `MediaKind`, resolvido e conferido com `is_relative_to(STORAGE_ROOT)`; criação automática de `projects/` e `temp/`; `save_from_temp` via `os.replace` (atômico); `delete_project` remove `projects/{id}/`; `cleanup` remove de `temp/` o que tiver mais de 24 h e as pastas de `projects/` cujo UUID não está em `existing_ids`; retorna caminhos relativos `projects/{id}/<arquivo>`
- [X] T047 [P] [US3] Implementar `sign_media(project_id, kind, ttl)` → `exp` e `sig` (HMAC-SHA256 com `MEDIA_SIGNING_KEY` sobre `"{id}|{kind}|{exp}"`, base64url) e `verify_media_signature` (`hmac.compare_digest`, rejeita expirado) em backend/app/core/security.py
- [X] T048 [P] [US3] Implementar em backend/app/integrations/ai/media_processor.py (módulo único das operações com FFmpeg, antes chamado `video_processor.py`) (via `subprocess.run` com lista de argumentos, `FFMPEG_BIN`/`FFPROBE_BIN` e timeout): `has_mp4_signature` (`ftyp` nos primeiros bytes); `probe` (`ffprobe -v error -show_format -show_streams -of json`) exigindo container da família mp4, ≥ 1 stream de vídeo com `codec_name = h264` (P-14) e duração ≤ `MAX_VIDEO_DURATION_SECONDS`, retornando duração e codec; `ensure_faststart` (remux `-c copy -movflags +faststart` quando o `moov` está no fim); `make_thumbnail` (`-ss` a 10% da duração, `-frames:v 1 -vf scale=1280:-2 -c:v libwebp -quality 80`)
- [X] T049 [US3] Implementar `upload_video(project_id, upload)` em backend/app/projects/service.py e `claim_upload`/`finish_upload(ok, had_previous_video)` em backend/app/projects/repository.py: claim atômico `upload_status → uploading` (`WHERE upload_status <> 'uploading' AND narration_status <> 'processing' AND audio_status <> 'processing'`; falha → 409 `UPLOAD_IN_PROGRESS` ou `JOB_IN_PROGRESS`); `Content-Length` (se presente) > `MAX_VIDEO_SIZE_MB` + `MULTIPART_MARGIN_BYTES` (1 MiB) → 413 antes de ler; extensão `.mp4` e `Content-Type video/mp4` (415 `UNSUPPORTED_MEDIA`); gravação em `temp/{uuid}.part` em blocos de 1 MiB, contando **separadamente** os bytes do corpo (limite + 1 MiB) e os do arquivo (`MAX_VIDEO_SIZE_MB`), sem confiar no `Content-Length`, e abortando com 413 `VIDEO_TOO_LARGE`; assinatura e `probe` (422 `VIDEO_INVALID`, inclusive codec diferente de H.264 com `details: [{"field":"file","issue":"codec"}]`, / `VIDEO_TOO_LONG`); faststart; capa; `save_from_temp` do vídeo e da capa; só depois o UPDATE de `video_path`, `thumbnail_path`, `duration_seconds`, `video_size_bytes`, `video_original_filename` (nome sanitizado, até 255 caracteres) e `upload_status='ready'`; `narration_text` mantido (D-06); em **qualquer** falha, remoção dos temporários e `upload_status` → `ready` (havia vídeo válido) ou `failed` (não havia), permitindo repetir o envio; logs `video_upload_started`, `video_upload_completed` e `video_upload_failed`
- [X] T050 [US3] Implementar `POST /projects/{id}/video` (`multipart/form-data`, campo `file`, 200 `ProjectPrivate`) em backend/app/projects/router.py
- [X] T051 [US1] Implementar `GET /media/projects/{id}/{kind}` em backend/app/projects/media_router.py (P-04 aprovada): projeto publicado → acesso livre; rascunho → exige `exp` e `sig` válidos, senão 404; arquivo inexistente → 404; `FileResponse` com `Range` (206 + `Content-Range` + `Accept-Ranges: bytes`; intervalo inválido → 416 `RANGE_NOT_SATISFIABLE`); `Cache-Control: public, max-age=3600` (publicado) ou `private, no-store` (rascunho); `Content-Type` `video/mp4`, `audio/mpeg` ou `image/webp`. Confirmar o suporte a Range da versão instalada do Starlette e, sem ele, implementar um handler de intervalo único. Registrar em backend/app/main.py
- [X] T052 [US1] Preencher as URLs de mídia no mapeamento de backend/app/projects/router.py: publicado → `/media/projects/{id}/{kind}?v=<epoch de updated_at>`; resposta privada de rascunho → URL assinada válida por `MEDIA_URL_TTL_MINUTES`; `video{url,size_bytes,original_filename}` em `ProjectPrivate`; `audio_url` só com `audio_status='completed'`
- [X] T053 [US3] Integrar o storage em backend/app/projects/service.py: `publish_project` exige `upload_status='ready'` e `storage.exists(video)`; `delete_project` faz `DELETE` no banco e depois `storage.delete_project`, e uma falha na remoção vira log `orphan_media_dir` sem desfazer a exclusão
- [X] T054 [US3] Adicionar ao `lifespan` a criação dos diretórios, a recuperação de uploads interrompidos (`recover_uploads()` em backend/app/projects/repository.py: `uploading` → `ready` se `video_path` existir no storage, senão → `failed`) e uma rodada de `storage.cleanup(existing_ids)` no boot, em backend/app/main.py
- [X] T055 [P] [US3] Criar o fixture de vídeos de teste em backend/tests/conftest.py, gerados com `ffmpeg -f lavfi -i testsrc` (MP4/H.264 válido de 3 s, MP4 com `moov` no fim, MP4 em HEVC se o encoder existir, vídeo acima do limite de duração com `MAX_VIDEO_DURATION_SECONDS` reduzido no teste, MOV renomeado para `.mp4` e arquivo de texto renomeado), com `pytest.skip` se não houver FFmpeg
- [X] T056 [P] [US3] Escrever backend/tests/test_storage.py cobrindo: caminho só a partir de UUID; tentativas de traversal recusadas; `save_from_temp` atômico; `delete_project`; `cleanup` de temporários com mais de 24 h e de pastas órfãs; `sign_media`/`verify_media_signature` (válida, expirada, adulterada)
- [X] T057 [US1] [US3] Escrever backend/tests/test_media.py cobrindo: upload válido → 200 com `upload_status='ready'`, duração, capa e arquivo no lugar; transições `empty → uploading → ready` e `→ failed` sem vídeo anterior; falha com vídeo anterior volta para `ready` e mantém o vídeo; repetição depois de `failed` funciona; dois envios simultâneos → 409 `UPLOAD_IN_PROGRESS`; 415, 422 (HEVC, `issue: codec`), 413 por `Content-Length` acima de limite + 1 MiB e 413 por bytes lidos com `Content-Length` falso (`MAX_VIDEO_SIZE_MB` reduzido no teste), sem deixar resíduo em `projects/{id}/` nem em `temp/`; `recover_uploads` no boot; substituição de vídeo mantendo `narration_text`; mídia publicada 200/206 com `Content-Range`; 416; rascunho sem `sig` → 404; `sig` expirada ou adulterada → 404; cabeçalhos de cache; `GET /media/projects/../../.env/video` e variações → 404; exclusão remove a pasta

**Critério de conclusão**: `pytest tests/test_storage.py tests/test_media.py` verde; passos 7–10, 19 e 20 do [quickstart §4](./quickstart.md#roteiro-de-validação-manual-em-ordem) validados manualmente com um vídeo real no navegador (seek funcionando).

**Depende de**: Phase 5. **Bloqueia**: Phases 7–8.

---

## Phase 7: Integração com inteligência artificial [US4]

**Goal**: o proprietário pede a apresentação técnica, recebe 202, acompanha por polling e revisa o
Markdown. A geração é segura contra duplicidade, falhas e reinícios.

**Independent Test**: com o `FakePresenter`, gerar, duplicar o pedido (409), simular falha, timeout e
reinício, regerar com `overwrite` e confirmar o bloqueio em projeto publicado. Com o Ollama real,
gerar o texto de 1 vídeo real.

- [X] T058 [US4] Executar o **spike de IA local** do [quickstart §5](./quickstart.md#5-spike-de-ia-local) (itens 1, 2 e 4) com os candidatos do research §8.1, medindo uso de GPU/CPU (`ollama ps`), tempo, RAM/VRAM, acerto, tecnologias inventadas e qualidade do pt-BR, e registrar o modelo escolhido, os resultados e os ajustes de `AI_MAX_FRAMES`/`num_ctx` em specs/001-portfolio-backend/research.md §8 (se nenhum passar, registrar e escalar a P-12 antes de seguir)
- [X] T059 [P] [US4] Definir `ProjectContext` (`title`, `description`, `technologies`, `ai_context`), a interface `Presenter` (`health_check()`, `present(frames, context) -> str`), as exceções `PresenterUnavailable` e `PresenterError` e a função `sanitize_output(text, max_chars)` (remove tags HTML; texto vazio ou com mais de `NARRATION_TEXT_MAX_CHARS` (12000, o mesmo limite da edição) → `PresenterError("INVALID_OUTPUT")`) em backend/app/integrations/ai/base.py
- [X] T060 [P] [US4] Escrever backend/app/integrations/ai/prompts.py com `PROMPT_VERSION = "v1"`, `FRAME_DESCRIPTION_PROMPT` (descrição factual do que aparece na tela, sem interpretar) e `SYNTHESIS_PROMPT`, este com as seções fixas "Visão geral · Problema · Como funciona · Tecnologias · Decisões de engenharia · Destaques · Pontos a confirmar", as regras do research §8.2 (não inventar tecnologias, métricas ou resultados; priorizar o contexto do proprietário; mandar incertezas para "Pontos a confirmar"; pt-BR profissional) o `ai_context` inserido em bloco delimitado como dado, e a meta de tamanho `AI_TARGET_OUTPUT_CHARS` (padrão 8000) pedida ao modelo
- [X] T061 [US4] Implementar `extract_frames(video_path, duration, out_dir)` em backend/app/integrations/ai/media_processor.py: `N = clamp(duração/20 s, 6, AI_MAX_FRAMES)` frames uniformes, no máximo 768 px no lado maior, JPEG, em `temp/{job_id}/`
- [X] T062 [US4] Implementar `OllamaPresenter` em backend/app/integrations/ai/local.py com HTTPX: `health_check` (`GET {AI_BASE_URL}/api/tags` e confirmação de que `AI_MODEL` existe); etapa 1 com lotes de 2–4 frames em base64 para `/api/chat` usando `FRAME_DESCRIPTION_PROMPT`; etapa 2 com chamada só de texto usando `SYNTHESIS_PROMPT`, o `ProjectContext` e as descrições; `stream=false`, `temperature=0.3`, `num_ctx` do spike e timeout por chamada; erros de rede → `PresenterUnavailable`; resposta final via `sanitize_output`
- [X] T063 [US4] Implementar em backend/app/projects/repository.py: `claim_narration(id)` (`UPDATE … SET narration_status='processing', narration_started_at=now(), narration_error=NULL WHERE id=:id AND narration_status <> 'processing' AND audio_status <> 'processing' AND upload_status <> 'uploading' RETURNING id, narration_started_at`); `release_claim` (devolve o estado anterior); `complete_narration(id, started_at, text, prompt_version)` **condicional** (`WHERE narration_status='processing' AND narration_started_at=:started_at`; zero linhas = resultado atrasado, descartado e registrado em log) que grava `narration_text`, `completed` e `narration_generated_at`, e passa `audio_status='completed'` → `'outdated'`; `fail_narration(id, code)`; `recover_interrupted()` (`processing` → `failed` com `INTERRUPTED`, para texto e áudio); `expire_stale(id, timeout)` (→ `failed` com `TIMEOUT` quando `narration_started_at` é mais antigo que `AI_JOB_TIMEOUT_SECONDS` = 1200 s; o estado `failed` aceita nova tentativa)
- [X] T064 [US4] Implementar `JobRunner` em backend/app/projects/jobs.py: `ThreadPoolExecutor(max_workers=1)`; `submit`; limite em memória de `AI_DAILY_LIMIT` jobs por 24 h (`check_daily_limit` → 429 `AI_DAILY_LIMIT`); `run_narration_job(project_id)` (sessão própria de banco → `extract_frames` → `presenter.present` → `complete_narration`; qualquer erro → `fail_narration` com `AI_UNAVAILABLE`, `INVALID_OUTPUT` ou `VIDEO_UNREADABLE`, **sem** tocar no texto anterior; sempre remove `temp/{job_id}`); limpeza periódica `storage.cleanup` a cada 6 h; `shutdown(wait=False)`; logs `narration_started`, `narration_completed` (com a duração) e `narration_failed`
- [X] T065 [US4] Implementar `request_narration(id, overwrite)` em backend/app/projects/service.py na ordem do contrato §3 rota 7: primeiro as checagens que **não alteram estado** (404; publicado → 409 `PROJECT_PUBLISHED`; `upload_status ≠ 'ready'` → 422 `VIDEO_REQUIRED`; texto existente sem `overwrite` → 409 `NARRATION_EXISTS`; limite diário → 429), depois `claim_narration` (falha → 409 `NARRATION_IN_PROGRESS` ou `JOB_IN_PROGRESS`) e `presenter.health_check` (falha → `release_claim` + 503 `AI_UNAVAILABLE`), e por fim `JobRunner.submit`. Também `get_narration_state(id)`, que aplica `expire_stale` com `AI_JOB_TIMEOUT_SECONDS`
- [X] T066 [US4] Implementar `POST /projects/{id}/narration` (corpo opcional `{"overwrite": false}`, 202 `JobAccepted` + `Location: /projects/{id}/narration`) e `GET /projects/{id}/narration` (200 `NarrationState`, privado) em backend/app/projects/router.py
- [X] T067 [US4] Adicionar ao `lifespan` de backend/app/main.py: `recover_interrupted()` antes de aceitar requisições; criação do `JobRunner` e do `OllamaPresenter` (selecionado por `AI_PROVIDER`) por injeção de dependência, para os testes poderem substituí-los; `shutdown` no encerramento
- [X] T068 [P] [US4] Criar backend/tests/fakes.py com `FakePresenter` configurável (sucesso com Markdown fixo, falha, indisponível, saída inválida, lento) que guarda o `ProjectContext` recebido
- [X] T069 [US4] Escrever backend/tests/test_ai.py cobrindo: 202 + polling até `completed`; `ai_context`, título e tecnologias chegando ao presenter; `narration_prompt_version` e `narration_generated_at` gravados; 2º POST → 409 `NARRATION_IN_PROGRESS`; claim concorrente com 2 threads → só 1 vence; `NARRATION_EXISTS` sem `overwrite` e regeração com `overwrite=true`; `PROJECT_PUBLISHED`; `VIDEO_REQUIRED`; falha mantendo o texto anterior; `INVALID_OUTPUT`; timeout pelo watchdog; `recover_interrupted` no boot; `AI_DAILY_LIMIT`; 503 com claim revertido; `sanitize_output` removendo HTML e recusando texto acima de 12000; timeout de `AI_JOB_TIMEOUT_SECONDS` (reduzido no teste) → `failed/TIMEOUT`, resultado atrasado do `FakePresenter` lento **descartado** sem sobrescrever, e nova tentativa aceita; claim recusado com `upload_status='uploading'`; `audio_status` → `outdated` depois de regerar
- [X] T070 [P] [US4] Escrever backend/tests/test_ai_local.py (marcado `ai_local`) com um smoke test real: Ollama + `AI_MODEL` gerando o Markdown de um vídeo de 3 s do fixture, verificando as 7 seções

**Critério de conclusão**: `pytest tests/test_ai.py` verde; `pytest -m ai_local` verde na máquina de desenvolvimento; passos 11–15, 17 e 18 do quickstart §4 validados com o modelo real.

**Depende de**: Phase 6 (vídeo e storage). **Bloqueia**: Phase 8.

---

## Phase 8: Geração opcional de áudio [US4]

**Goal**: transformar o texto revisado em MP3 sob demanda, com estado próprio (`audio_status`) e
invalidação quando o texto muda.

**Independent Test**: com o `FakeSynthesizer`, pedir o áudio (202 → `completed`), editar o texto
(`outdated`, `audio_url=null` no público), regerar e testar `TTS_PROVIDER=none` → 503.

- [ ] T071 [US4] Executar o spike de TTS (item 3 do [quickstart §5](./quickstart.md#5-spike-de-ia-local)) comparando as vozes Piper `pt_BR-faber-medium`, `pt_BR-cadu-medium` e `pt_BR-jeff-medium` com o Kokoro, e registrar a voz escolhida (ou a decisão de deixar `TTS_PROVIDER=none` na V1) em specs/001-portfolio-backend/research.md §8.3
- [X] T072 [P] [US4] Adicionar a interface `SpeechSynthesizer` (`available()`, `synthesize(text, out_wav)`) e a exceção `SynthesisError` em backend/app/integrations/ai/base.py
- [X] T073 [US4] Implementar em backend/app/integrations/ai/tts.py: `markdown_to_speech_text` (remove a sintaxe Markdown e a seção "Pontos a confirmar" inteira; divide por parágrafo); `PiperSynthesizer` (`subprocess` com `TTS_BIN` e `TTS_VOICE_MODEL`, WAV em `temp/`); `NullSynthesizer` (`available() = False`) para `TTS_PROVIDER=none`; e `wav_to_mp3` em backend/app/integrations/ai/media_processor.py (`-c:a libmp3lame -b:a 128k -ac 1`)
- [X] T074 [US4] Implementar `claim_audio` (`UPDATE … SET audio_status='processing', audio_started_at=now(), audio_error=NULL WHERE id=:id AND audio_status <> 'processing' AND narration_status <> 'processing' RETURNING id`), `complete_audio(id, narration_path)` e `fail_audio(id, code)` em backend/app/projects/repository.py
- [X] T075 [US4] Implementar `run_audio_job(project_id)` em backend/app/projects/jobs.py: texto atual → `markdown_to_speech_text` → `synthesize` → `wav_to_mp3` → `storage.save_from_temp(audio)` → `complete_audio`; erro → `fail_audio("TTS_FAILED")`; sempre limpa os temporários; logs `audio_started`, `audio_completed` e `audio_failed`
- [X] T076 [US4] Implementar `request_audio(id)` em backend/app/projects/service.py: 404; `narration_text` vazio → 422 `NARRATION_TEXT_REQUIRED`; `not synthesizer.available()` → 503 `TTS_UNAVAILABLE`; limite diário → 429; `claim_audio` falhando → 409 `AUDIO_IN_PROGRESS` ou `NARRATION_IN_PROGRESS`; permitido em projeto publicado (contrato §3 rota 9); `JobRunner.submit`. Incluir o watchdog de áudio em `get_narration_state`
- [X] T077 [US4] Implementar `POST /projects/{id}/narration/audio` (202 `JobAccepted` com `job: "audio"`) em backend/app/projects/router.py e incluir `audio_status`, `audio_error` e `audio_url` em `NarrationState`; selecionar `PiperSynthesizer`/`NullSynthesizer` por `TTS_PROVIDER` no `lifespan` de backend/app/main.py
- [X] T078 [US4] Adicionar `FakeSynthesizer` (sucesso gerando um WAV curto via FFmpeg, falha, indisponível) em backend/tests/fakes.py
- [X] T079 [US4] Acrescentar a backend/tests/test_ai.py os casos de áudio: 202 → `completed` com `narration.mp3` existente e servido como `audio/mpeg`; `NARRATION_TEXT_REQUIRED`; `TTS_UNAVAILABLE` com `TTS_PROVIDER=none`; `AUDIO_IN_PROGRESS`; bloqueio cruzado com texto em `processing`; editar `narration_text` → `outdated` e `audio_url=null` no público; falha → `failed` + `TTS_FAILED`; `markdown_to_speech_text` removendo a sintaxe e "Pontos a confirmar"

**Critério de conclusão**: `pytest tests/test_ai.py` verde com os casos de áudio; passo 16 do quickstart §4 validado com o Piper real (se T071 aprovar) ou `TTS_PROVIDER=none` documentado.

**Depende de**: Phase 7. **Bloqueia**: Phase 9.

---

## Phase 9: Testes automatizados e testes de integração

**Purpose**: validação transversal de autorização, contrato público, fluxo ponta a ponta,
consistência, logs e isolamento.

- [X] T080 [P] Escrever backend/tests/test_authorization.py: uma matriz parametrizada com **cada** rota privada do contrato §3/§4 × {sem token, token inválido, expirado, usuário inativo, válido}, esperando 401 nos quatro primeiros, e mídia de rascunho × {sem `sig`, `sig` expirada, adulterada, válida}
- [X] T081 [P] Escrever backend/tests/test_contract.py: as respostas de `GET /projects` e `GET /projects/{id}` (público) **nunca** contêm `ai_context`, `status`, `upload_status`, `*_status`, `*_error`, `*_path`, `created_at` nem `video_original_filename`, e sempre contêm `icon`; as respostas privadas contêm `status`, `upload_status`, `narration_status` e `audio_status` (necessários aos badges do contrato §2.5); os paths e métodos do `/openapi.json` correspondem exatamente aos de specs/001-portfolio-backend/contracts/rest-api.md §3–§4; todo 4xx/5xx segue o envelope de erro
- [X] T082 [P] Escrever backend/tests/test_flow.py com o fluxo ponta a ponta usando fakes: login → criar → upload → `ai_context` → narração → polling → edição → áudio → publicar → visível no público com `video_url`, `thumbnail_url` e `audio_url` tocáveis → despublicar → excluir → pasta removida
- [X] T083 Acrescentar a backend/tests/test_storage.py os testes de consistência: falha simulada no UPDATE depois do `os.replace` mantém o banco coerente com o caminho relativo; falha simulada em `delete_project` deixa uma pasta órfã que `cleanup` remove no boot seguinte; falha no meio do upload não altera o vídeo anterior
- [X] T084 [P] Escrever backend/tests/test_logging.py: com `caplog`, executar login, upload e erro 500 forçado e confirmar que nenhum registro contém a senha, o token, o cabeçalho `Authorization`, a `DATABASE_URL` ou o `MEDIA_SIGNING_KEY`, e que o 500 devolve só `INTERNAL_ERROR` + `X-Request-ID`
- [X] T085 [P] Escrever backend/tests/test_isolation.py: a sessão do pytest aborta quando `TEST_DATABASE_URL` está vazio ou é igual a `DATABASE_URL` (executado via `pytester` ou subprocesso)
- [X] T086 Rodar `pytest` (suíte padrão, sem `ai_local`) e `pytest -m ai_local`, corrigir as falhas na fase de origem e registrar o resultado (total, aprovados, pulados) em backend/README.md, seção "Testes"

**Critério de conclusão**: a suíte padrão está 100% verde, sem testes pulados além dos que dependem de FFmpeg ou Ollama ausentes; a suíte `ai_local` está verde na máquina de desenvolvimento.

**Depende de**: Phases 4–8.

---

## Phase 10: Documentação e validação final

**Purpose**: documentação operacional, OpenAPI fiel ao contrato, validação manual completa e
verificação dos portões da constituição.

- [X] T087 [P] Completar backend/README.md com: pré-requisitos; instalação; tabela de variáveis do `.env` (sem valores reais); o processo Alembic (`stamp 0001_baseline`, `upgrade 0002_job_control` com `-x db_url`); `python scripts/create_user.py`; execução com `uvicorn app.main:app --host 127.0.0.1 --port 8000` (**1 worker**, sem `--reload` com IA); testes; spike; limitações conhecidas (rate limit e limite diário em memória, JWT sem revogação, upload não retomável, recuperação de jobs como `INTERRUPTED`); e a seção **"Backup e restauração"** (D-12/FR-044, sem automação na V1): backup do PostgreSQL pelos recursos do plano contratado do Supabase; exportação manual (`pg_dump` dos schemas `public` e `private` com o role de migração) quando necessária; cópia do diretório `D:\portifolio\video` preservando a estrutura `projects/{uuid}/` e os UUIDs; restauração dos registros e depois dos arquivos; validação da consistência banco ↔ storage (todo `video_path`/`narration_path`/`thumbnail_path` existe e não há pasta órfã); cuidados com credenciais (dumps e `.env` fora do Git, armazenamento protegido, sem senha na linha de comando); e o procedimento de **teste de restauração** num banco e diretório descartáveis
- [X] T088 [P] Revisar o OpenAPI: `summary`, `description`, `response_model`, `responses` com os códigos de erro e exemplos de cada rota, tags `auth`, `projects`, `media` e `health`, e o esquema de segurança `HTTPBearer` nas rotas privadas, em backend/app/auth/router.py, backend/app/projects/router.py e backend/app/projects/media_router.py, conferindo em `/docs` contra specs/001-portfolio-backend/contracts/rest-api.md
- [ ] T089 Executar o roteiro manual completo (passos 1–26) do [quickstart §4](./quickstart.md#roteiro-de-validação-manual-em-ordem) com vídeos reais e registrar o resultado de cada passo numa nova seção "Validação AAAA-MM-DD" em specs/001-portfolio-backend/quickstart.md
- [ ] T090 Executar a checagem de segurança final e registrar em specs/001-portfolio-backend/quickstart.md: `.env` fora do controle de versão e `.env.example` sem segredos; nenhum caminho absoluto no código (`grep` por `D:` e `C:` em backend/app/); RLS ligado e `private` fora da Data API; `CORS_ORIGINS` sem `*`; respostas públicas sem `ai_context`
- [ ] T091 Reavaliar a seção Constitution Check de specs/001-portfolio-backend/plan.md depois da implementação (portões funcional e de performance, Princípios V, VI e VII da Constituição v2.0.0), com base nos resultados de T086, T089, T092 e T093 *(alterada em 2026-11-27: a emenda do Princípio VII prevista aqui já foi feita na v2.0.0)*
- [ ] T092 Medir o **início da reprodução do vídeo** (meta: < 3 s no p95) conforme o [quickstart §7](./quickstart.md#7-medição-de-performance-tasks-t092-e-t093) e registrar em specs/001-portfolio-backend/quickstart.md §7: hardware, condições de rede (local e throttling "Fast 4G"), tamanho dos vídeos (≈ 50, 200 e 500 MB), número de reproduções, método, resultados (p50/p95) e limitações; se a meta não for atingida, registrar e propor uma medida proporcional *(nova, apontamento G1)*
- [X] T093 Medir a **latência p95 das consultas públicas** `GET /projects` e `GET /projects/{id}` (meta: < 300 ms) conforme o quickstart §7, com 500 requisições e 10 projetos publicados, e registrar em specs/001-portfolio-backend/quickstart.md §7: hardware, rede e região do Supabase, número de requisições, método, p50/p95/p99 e limitações; se a meta não for atingida, registrar e propor uma medida proporcional *(nova, apontamento G1)*

**Critério de conclusão**: README permite subir o backend do zero e contém o procedimento de backup e restauração; o `/docs` bate com o contrato; os 26 passos do quickstart passam; as medições T092/T093 estão registradas (atingidas ou com plano de ação); a checagem de segurança não tem pendências.

**Depende de**: Phase 9.

---

## Dependencies & Execution Order

### Phase Dependencies

```text
P1 Setup ─► P2 FastAPI ─► P3 Supabase ─► P4 Auth [US2] ─► P5 Projetos [US1/US3]
          ─► P6 Storage [US3/US1] ─► P7 IA [US4] ─► P8 Áudio [US4] ─► P9 Testes ─► P10 Docs
```

A cadeia é linear de propósito: cada fase usa as anteriores (escrita exige auth, upload exige
projetos, IA exige vídeo, áudio exige texto). Os **spikes** T058 e T071 não dependem de código e
**podem começar logo depois da Phase 1**, em paralelo com as Phases 2–6, o que reduz o risco do
hardware mais cedo.

### User Story Dependencies

- **US2** (auth): só depende da fundação (P1–P3).
- **US1** (leitura pública): rotas na P5. As URLs de mídia só ficam utilizáveis com a P6.
- **US3** (projetos e vídeo): depende da US2 (escritas protegidas).
- **US4** (IA e áudio): depende da US3 (precisa do vídeo).

### Within Each Phase

Interfaces e schemas → repository → service → router → `lifespan` → testes da fase. Os testes de
cada fase precisam passar antes de abrir a próxima.

### Decisões aprovadas e tarefas afetadas

Todas as decisões abaixo foram **aprovadas** em 2026-11-27 (plan §13). Nenhuma tarefa está bloqueada
por aprovação, exceto pela pendência aberta D-14 (ordem dos projetos), que afeta só T038 se a ordem
manual for escolhida.

| Decisão | Tarefas afetadas |
|---------|------------------|
| P-01 (divergências D-01 a D-13) | T002 (concluída) |
| P-03 + C1/U1 (11 colunas, incluindo `icon` e `upload_status`) | T019, T022 e, indiretamente, T049, T054, T063, T074 |
| P-04 (endpoints extras) | T012 (`/health`), T033 (`/auth/me`), T040/T042 (`/unpublish`), T051 (`/media`) |
| P-06 (resolvida pela emenda v2.0.0) | T049 (limites de upload), T091 |
| P-07 (banco de testes em Docker) | T024 |
| P-08 / P-09 (regras de publicação) | T040 |
| D-13 (limites dos cards) | T015, T036, T040, T044 |

## Parallel Opportunities

- **Phase 1**: T006, T007 e T008 juntas, depois de T005.
- **Phase 3**: T021 em paralelo com T020 já iniciada; T025 depois de T024.
- **Phase 4**: T026, T028, T029 e T034 juntas.
- **Phase 5**: nenhuma paralela. T036 e T037 mexem no mesmo arquivo (`schemas.py`), por isso T037 só começa depois de T036 (F1).
- **Phase 6**: T045, T047, T048 e T055 juntas; T056 assim que T046 e T047 estiverem prontas.
- **Phase 7**: T059, T060 e T068 juntas; T058 (spike) desde a Phase 1.
- **Phase 9**: T080, T081, T082, T084 e T085 juntas.
- **Phase 10**: T087 e T088 juntas.

## Parallel Example: Phase 6 (US3)

```bash
Task: "T045 Definir MediaKind e MediaStorage em backend/app/integrations/storage/base.py"
Task: "T047 Implementar sign_media/verify_media_signature em backend/app/core/security.py"
Task: "T048 Implementar probe/faststart/thumbnail em backend/app/integrations/ai/media_processor.py"
Task: "T055 Criar fixtures de vídeo com ffmpeg em backend/tests/conftest.py"
```

## Implementation Strategy

### Incrementos validáveis

1. **P1–P3**: a aplicação sobe, conecta ao banco e tem baseline. Validar com `/health` e
   `test_database`.
2. **+ P4 (US2)**: login funcionando. Validar com `test_auth` e um login manual.
3. **+ P5 (US1/US3)**: API de projetos completa. Validar pelo `/docs`.
4. **+ P6** → 🎯 **MVP**: portfólio publicável com vídeos reais tocando com seek. É o primeiro
   incremento que entrega valor ao visitante.
5. **+ P7 (US4)**: apresentação técnica pela IA.
6. **+ P8 (US4)**: áudio opcional. Pode ficar com `TTS_PROVIDER=none` sem bloquear o resto.
7. **P9–P10**: endurecimento, documentação e validação final.

### Pontos de parada

Pare e valide ao fim de cada fase pelo "Critério de conclusão". Se o spike T058 reprovar a IA local,
as fases 1–6 continuam válidas e a P7 espera a decisão P-12.

## Notes

- Total de **93 tarefas** (2 concluídas: T001 e T002): Setup 9, FastAPI 5, Supabase 11, US2 10,
  Projetos 9, Storage 13, IA 13, Áudio 9, Testes 7, Docs 7.
- **Revisão pós-analyze (2026-11-27)**: nenhuma tarefa foi renumerada ou removida.
  - **Concluída**: T002.
  - **Novas**: T092 e T093 (G1).
  - **Alteradas**: T015, T019, T022, T025 (C1/U1/D-13); T031, T035 (I4); T036, T037 (D-13/U1/F1;
    T037 perdeu o `[P]`); T039, T040, T044 (D-13/C1); T048, T061, T073 (T3: `media_processor.py`);
    T049, T053, T054, T055, T057 (C1/C2/A1); T059, T060 (T2); T063, T065, T069 (I3/I5); T081 (C3);
    T087 (G2); T089 (quickstart com 26 passos); T091 (C2: a emenda já foi feita).
  - **Revisão de `[P]`**: só T036/T037 disputavam o mesmo arquivo na mesma fase. As demais `[P]`
    tocam arquivos diferentes dentro da fase.
- [P] = arquivos diferentes e nenhuma dependência pendente.
- Nenhuma tarefa altera `frontendRef/` ou `frontend/`. As tarefas com "(proprietário)" são ações
  manuais no Supabase ou registros de decisão, sem código.
- Fazer um commit por tarefa ou grupo lógico (o repositório ainda não usa git: inicializar se o
  proprietário quiser).

## Implementação (2026-11-28)

Ajustes feitos durante o `/speckit-implement`, seguindo os apontamentos da 2ª execução do
`/speckit-analyze` (nenhuma tarefa renumerada):

- **N1**: o `PATCH` de projeto publicado aplica as exigências de publicação (descrição 1–280,
  1–8 tecnologias, narração não vazia) — `service.update_project`, testado em `test_projects.py`.
- **N2**: `scripts/create_user.py` e o Alembic usam `MIGRATION_DATABASE_URL` (role de migração); o
  `nocturne_api` continua sem `INSERT` em `private.users`. Nova variável no `.env.example`.
- **N3**: `expire_stale` (watchdog de 1200 s) roda antes de narração, áudio, upload, publicação,
  exclusão e edição — não só no polling.
- **N4**: `Settings` usa `extra="ignore"` (o `.env` real tem `SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY`).
- **L2**: o claim de áudio também bloqueia com `upload_status='uploading'`.
- **L3**: quando o claim falha, o estado é relido para escolher entre `NARRATION_IN_PROGRESS`,
  `AUDIO_IN_PROGRESS`, `UPLOAD_IN_PROGRESS` e `JOB_IN_PROGRESS`.
- **G3**: SC-010 coberto em `test_flow.py::test_public_routes_work_without_ai`.
- **Upload**: o multipart é lido em streaming com `python-multipart` (sem `UploadFile`), contando
  bytes do corpo (limite + 1 MiB) e do arquivo separadamente.
- **Variáveis novas**: `MIGRATION_DATABASE_URL`, `AI_NUM_CTX` (padrão 8192). `TTS_PROVIDER` tem
  padrão `none` até o spike de voz (T071).
- **Spike de IA (T058)**: Qwen3-VL 4B **instruct** Q4_K_M escolhido (Gemma 3 4B como alternativa);
  Vulkan com 100% das camadas na RX 6600; resultados em research.md §8.4. A tag padrão
  `qwen3-vl:4b` (raciocínio) devolve conteúdo vazio e foi descartada.
- **T086**: 191 testes passaram (suíte padrão) + 1 `ai_local` com Ollama real (qwen3-vl:4b-instruct).
- **T093**: medido localmente (p95 13,3 ms); repetir contra o Supabase real.
- **Abertas por dependência externa**: T015/T016 (conexão PostgreSQL do Supabase e role de migração),
  T071 (Piper não instalado), T089 (roteiro manual com banco real e navegador), T090 (falta conferir
  RLS no banco real; a parte local passou), T091 (depende de T089/T092), T092 (medição no navegador).
