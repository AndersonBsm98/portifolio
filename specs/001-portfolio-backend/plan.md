# Implementation Plan: Backend do Portfólio Nocturne (V1)

**Branch**: `001-portfolio-backend` | **Date**: 2026-11-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-portfolio-backend/spec.md` + briefing técnico
"NOCTURNE — Arquitetura Backend V1" (seções 1–19), fornecido pelo proprietário em 2026-11-27.

**Note**: Status **aprovado pelo proprietário em 2026-11-27**: todas as pendências foram aceitas
(registro em [§13](#13-decisões-validação-do-proprietário)).

## Summary

O backend é um **monólito modular em FastAPI** que serve o portfólio público e o "estúdio" do
proprietário, embutido na aba Projetos e sem painel separado.

- **Conteúdo**: os projetos ficam no **Supabase PostgreSQL**, acessado só pelo backend com um role
  restrito e RLS ativo.
- **Mídia**: vídeo, áudio e capa ficam no **sistema de arquivos local**, atrás de uma interface
  substituível. A entrega usa HTTP Range e URLs assinadas para rascunhos.
- **Autenticação**: própria, com Argon2id e JWT HS256 de 120 min.
- **IA**: atua como **apresentadora técnica**. O FFmpeg extrai frames, um modelo multimodal local via
  Ollama descreve as telas, e uma etapa de síntese gera um Markdown revisável. Opcionalmente, o Piper
  transforma esse texto em MP3.
- **Processamento**: assíncrono, com um executor de 1 thread no próprio processo e 202 + polling. O
  estado fica no banco e é recuperado no boot.
- **Restrições**: sem Redis, sem Celery, sem nuvem.

## Technical Context

**Language/Version**: Python 3.13 (3.13.6 instalado na máquina de desenvolvimento)

**Primary Dependencies**:
- FastAPI, Uvicorn, Pydantic v2, pydantic-settings;
- SQLAlchemy 2.x (síncrono), psycopg 3, Alembic;
- PyJWT, argon2-cffi, python-multipart, HTTPX;
- ferramentas externas: FFmpeg/ffprobe, Ollama e Piper (opcional).

A avaliação de cada dependência está no [research §1](./research.md#1-dependências-python-necessidade-real).

**Storage**:
- Supabase PostgreSQL (`public.projects`, `private.users`) via Session Pooler, com SSL;
- arquivos locais em `STORAGE_ROOT` (padrão `D:/portifolio/video`).

**Testing**: pytest + `TestClient` (HTTPX). Usa um PostgreSQL de teste isolado, `tmp_path` para o
storage e *fakes* para IA e TTS.

**Target Platform**: Windows 10 local (desenvolvimento e testes). O código não depende do SO; os
caminhos são feitos com `pathlib`.

**Project Type**: web service (REST) de uma aplicação web (`backend/` + `frontend/`).

**Performance Goals**:
- leitura pública (`GET /projects`, `/projects/{id}`) em p95 < 300 ms local, sem contar a latência
  do pooler;
- o vídeo começa a tocar em < 3 s (Range + faststart);
- texto da IA para um vídeo de 10 min em ≤ 15 min (**meta** do spike, que pode cair para CPU).

As metas acima são **objetivos a medir** (tasks T092 e T093). Não são resultados comprovados.

**Timeout máximo da IA**: `AI_JOB_TIMEOUT_SECONDS=1200` (20 min). É um **limite**, diferente da meta
de desempenho: ao expirar, o job vira `failed/TIMEOUT`, um resultado que chegue atrasado é
descartado, e o proprietário pode tentar de novo.

**Constraints**:
- 1 processo Uvicorn / 1 worker;
- vídeo MP4/H.264 ≤ 500 MB e ≤ 600 s (configurável), corpo multipart ≤ limite + 1 MiB;
- 8 GB de VRAM AMD, que pode cair para CPU;
- 16 GB de RAM;
- nenhuma chamada à IA a partir de visitantes.

**Scale/Scope**: 1 proprietário, ≤ 50 projetos, ≤ 1.000 visitas/dia e ≤ 20 gerações de IA por dia.

Não restou nenhum `NEEDS CLARIFICATION` técnico: o modelo de IA e o TTS são resolvidos por **spike**
com candidatos e critérios definidos no [research §8](./research.md#8-ia-local-modelo-multimodal-e-tts-spike).
As decisões de produto estão registradas no §13. As que ainda estão em aberto são D-14 e o plano do
Supabase (P-13).

## Constitution Check

*GATE: avaliado antes da pesquisa e reavaliado depois do design (Fase 1).*

| Princípio / Seção | Como o backend atende | Status |
|-------------------|-----------------------|--------|
| I. Fidelidade ao design Nocturne | O backend não renderiza UI. Os contratos entregam tudo o que as telas do protótipo exibem: título, descrição, stack, duração, nome e tamanho do vídeo, estados para os badges, o ícone e o texto da IA. O componente "Narração IA" com o raio dourado fica a cargo do frontend | ✅ |
| II. Tokens e componentes | Não se aplica ao backend | ✅ N/A |
| III. Luxo com propósito | Não se aplica ao backend | ✅ N/A |
| IV. Acessibilidade | Mensagens de erro em pt-BR, acionáveis (envelope com `message` e `details` por campo) | ✅ |
| V. Performance | HTTP Range (206), faststart, capa WebP, cache público para mídia publicada e `?v=` para invalidar. A IA nunca roda numa requisição de visitante | ✅ |
| VI. Conteúdo separado do código: fonte estruturada | Os projetos ficam no banco. Perfil, experiência, habilidades, certificações e currículo ficam em **arquivos de conteúdo** do frontend, o que a constituição permite ("banco **ou arquivos de conteúdo**"). A spec foi alinhada (D-07) | ✅ |
| VI. Modelo mínimo do projeto (v2.0.0) | `id` (UUID), `icon` (lista fixa, padrão `layers`), `title`, `description`, `technologies`, `upload_status` (`empty`, `uploading`, `ready`, `failed`), metadados do vídeo (`video_original_filename`, `video_size_bytes`, `duration_seconds`) e `narration_status` (`pending`, `processing`, `completed`, `failed`) ([data-model §2](./data-model.md#2-publicprojects)) | ✅ |
| VI. Narração = apresentação técnica em Markdown, revisável, áudio opcional, sem trechos temporais | `narration_text` (Markdown, até 12.000 caracteres) editável pelo `PATCH` antes de publicar; áudio opcional com `audio_status` próprio; nenhum trecho temporal nem sincronia | ✅ |
| VI. Badges derivados dos estados, regra única | O backend expõe todos os estados no `ProjectPrivate` e nenhum no `ProjectPublic`. A correspondência e a precedência estão no [contrato §2.5](./contracts/rest-api.md#25-estados--badges-constituição-vi); nenhum texto de badge é persistido | ✅ |
| VII. Estúdio seguro: sem cadastro, autorização no servidor, sem segredos no cliente | Não existe rota de cadastro. Toda escrita exige Bearer validado no servidor. Segredos só no `.env`. RLS e role restrito | ✅ |
| VII. Uploads (v2.0.0): multipart, progresso, validação de formato/tamanho/duração/integridade, limites por ambiente (MP4, 500 MB, 600 s), falhas, limpeza, repetição | `multipart/form-data` com margem de 1 MiB; validação por assinatura, ffprobe (H.264) e duração; `MAX_VIDEO_SIZE_MB` e `MAX_VIDEO_DURATION_SECONDS`; `upload_status`; remoção do `.part` em qualquer falha; novo `POST` permitido depois de `failed`; storage local em `STORAGE_ROOT`. Retomada parcial não exigida | ✅ |
| VII. Formulário de contato com validação e antispam (quando existir) | O contato não faz parte da V1 (D-08). A regra passa a valer quando a US6 voltar | ✅ N/A |
| VII. IA supervisionada: prompt fixo, direcionamento do proprietário como dado, revisão antes de publicar, identificação visual | `prompts.py` versionado e não editável pela interface (o `ai_context` é dado do usuário, não o prompt de sistema). A geração nunca sobrescreve texto existente sem `overwrite`. Projeto publicado não pode ser regerado. A seção "Pontos a confirmar" é revisada antes da publicação | ✅ |
| Restrições de arquitetura: dependências justificadas e sem UI com tema | Cada biblioteca foi avaliada. Nenhuma foi adicionada além do briefing | ✅ |
| Restrições de arquitetura: rotas com URL própria por projeto | `/projects/{uuid}` (P-02 aprovada: sem slug na V1) | ✅ |
| Portões de qualidade: funcional | Testes de regras de negócio, autorização, upload e jobs ([quickstart §6](./quickstart.md#6-testes-automatizados)) | ✅ |
| Portões de qualidade: performance | Medição do início da reprodução (< 3 s) e do p95 das leituras públicas (< 300 ms) nas tasks T092 e T093, com registro do método e dos resultados | ✅ planejado |
| Portões visual, de tokens e de acessibilidade | Aplicam-se ao frontend. Não se aplicam a este backend | ✅ N/A |

**Resultado do gate (reavaliado em 2026-11-27, Constituição v2.0.0)**: **APROVADO, sem violações**.
A antiga violação do upload (C2) foi resolvida pela emenda 2.0.0 do Princípio VII, e o modelo do
projeto (C1) e os badges (C3) foram resolvidos pela emenda do Princípio VI.

## 1. Arquitetura técnica consolidada

### 1.1 Diagrama de componentes

```text
                 ┌──────────────────────────── Navegador ────────────────────────────┐
                 │  Frontend Nocturne (fora deste plano)                              │
                 │  • páginas públicas  • estúdio na aba Projetos (após login)        │
                 │  • <video>/<audio>/<img> ← URLs /media (públicas ou assinadas)     │
                 └───────────────┬───────────────────────────────────────────────────┘
                                 │ HTTPS (futuro) / HTTP localhost · JSON · Bearer JWT
┌────────────────────────────────▼───────────────────────────────────────────────────┐
│ FastAPI — monólito modular (1 processo Uvicorn)                                     │
│                                                                                     │
│  core/  config · security (JWT, Argon2, assinatura de mídia) · database · errors    │
│                                                                                     │
│  auth/  router ─► service ─► repository ─────────┐                                  │
│  projects/ router ─► service ─► repository ──────┤                                  │
│            media_router (Range, assinatura)      │                                  │
│            jobs (ThreadPoolExecutor, 1 worker) ──┼─► integrations/ai                 │
│                                                  │      ├ media_processor (FFmpeg)  │
│                                                  │      ├ local (Ollama HTTP)       │
│                                                  │      ├ prompts (versionado)      │
│                                                  │      └ tts (Piper CLI)           │
│                                                  └─► integrations/storage           │
│                                                         ├ base (interface)          │
│                                                         └ local (pathlib, os.replace)│
└───────────┬────────────────────────────┬──────────────────────────┬────────────────┘
            │ SQL/TLS (role nocturne_api)│ arquivos                 │ HTTP localhost
   ┌────────▼─────────┐        ┌─────────▼──────────┐      ┌────────▼────────┐   ┌──────────┐
   │ Supabase Postgres│        │ STORAGE_ROOT       │      │ Ollama          │   │ FFmpeg / │
   │ public.projects  │        │ projects/{id}/...  │      │ modelo multimod.│   │ Piper CLI│
   │ private.users    │        │ temp/              │      └─────────────────┘   └──────────┘
   │ RLS on, sem anon │        └────────────────────┘
   └──────────────────┘
```

### 1.2 Responsabilidades dos módulos

| Módulo | Responsabilidade | Não pode |
|--------|------------------|----------|
| `core/config.py` | `Settings` (pydantic-settings). Valida variáveis obrigatórias e tamanho mínimo das chaves | Ler `os.environ` espalhado pelo código |
| `core/security.py` | Hash e verificação Argon2id, emissão e validação de JWT, dependência `get_current_user`, assinatura e verificação HMAC de URLs de mídia | Consultar o banco diretamente (usa o repository de auth) |
| `core/database.py` | Engine, `SessionLocal` e a dependência `get_db` com commit/rollback | Regras de negócio |
| `core/exceptions.py` | `AppError(code, status, message)`, handlers globais, envelope de erro, `X-Request-ID` e configuração do `logging` | Expor stack trace |
| `auth/*` | Login, rate limit em memória, `/auth/me` | Cadastro de usuários |
| `projects/router.py` | Rotas HTTP de projetos e de mídia. Converte entidade → `ProjectPublic` ou `ProjectPrivate` | Lógica de estados |
| `projects/service.py` | Regras de negócio: transições de estado, pré-condições de publicação, orquestração upload → storage → banco, disparo de jobs | SQL direto ou caminhos físicos |
| `projects/repository.py` | CRUD, claim atômico dos jobs, recuperação no boot | Regras de negócio |
| `projects/jobs.py` | Executor de 1 worker, execução dos jobs de texto e áudio, limite diário, limpeza periódica | Ser chamado por visitante |
| `integrations/storage/base.py` | Interface `MediaStorage`: `save_from_temp`, `open`, `delete_project`, `exists`, `media_url`, `temp_path`, `cleanup` | — |
| `integrations/storage/local.py` | Implementação com `pathlib`: proteção de caminho, `os.replace` atômico, criação de pastas | Aceitar caminho vindo do cliente |
| `integrations/ai/base.py` | Interfaces `Presenter` (frames + contexto → Markdown) e `SpeechSynthesizer` (texto → MP3) | — |
| `integrations/ai/media_processor.py` | Todas as operações com FFmpeg/ffprobe: informações e validação do vídeo, faststart, capa, extração de frames, conversão WAV → MP3 e arquivos intermediários | Ter regra de negócio |
| `integrations/ai/local.py` | Cliente Ollama (HTTPX): as 2 etapas descrição → síntese, timeouts, validação da saída | — |
| `integrations/ai/prompts.py` | Prompts de sistema e `PROMPT_VERSION` | Ser editável em tempo de execução |
| `integrations/ai/tts.py` | Piper via `subprocess`, Markdown → texto, WAV → MP3 | — |

## 2. Fluxos de comunicação

**Login**: `POST /auth/login` → rate limit → busca do username em minúsculas → `verify` Argon2id (hash
*dummy* se o usuário não existir) → `is_active` → rehash se preciso → JWT (`sub`, `iat`, `exp`,
`typ`) → 200.

**Requisição privada**: Bearer → decodificar e validar a assinatura e o `exp` → buscar o usuário por
`sub` → `is_active` → injetar `current_user`. Qualquer falha → 401.

**Criação e publicação** (o fluxo de 12 passos do briefing):

```text
POST /projects (draft, UUID) ─► POST /projects/{id}/video ─► PATCH (ai_context, technical_spec)
   ─► POST /narration (202) ─► GET /narration (polling até completed) ─► PATCH narration_text (revisão)
   ─► [opcional] POST /narration/audio (202) ─► GET /narration (audio_status)
   ─► POST /publish (validações) ─► visível em GET /projects
```

**Upload de vídeo**: claim `upload_status → uploading` → `Content-Length` ≤ limite + 1 MiB (se
presente) → streaming para `temp/{uuid}.part`, contando os bytes do corpo e do arquivo e abortando
com 413 no limite → assinatura do arquivo → ffprobe (container, H.264 e duração) → faststart, se
preciso → capa → `os.replace` para `projects/{id}/video.mp4` e `thumbnail.webp` → UPDATE no banco
(`upload_status='ready'`) → 200. Em **qualquer** falha, os temporários são removidos, o vídeo
anterior continua intacto e `upload_status` volta para `ready` (com vídeo anterior) ou vai para
`failed`.

**Job de texto** (worker):
1. claim atômico, já feito no POST;
2. extração de frames em `temp/{job}/`;
3. etapa 1, descrição dos frames em lotes;
4. etapa 2, síntese com título, descrição, tecnologias, `ai_context` e as descrições;
5. validação e sanitização da saída;
6. UPDATE `narration_text`, `completed`, `generated_at` e `prompt_version`, e `audio_status` →
   `outdated` se havia áudio;
7. limpeza do `temp/{job}`.

Erro → `failed` + `narration_error`, sem tocar no texto anterior. Timeout (1200 s) → `failed/TIMEOUT`
pelo watchdog. O `complete_narration` só grava se o job ainda estiver em `processing` com o mesmo
`narration_started_at`, o que descarta resultados atrasados.

**Job de áudio**: claim (`audio_status`) → Markdown → texto corrido → Piper → WAV → ffmpeg → MP3 em temp
→ `os.replace` para `narration.mp3` → UPDATE `narration_path` e `completed`.

**Boot** (`lifespan`): valida as configurações → testa o banco → cria `projects/` e `temp/` → jobs em
`processing` viram `failed/INTERRUPTED` e uploads em `uploading` viram `ready` (com vídeo válido) ou
`failed` → limpa temporários com mais de 24 h e pastas órfãs → inicia o
executor. No **shutdown**, o executor para de aceitar jobs, e o que estiver em andamento será marcado
como `INTERRUPTED` no próximo boot.

## 3. Modelagem de dados

Detalhada em [data-model.md](./data-model.md): as 2 tabelas do briefing, **11 colunas aprovadas**
(9 de P-03 + `icon` e `upload_status` do ajuste C1/U1, todas na migração `0002_job_control`),
limites da D-13, máquinas de estado, DDL de segurança (RLS e role) e as regras do storage.

## 4. Contratos da API

Detalhados em [contracts/rest-api.md](./contracts/rest-api.md): os 12 endpoints do briefing, schemas,
validações, códigos HTTP, matriz de autorização, envelope de erro e correspondência estados → badges,
mais **4 endpoints aprovados** (P-04): `/media/...`, `/auth/me`, `/unpublish` e `/health`.

## 5. Autenticação e segurança

Resumo, com o detalhe no [research §4–5, §9, §12](./research.md#4-autenticação):

- Argon2id com rehash automático. JWT HS256 de 120 min, sem refresh. Validação de assinatura, `exp`,
  `typ`, existência do usuário e `is_active` em toda requisição privada.
- Rate limit de login em memória (5 tentativas por usuário e 20 por IP a cada 15 min). Resposta e
  tempo iguais para todo tipo de falha.
- Segredos (`JWT_SECRET_KEY`, `MEDIA_SIGNING_KEY` e a senha do banco) só no `.env`. O
  `.env.example` não tem valores.
- Logs nunca registram senha, token, `Authorization` nem `DATABASE_URL`. O username sai mascarado.
- Banco: role `nocturne_api` com privilégio mínimo, RLS ligado, nada liberado para `anon` e
  `authenticated`, e o schema `private` fora da Data API.
- CORS com lista explícita, sem credenciais. Cabeçalhos `nosniff` e `no-referrer`. HTTPS previsto
  via proxy reverso no deploy futuro.
- Mídia de rascunho só por URL assinada (HMAC, 120 min). Sem assinatura válida a resposta é 404.
- Markdown sem HTML bruto e links só `http(s)`. O frontend renderiza com HTML desabilitado.
- Token no frontend: em memória + `sessionStorage`, com CSP restritiva (P-05).
- Usuário inicial criado por `scripts/create_user.py` com `getpass`.

## 6. Arquitetura do storage

Interface `MediaStorage` + implementação `LocalMediaStorage`. Estrutura, regras de caminho,
atomicidade, consistência entre arquivo e banco e limpeza estão no
[data-model §5](./data-model.md#5-storage-arquivos-físicos).

A troca futura para Supabase Storage ou R2 só exige uma nova classe e o `STORAGE_PROVIDER`. O
`media_url()` passa a devolver URLs pré-assinadas do provedor, e o contrato da API não muda.

## 7. Pipeline de IA

Pipeline em 2 etapas (descrição de frames → síntese em Markdown), prompts versionados, regras
anti-alucinação, validação da saída, TTS opcional e spike com critérios de aceite. Detalhes no
[research §6–8](./research.md#6-processamento-assíncrono-sem-rediscelery).

A troca futura por uma API externa só exige outra implementação de `Presenter`, com
`AI_PROVIDER=<nome>`.

## 8. Estrutura de diretórios

### Documentation (this feature)

```text
specs/001-portfolio-backend/
├── spec.md
├── plan.md              # este arquivo
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── rest-api.md
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks — NÃO criado agora
```

### Source Code (repository root)

```text
portifolio/
├── backend/
│   ├── app/
│   │   ├── main.py                 # app, lifespan, routers, CORS
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   ├── security.py
│   │   │   ├── database.py
│   │   │   └── exceptions.py       # inclui setup do logging
│   │   ├── auth/
│   │   │   ├── router.py
│   │   │   ├── schemas.py
│   │   │   ├── service.py          # inclui rate limit em memória
│   │   │   └── repository.py
│   │   ├── projects/
│   │   │   ├── router.py           # rotas /projects
│   │   │   ├── media_router.py     # + GET /media (Range, assinatura)
│   │   │   ├── schemas.py
│   │   │   ├── service.py
│   │   │   ├── repository.py
│   │   │   ├── models.py           # + mapeamento SQLAlchemy das 2 tabelas
│   │   │   └── jobs.py             # + executor e jobs de IA
│   │   └── integrations/
│   │       ├── storage/{base.py, local.py}
│   │       └── ai/{base.py, local.py, prompts.py, media_processor.py, tts.py}
│   ├── alembic/                    # + env.py, versions/0001_baseline.py, 0002_job_control.py
│   ├── alembic.ini                 # +
│   ├── scripts/create_user.py
│   ├── tests/
│   │   ├── conftest.py
│   │   ├── fakes.py                # + FakePresenter, FakeSynthesizer
│   │   ├── test_auth.py
│   │   ├── test_projects.py
│   │   ├── test_media.py           # + Range, assinatura, path traversal
│   │   ├── test_storage.py
│   │   └── test_ai.py              # + jobs, estados, recuperação
│   ├── .env.example
│   ├── requirements.txt
│   ├── requirements-dev.txt        # + pytest separado do runtime
│   └── README.md
├── frontend/                       # fora deste plano
├── frontendRef/                    # protótipo — somente leitura
├── video/                          # STORAGE_ROOT — fora do Git
├── specs/
└── .gitignore                      # + video/, backend/.env, .venv/, __pycache__/
```

**Structure Decision**: segue a referência do briefing (seção 12) com **ajustes mínimos**, marcados
com `+`:

- `models.py` separa o mapeamento ORM dos schemas Pydantic;
- `media_router.py` isola o endpoint de mídia, que tem regras próprias de Range e assinatura;
- `jobs.py` isola o executor do service;
- `alembic/` atende ao baseline;
- `fakes.py` e `test_media.py` cobrem os testes exigidos;
- `requirements-dev.txt` evita levar o pytest para o runtime.

Não há `user` model separado, porque `auth/repository.py` usa o mapeamento de `models.py`, e não há
camadas extras.

## 9. Configuração do ambiente local

Variáveis do briefing (seção 13) **mais as adicionadas com justificativa**:

```env
APP_ENV=development
LOG_LEVEL=INFO
DATABASE_URL=                       # Session Pooler, role nocturne_api, sslmode=require
TEST_DATABASE_URL=                  # + obrigatório para pytest; nunca igual a DATABASE_URL
JWT_SECRET_KEY=                     # ≥ 32 bytes
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=120
MEDIA_SIGNING_KEY=                  # + assinatura das URLs de rascunho
MEDIA_URL_TTL_MINUTES=120           # +
CORS_ORIGINS=http://localhost:5173  # + exigido pelo requisito de CORS restrito
LOGIN_MAX_ATTEMPTS=5                # +
LOGIN_LOCKOUT_MINUTES=15            # +
STORAGE_PROVIDER=local
STORAGE_ROOT=D:/portifolio/video
MAX_VIDEO_SIZE_MB=500
MAX_VIDEO_DURATION_SECONDS=600
                                    # margem do multipart fixa: MULTIPART_MARGIN_BYTES = 1 MiB
FFMPEG_BIN=ffmpeg                   # +
FFPROBE_BIN=ffprobe                 # +
AI_PROVIDER=local
AI_MODEL=
AI_BASE_URL=http://localhost:11434
AI_JOB_TIMEOUT_SECONDS=1200         # +
AI_DAILY_LIMIT=20                   # + (spec FR-035)
AI_MAX_FRAMES=16                    # +
AI_TARGET_OUTPUT_CHARS=8000         # + meta de tamanho pedida ao modelo ("tamanho configurável");
                                    #   o limite aceito é fixo: NARRATION_TEXT_MAX_CHARS = 12000
TTS_PROVIDER=local                  # local | none
TTS_BIN=piper                       # +
TTS_VOICE_MODEL=                    # + caminho do .onnx da voz pt-BR
```

Execução e validação: [quickstart.md](./quickstart.md).

## 10. Estratégia de testes

Todos os cenários da seção 14 do briefing entram na suíte padrão, com IA e TTS falsos. Além disso:

- **Contrato**: as respostas públicas nunca contêm `ai_context`, `*_path`, `status` ou
  `upload_status`, e sempre contêm `icon`. As privadas contêm todos os estados (teste por schema).
- **Limites (D-13)**: rascunho salvo só com título; título 3–80; descrição 0–280 no rascunho e 1–280
  na publicação; tecnologias 0–8 e 1–8; `narration_text` até 12.000; ícone fora da lista → 422;
  registro antigo fora do limite não é truncado e bloqueia a publicação.
- **Upload**: transições de `upload_status`, 409 em envio simultâneo, repetição depois de `failed`,
  413 por `Content-Length` e por bytes lidos com `Content-Length` falso (margem de 1 MiB).
- **Autorização**: uma matriz parametrizada cobrindo cada rota × {sem token, token inválido, expirado,
  usuário inativo, válido}.
- **Mídia**: 206 com `Content-Range`, 416 para intervalo inválido, assinatura expirada ou adulterada →
  404, path traversal.
- **Jobs**: claim concorrente (2 threads → só 1 vence), recuperação no boot, timeout de 1200 s pelo
  watchdog (com resultado atrasado descartado e nova tentativa permitida),
  `overwrite`, bloqueio em projeto publicado, `audio_status` → `outdated` depois de editar o texto.
- **Consistência**: uma falha simulada depois do `os.replace` e antes do UPDATE deixa o banco
  coerente, e a exclusão com falha ao remover a pasta deixa uma órfã que a limpeza remove.
- **Testes manuais `ai_local`**: modelo e TTS reais (quickstart §5).
- **Isolamento**: a suíte aborta se `TEST_DATABASE_URL` estiver vazio ou for igual a `DATABASE_URL`.
- **Performance**: medições manuais e registradas (T092 e T093), sem tratar as metas como resultado
  antes da execução.

## 11. Divergências entre a spec e este plano

O plano segue o **briefing**, que é a decisão técnica mais recente do proprietário. As divergências
D-01 a D-13 foram **aprovadas e refletidas na spec** em 2026-11-27 (tasks T002). A D-14 foi
descoberta na revisão e **continua em aberto**.

| ID | Spec diz | Plano (briefing) faz | Impacto |
|----|----------|----------------------|---------|
| D-01 | Login por **e-mail** (FR-011, US2) | Login por **username**, mensagem "Usuário ou senha inválidos." | Spec ajustada. O formulário do protótipo deverá usar o campo **Usuário** em vez de **E-mail** numa etapa futura do frontend (o protótipo não é alterado agora) |
| D-02 | Sessão de 12 h por inatividade e logout no servidor (FR-014) | JWT de **120 min absolutos**, sem refresh, logout no cliente | Novo login a cada 2 h e sem revogação imediata |
| D-03 | Rascunhos **visíveis** a visitantes (Assumptions) | **Só publicados** são públicos | Melhor para o caráter profissional. Ajustar a spec |
| D-04 | Narração = **roteiro com tempos, sincronizado** com o vídeo (US4, US5, FR-031–034) | **Apresentação técnica em Markdown** + áudio opcional, **sem sincronia** | Constituição VI emendada (v2.0.0). US5 vira evolução futura |
| D-05 | MP4/MOV, 2 GB, **upload retomável** (FR-023/024) | **Só MP4/H.264, 500 MB, 600 s, sem retomada**, com `upload_status` | Constituição VII emendada (v2.0.0). Retomada vira evolução futura |
| D-06 | Trocar o vídeo zera a narração (FR-026) | Trocar o vídeo **mantém** o texto | O texto curado pelo proprietário não se perde |
| D-07 | Perfil, experiência, habilidades, certificações e currículo **vêm do backend** (FR-001–009, SC-008) | **Arquivos de conteúdo do frontend** | Atualizar esse conteúdo exige um build do frontend |
| D-08 | Formulário de contato com backend (US6, FR-039–041) | **Fora da V1** | US6 e FR-039–041 registrados como evolução futura. O destino das mensagens será decidido quando voltarem |
| D-09 | Edição e exclusão fora da interface (FR-022) | **Editar e excluir pela interface** | Responde à Q1 da spec (estúdio dentro das páginas) |
| D-10 | URL por **slug** (FR-003/004) | URL por **UUID** | P-02 aprovada |
| D-11 | Prompt fixo, só leitura (FR-037) | Prompt fixo **+ `ai_context` por projeto** | Compatível: o `ai_context` é dado e não substitui o prompt de sistema |
| D-12 | Backup com perda máxima de 24 h (FR-044) | Sem rotina automatizada na V1 | Procedimento documentado de backup e restauração (tasks T087): Supabase conforme o plano contratado, exportação manual, cópia de `video/` e teste de restauração |
| D-13 | Título ≤ 80, descrição ≤ 280, stack 1–8 (FR-021); briefing com título VARCHAR(200) | **Título 3–80, descrição 1–280 (0–280 no rascunho), tecnologias 1–8 (0–8 no rascunho), narração ≤ 12.000** | Limites aplicados pela aplicação. As colunas não são alteradas e nada é truncado. Spec, data-model, contrato e tasks sincronizados |
| D-14 | "Ordem de exibição definida" (FR-003, US1) | Ordem por `published_at DESC` | **Em aberto**: confirmar se basta a ordem de publicação ou se é preciso uma ordem manual |

## 12. Riscos técnicos e limitações

| Risco | Prob. | Impacto | Mitigação |
|-------|-------|---------|-----------|
| A RX 6600 não é usada pelo Ollama no Windows e tudo roda em CPU | Alta | Alto (geração muito lenta) | Spike antes de fechar o modelo, backend Vulkan, modelos de 4B, menos frames, timeout configurável, P-12 (API externa como plano B) |
| O modelo local alucina tecnologias ou decisões | Média | Alto (credibilidade) | Duas etapas, regras no prompt, seção "Pontos a confirmar", revisão obrigatória antes de publicar |
| Voz pt-BR do Piper soa robótica | Média | Médio | Áudio opcional. Kokoro avaliado no spike |
| Rate limit e contagem diária em memória zeram no reinício | Certa | Baixo | Aceito para 1 proprietário local. Evolução: persistir em `private.users` |
| Reinício do processo interrompe jobs | Média | Baixo | Recuperação no boot (`INTERRUPTED`) e reprocessamento manual |
| Divergência entre o schema real do Supabase e o data-model | Média | Médio | Verificação somente leitura (quickstart §3) antes do `alembic stamp` |
| Upload de 500 MB sem retomada falha em rede instável | Baixa (ambiente local) | Médio | Limite configurável. Retomada como evolução, junto com o deploy público |
| Vídeo em HEVC (ex.: gravado em iPhone) é recusado | Média | Baixo | P-14 aprovada: só H.264. A mensagem de erro indica o codec. Transcodificação fica como evolução |
| JWT sem revogação: token vazado vale até 120 min | Baixa | Médio | Validade curta, `is_active` checado a cada requisição, rotação da chave |
| Latência do Session Pooler, dependente da região | Média | Baixo | Escolher a região do projeto mais próxima e manter o pool aberto |
| Licença GPL do Piper | Baixa | Baixo | Uso como processo separado, registrado |

## 13. Decisões (validação do proprietário)

Todas as pendências abaixo foram **aprovadas** em 2026-11-27 (registro no fim desta seção). A lista
original é mantida para rastreabilidade. Continuam **em aberto**: D-14 (ordem dos projetos) e o
plano do Supabase (P-13).

**Eram bloqueantes para `/speckit-tasks`:**

- **P-01**: aprovar as divergências **D-01 a D-12** e atualizar a spec de acordo.
- **P-03**: aprovar as **9 colunas novas** em `public.projects` (migração `0002_job_control`). Se a
  proposta for recusada, aceitar a perda de capacidades descrita no data-model §2.2.
- **P-04**: aprovar os **4 endpoints adicionais**: `/media/...` (indispensável), `/auth/me`,
  `/projects/{id}/unpublish` e `/health`.
- **P-06**: aprovar a **violação da Constituição VII** (upload) ou emendar a constituição.

**Não bloqueantes:**

- **P-02**: URL do projeto por UUID (padrão) ou por um slug adicional?
- **P-05**: token em memória + `sessionStorage` (padrão) ou cookie HttpOnly?
- **P-07**: banco de testes em Docker `postgres:17` (padrão) ou num projeto Supabase de teste?
- **P-08**: narração obrigatória para publicar (padrão: sim)?
- **P-09**: a seção "Pontos a confirmar" bloqueia a publicação ou só gera aviso (padrão: aviso)?
- **P-10**: rotas na raiz (padrão) ou com prefixo `/api/v1`?
- **P-11**: trocar o vídeo de um projeto publicado vale na hora (padrão) ou exige despublicar?
- **P-12**: se o spike reprovar a IA local, autorizar uma API externa?
- **P-13**: rotina de backup (Supabase + cópia de `video/`) e qual plano do Supabase será usado?
- **P-14**: restringir o codec de vídeo a H.264 na validação?

### Registro de aprovação: 2026-11-27

O proprietário aprovou **todas** as pendências ("pode aprovar todos"). Valem as decisões abaixo:

| ID | Decisão aprovada |
|----|------------------|
| P-01 | Divergências D-01 a D-12 aceitas e refletidas na spec (tasks T002, concluída em 2026-11-27) |
| P-02 | URL por **UUID**, sem slug na V1 |
| P-03 | As 9 colunas novas aprovadas (migração `0002_job_control`). Em 2026-11-27, o ajuste C1/U1 somou `icon` e `upload_status`, totalizando 11 |
| P-04 | Os 4 endpoints adicionais aprovados: `/media/projects/{id}/{kind}`, `/auth/me`, `/projects/{id}/unpublish`, `/health` |
| P-05 | Token em **memória + `sessionStorage`** no frontend, com CSP restritiva |
| P-06 | **Resolvida por emenda**: a Constituição v2.0.0 (2026-11-27) redefiniu o Princípio VII com os limites da V1. Não há mais violação |
| P-07 | Banco de testes em **Docker `postgres:17`** local |
| P-08 | Narração (`narration_text`) **obrigatória** para publicar |
| P-09 | "Pontos a confirmar" preenchido gera **só aviso**, sem bloquear |
| P-10 | Rotas **na raiz**, sem prefixo `/api/v1` |
| P-11 | Trocar o vídeo de um projeto publicado **vale na hora** |
| P-12 | Se o spike reprovar a IA local, **fica autorizada** a avaliação de uma API externa de IA. A escolha do fornecedor volta para aprovação antes da implementação |
| P-13 | Backup aprovado: backups do Supabase + cópia manual periódica de `video/`. **O plano contratado do Supabase ainda precisa ser informado**, porque a frequência dos backups automáticos depende dele |
| P-14 | Validação aceita só vídeo **H.264** (`codec_name = h264`). Outros codecs → 422 `VIDEO_INVALID` com `details: [{"field":"file","issue":"codec"}]` |

## Complexity Tracking

Nenhuma violação da constituição permanece (a do upload foi resolvida pela emenda 2.0.0). A tabela
registra os acréscimos de complexidade em relação ao briefing:

| Acréscimo | Por que é necessário | Alternativa mais simples rejeitada porque |
|----------|----------------------|-------------------------------------------|
| Endpoint `/media/...` além da lista do briefing | `<video>`, `<audio>` e `<img>` não enviam Bearer. Sem ele, rascunhos não tocam e não há Range controlado | Servir `STORAGE_ROOT` como pasta estática expõe rascunhos e permite listar arquivos. Usar `blob:` via `fetch` quebra o seek e carrega 500 MB na memória |
| 11 colunas novas em `projects` | Controle de jobs, recuperação, estado independente do áudio e rastreabilidade (spec FR-038) | Uma tabela `jobs` seria uma tabela nova sem necessidade. Sem as colunas, o sistema não distingue falha de áudio nem aplica o timeout |
