# Nocturne — Backend V1

API do portfólio Nocturne: projetos, vídeos e apresentação técnica gerada por IA.
Monólito modular em **FastAPI**, banco **Supabase PostgreSQL**, mídia em **disco local**. A narração por
IA usa o **Google Gemini** (plano gratuito; feature 006). Especificação, plano e contratos em
`specs/001-portfolio-backend/` e `specs/006-gemini-narration-integration/`.

**Integração com o frontend**: `frontend/BACKEND_INTEGRATION.md` (guia completo) e
`frontend/openapi.json` (exportado do código).

## Pré-requisitos

| Item | Versão confirmada (2026-11-28) |
|------|--------------------------------|
| Python | 3.13.6 |
| FFmpeg / ffprobe (no PATH) | 9.0.2 (build *full*: libx264, libwebp, libmp3lame) |
| Docker (só para o banco de testes) | Docker Desktop com `postgres:17` |
| Piper TTS (opcional) | não instalado — `TTS_PROVIDER=none` |

## Instalação

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt -r requirements-dev.txt
copy .env.example .env   # e preencha (ver tabela abaixo)
```

## Variáveis de ambiente (`backend/.env`, nunca versionado)

| Variável | Obrigatória | Uso |
|----------|-------------|-----|
| `DATABASE_URL` | sim | Role `nocturne_api` pelo Session Pooler do Supabase (porta 5432, `sslmode=require`) |
| `MIGRATION_DATABASE_URL` | para migrações e `create_user.py` | Role com DDL e `INSERT` em `private.users`. Nunca usada pela aplicação |
| `TEST_DATABASE_URL` | para testes | Banco descartável. A suíte aborta se for igual a `DATABASE_URL` |
| `JWT_SECRET_KEY`, `MEDIA_SIGNING_KEY` | sim | ≥ 32 bytes cada: `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | não (120) | Validade do JWT (sem refresh) |
| `MEDIA_URL_TTL_MINUTES` | não (120) | Validade das URLs assinadas de mídia de rascunho |
| `CORS_ORIGINS` | não | Lista separada por vírgula, sem `*` |
| `LOGIN_MAX_ATTEMPTS`, `LOGIN_LOCKOUT_MINUTES` | não (5, 15) | Bloqueio de login |
| `STORAGE_ROOT` | sim | Pasta da mídia (padrão do projeto: `D:/portifolio/video`) |
| `MAX_VIDEO_SIZE_MB`, `MAX_VIDEO_DURATION_SECONDS` | não (500, 600) | Limites do upload (MP4/H.264) |
| `FFMPEG_BIN`, `FFPROBE_BIN` | não | Caminhos do FFmpeg |
| `AI_PROVIDER` | não (`gemini`) | Único valor aceito: `gemini` |
| `AI_JOB_TIMEOUT_SECONDS`, `AI_DAILY_LIMIT` | não (900, 20) | Timeout de cada geração e limite diário |
| `GEMINI_API_KEY` (ou `GOOGLE_API_STUDIO`) | para gerar | Chave do Google AI Studio. Só no `.env`; nunca em log, resposta ou arquivo versionado |
| `GEMINI_MODEL` | não (`gemini-3.5-flash-lite`) | Só modelos Flash-Lite gratuitos da lista permitida; outro valor impede a API de subir |
| `GEMINI_TIMEOUT_SECONDS`, `GEMINI_POLL_INTERVAL_SECONDS` | não (300, 5) | Espera pelo processamento remoto do vídeo |
| `GEMINI_FREE_TIER_CONFIRMED`, `GEMINI_VIDEO_UPLOAD_AUTHORIZED` | para gerar (`true`) | As duas confirmações do proprietário (ver "Narração por IA") |
| `TTS_PROVIDER`, `TTS_BIN`, `TTS_VOICE_MODEL` | não (`none`) | Voz Piper, só para narrações antigas em Markdown |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | não | Já existem no `.env`; o backend as **ignora** |

## Banco: verificação, baseline e migração

1. Rode a verificação **somente leitura** do `specs/001-portfolio-backend/quickstart.md` §3 e confira
   com o `data-model.md`.
2. Marque o baseline **sem DDL** e aplique a migração das 11 colunas:

```powershell
alembic -x db_url=<MIGRATION_DATABASE_URL> stamp 0001_baseline
alembic -x db_url=<MIGRATION_DATABASE_URL> upgrade 0002_job_control
```

A `0002` só faz `ADD COLUMN IF NOT EXISTS`, cria os `CHECK` e o índice; o `downgrade` nunca remove tabelas.
As `0004_experiences` e `0005_certifications` criam a trajetória e as certificações (specs/007, quickstart): faça
backup, pare o backend e rode `alembic upgrade head`.

Aplique também o DDL de segurança do `data-model.md` §4 (role `nocturne_api`, RLS, policies).

## Criar o proprietário

```powershell
python scripts/create_user.py
```

Pede usuário e senha (≥ 12 caracteres, sem eco, duas vezes). Usa `MIGRATION_DATABASE_URL`. Não existe
rota de cadastro.

## Executar

```powershell
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

- **1 worker** sempre: rate limit, limite diário e a fila de jobs vivem em memória.
- Evite `--reload` durante gerações de IA: o reload reinicia o processo, e o job vira `INTERRUPTED`.
- Documentação interativa: `http://127.0.0.1:8000/docs` (botão **Authorize** com o token do login).
- `GET /health` (processo) e `GET /health?deep=1` com token (banco, storage, IA, TTS).

## Testes

```powershell
docker run -d --name nocturne-test-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=nocturne_test -p 55432:5432 postgres:17
pytest                                        # suíte padrão (Gemini e TTS falsos, sem rede)
pytest tests/live -m gemini_live -s           # chamada real ao Gemini (manual; usa a cota gratuita)
python scripts/narration_ab.py --help         # comparação A/B com e sem direcionamento (manual)
python -m scripts.narration_compare --help    # feature 008: prompt gemini-v2, 3 condições às cegas (manual)
```

O banco de testes padrão é `postgresql+psycopg://postgres:postgres@localhost:55432/nocturne_test`
(sobrescreva com `TEST_DATABASE_URL`). O storage dos testes é temporário.

Resultado em 2026-11-28: ver a seção "Validação" no fim deste arquivo.

## Narração por IA (Google Gemini)

- O vídeo é enviado à Files API do Gemini, o modelo devolve um roteiro em trechos (`início → fim → texto`)
  em pt-BR, o backend valida e salva como **narração em revisão**. O arquivo remoto é apagado ao final.
- Só modelos **Flash-Lite gratuitos** (`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`,
  `gemini-2.5-flash-lite`). Se o modelo configurado não estiver disponível, troca **uma vez** para o
  próximo da lista; nunca usa modelo pago, OpenRouter nem Ollama.
- **As duas confirmações** (`GEMINI_FREE_TIER_CONFIRMED=true` e `GEMINI_VIDEO_UPLOAD_AUTHORIZED=true`)
  são obrigatórias: sem elas, `POST /narration` responde `503 AI_NOT_CONFIGURED` sem chamar o Google.
- **Privacidade do plano gratuito**: o Google pode usar o conteúdo enviado para melhorar os produtos.
  Só envie vídeos que podem ser vistos por terceiros.
- O visitante nunca dispara o Gemini: ele vê só a narração **aprovada** pelo proprietário.
- O Ollama não é mais usado. O código antigo está arquivado em
  `specs/006-gemini-narration-integration/archive/ollama/` (inclui o `spike_ai.py` da feature 001).
- Implantação e rollback: `specs/006-gemini-narration-integration/deployment.md`.

## Backup e restauração (procedimento manual — sem automação na V1)

**Backup**

1. **Banco**: use os backups do plano contratado do Supabase (painel → Database → Backups). Para uma
   cópia sob seu controle, exporte manualmente os dois schemas com o role de migração:
   ```powershell
   $env:PGPASSWORD = "<senha>"   # nunca coloque a senha na linha de comando nem no histórico
   pg_dump --schema=public --schema=private --table=public.projects --table=private.users `
     --format=custom --file=D:\backups\nocturne-AAAAMMDD.dump "<host/porta/usuario/banco do role de migração>"
   ```
2. **Mídia**: copie a pasta inteira, preservando `projects/{uuid}/` (os nomes são os UUIDs do banco):
   ```powershell
   robocopy D:\portifolio\video D:\backups\video-AAAAMMDD /MIR /XD temp
   ```
3. Guarde o dump e a cópia da mídia **juntos e com a mesma data**, fora do Git e em local protegido.
   O `.env` e os dumps contêm dados sensíveis: não os envie por canais abertos.

**Restauração**

1. Pare o backend.
2. Restaure o banco (`pg_restore --clean --if-exists` com o role de migração, ou restauração pelo painel
   do Supabase) e depois os arquivos (`robocopy D:\backups\video-AAAAMMDD D:\portifolio\video /MIR`).
3. **Valide a consistência** banco ↔ storage: todo `video_path`, `thumbnail_path` e `narration_path`
   precisa existir em disco, e não pode haver pasta em `projects/` cujo UUID não exista no banco
   (o boot do backend remove pastas órfãs automaticamente; revise antes de subir).
4. Suba o backend e confira `GET /health?deep=1` e alguns vídeos no navegador.

**Teste de restauração** (recomendado a cada mudança de procedimento): restaure o último backup num
banco descartável (Docker `postgres:17`) e numa pasta temporária, aponte um backend de teste para eles e
confira a listagem pública e a reprodução de 1 vídeo.

## Limitações conhecidas (V1)

- Rate limit de login e limite diário de IA em memória: zeram quando o processo reinicia.
- JWT sem revogação antecipada (validade de 120 min; desativar o usuário bloqueia na hora).
- Upload sem retomada (repita o envio se falhar); só MP4/H.264, até 500 MB e 600 s.
- Jobs de IA interrompidos por reinício viram `failed/INTERRUPTED` e precisam ser pedidos de novo.
- Timeout de IA: o resultado de um job que passou de 1200 s é descartado (a thread não é interrompida).

## Validação (2026-11-28)

- `pytest`: **191 passaram** (suíte padrão, IA e TTS falsos, banco Docker `postgres:17`).
- `pytest -m ai_local`: **1 passou** com `qwen3-vl:4b-instruct` no Ollama com Vulkan (histórico; o
  teste e o Ollama foram removidos na feature 006).
- Latência local: p95 de 13,3 ms em `GET /projects` e 10,5 ms em `GET /projects/{id}` (sem a rede do
  Supabase). Detalhes em `specs/001-portfolio-backend/quickstart.md` §7.
- Spike de IA: `specs/001-portfolio-backend/research.md` §8.4.
