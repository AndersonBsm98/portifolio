# Implantação — Feature 006 (narração com o Google Gemini)

**Ambiente atual**: o computador Windows do proprietário. O backend roda com `uvicorn` e 1 worker, os
vídeos ficam em `D:\portifolio\video` e o banco é o Supabase. A **hospedagem definitiva ainda não foi
escolhida**: a decisão é do proprietário (research R16). Este guia não supõe que caminhos do Windows
existam em outro servidor.

## 1. Pré-requisitos

| Item | Como conferir |
|------|---------------|
| Python e dependências | `.\.venv\Scripts\python -m pip install -r requirements.txt` (inclui `google-genai>=3.6,<4`) |
| `ffmpeg` e `ffprobe` no PATH, ou em `FFMPEG_BIN`/`FFPROBE_BIN` | `ffprobe -version` |
| Saída HTTPS para `generativelanguage.googleapis.com` (porta 443) | o `pytest tests/live -m gemini_live -s` passa |
| Variáveis no `backend/.env` (nunca versionado) | `GEMINI_API_KEY` (ou `GOOGLE_API_STUDIO`), `GEMINI_MODEL` (um Flash-Lite gratuito), `GEMINI_FREE_TIER_CONFIRMED=true` e `GEMINI_VIDEO_UPLOAD_AUTHORIZED=true` |
| Migração `0003_gemini_narration` | `alembic upgrade head` com `MIGRATION_DATABASE_URL`. Ela é aditiva: só cria colunas novas e mantém `narration_text` |
| 1 worker | `uvicorn app.main:app --workers 1`. A fila de jobs fica em memória, no próprio processo |

Recomendação, sem alteração feita: definir `GEMINI_MODEL=gemini-3.5-flash-lite`. Na execução real
(`validation/live-run.md`), o `gemini-2.5-flash-lite` não estava disponível para a chave, e o backend trocou
uma vez para o 3.5. O log `gemini_model_switched` registra essa troca.

As variáveis antigas do Ollama (`AI_MODEL`, `AI_BASE_URL`, `AI_MAX_FRAMES`, `AI_TARGET_OUTPUT_CHARS`,
`AI_NUM_CTX`) são **ignoradas**. O proprietário pode apagá-las do `.env` quando quiser.

## 2. Servidor externo (quando houver)

- [ ] `STORAGE_ROOT` aponta para uma pasta que **existe no servidor**, com os vídeos copiados mantendo a
      mesma estrutura `projects/<id>/…`. Nenhum caminho `D:\…` deve aparecer na configuração.
- [ ] `ffmpeg` e `ffprobe` estão instalados no servidor.
- [ ] O processo roda com **um único worker**. Mais de um worker duplicaria a fila e o limite diário.
- [ ] O servidor tem saída HTTPS para `generativelanguage.googleapis.com`.
- [ ] O `.env` do servidor é criado manualmente. A chave **não** vai para o repositório, para imagens Docker nem para logs de CI.
- [ ] `CORS_ORIGINS` contém a origem real do frontend.
- [ ] Sem Redis, Celery, Kafka ou RabbitMQ: nada disso é necessário.

## 3. Verificação depois da implantação

1. `GET /health?deep=1`, com token do proprietário: `checks.database = "ok"`, `checks.storage = "ok"` e `checks.ai = "ok"`. Se vier
   `not_configured`, falta a chave ou uma das duas confirmações.
2. No estúdio, gere a narração de um projeto de teste. O painel passa pelas etapas e termina em
   "Em revisão", e o log mostra `narration_completed … remote_deleted=True`.
3. Aprove a narração e abra a página pública numa janela anônima. O texto aparece, "Ouvir narração"
   começa desligado e o log **não** mostra `narration_started` por causa da visita.
4. Rode a varredura de segredo: `rg -n "AIza[0-9A-Za-z_-]{20,}" <raiz> --glob "!backend/.env" --glob "!**/node_modules/**"`.
   O resultado esperado é zero ocorrências.

## 4. Rollback

1. Pare o backend.
2. Restaure o código anterior: os arquivos de `specs/006-gemini-narration-integration/archive/ollama/`
   (`backend/app/integrations/ai/*`, `backend/tests/*` e `backend/scripts/spike_ai.py`) ou o backup completo
   `D:\portifolio\_backup\pre-006-2026-12-02.zip`, feito antes da implementação.
3. Desfaça a migração: `alembic downgrade 0002_job_control`. Isso remove só as colunas novas da 006, e as narrações
   antigas continuam intactas em `narration_text`. **Atenção**: as narrações segmentadas aprovadas
   depois da 006 se perdem no downgrade.
4. Volte o `.env` para o provedor antigo (`AI_PROVIDER=local`, `AI_MODEL`, `AI_BASE_URL`…), que o código
   restaurado volta a aceitar.
5. Suba o backend e confira `/health?deep=1`.
