# Quickstart: execução e validação local (Backend Nocturne V1)

**Feature**: `001-portfolio-backend` | **Date**: 2026-11-27 | **Plan**: [plan.md](./plan.md)

> Guia **previsto**: o backend ainda não existe. Os comandos abaixo descrevem como a implementação
> deve ser executada e validada. Contratos em [contracts/rest-api.md](./contracts/rest-api.md) e
> regras em [data-model.md](./data-model.md).

## 1. Pré-requisitos

| Item | Versão | Verificação |
|------|--------|-------------|
| Python | 3.13 | `python --version` |
| FFmpeg + ffprobe no PATH | 7+ (há 9.0.2) | `ffmpeg -version` |
| Ollama | atual (há 0.40.18) | `ollama --version` |
| Modelo multimodal | definido no spike (§5) | `ollama list` |
| Piper + voz pt-BR | opcional | `piper --help` |
| Projeto Supabase com `public.projects` e `private.users` | — | §3 |
| Banco de testes isolado (Docker `postgres:17` ou projeto Supabase de teste) | — | §6 |

## 2. Configuração

1. `cd backend` → `python -m venv .venv` → `.venv\Scripts\activate` →
   `pip install -r requirements.txt -r requirements-dev.txt`.
2. Copie `.env.example` para `.env` e preencha:
   - `DATABASE_URL`: conexão do Session Pooler com o role `nocturne_api` e `sslmode=require`;
   - `JWT_SECRET_KEY` e `MEDIA_SIGNING_KEY`: gere cada uma com
     `python -c "import secrets; print(secrets.token_urlsafe(48))"`;
   - `STORAGE_ROOT=D:/portifolio/video`;
   - `CORS_ORIGINS=http://localhost:5173` (ou a origem do frontend);
   - `AI_MODEL`, escolhido no spike.
3. Confirme que `.env` e `video/` estão no `.gitignore` da raiz.

**Resultado esperado**: a aplicação **não sobe** e mostra uma mensagem clara se faltar
`DATABASE_URL`, `JWT_SECRET_KEY` (ou se ela tiver menos de 32 bytes) ou `MEDIA_SIGNING_KEY`, ou se
`STORAGE_ROOT` não puder ser gravado.

## 3. Verificar o schema real (somente leitura)

Antes de qualquer `alembic`, rode no SQL Editor do Supabase:

```sql
SELECT table_schema, table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE (table_schema, table_name) IN (('public','projects'), ('private','users'))
ORDER BY table_schema, table_name, ordinal_position;

SELECT schemaname, tablename, rowsecurity FROM pg_tables
WHERE (schemaname, tablename) IN (('public','projects'), ('private','users'));

SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
WHERE conrelid IN ('public.projects'::regclass, 'private.users'::regclass);
```

**Resultado esperado**: as colunas da [data-model §1–2.1](./data-model.md#1-privateusers) estão
presentes e `rowsecurity = true`. Registre qualquer diferença antes de seguir. Depois:

- `alembic stamp 0001_baseline`: marca a baseline **sem DDL**;
- `alembic upgrade 0002_job_control`: **só depois da aprovação da P-03**. O comando só adiciona
  colunas.

## 4. Subir e criar o proprietário

1. `python scripts/create_user.py` pede o username e a senha (2×, mínimo de 12 caracteres). A senha é
   lida sem eco.
2. `uvicorn app.main:app --host 127.0.0.1 --port 8000` (**1 worker**; evite `--reload` durante testes
   de IA).
3. `GET http://127.0.0.1:8000/health` responde `{"status":"ok"}`. A documentação fica em
   `http://127.0.0.1:8000/docs`.

### Roteiro de validação manual (em ordem)

| # | Ação | Resultado esperado |
|---|------|--------------------|
| 1 | `POST /auth/login` com senha errada 6× | 401 `INVALID_CREDENTIALS` com "Usuário ou senha inválidos." nas 5 primeiras (a mesma resposta para usuário inexistente) e **429** com `Retry-After` na 6ª |
| 2 | `POST /auth/login` correto (após o bloqueio ou com outro usuário) | 200 com `expires_in: 7200` |
| 3 | `POST /projects` sem token | 401 |
| 4 | `POST /projects` com token, enviando **só o título** | 201, `status: draft`, `upload_status: empty`, `narration_status: pending`, `icon: layers` |
| 5 | `GET /projects` sem token | O rascunho **não** aparece |
| 6 | `GET /projects/{id}` sem token | **404** |
| 7 | `POST /projects/{id}/video` com MP4/H.264 de 50 MB e 2 min | 200, `upload_status: ready`, `duration_seconds` ≈ 120, capa gerada, `video/projects/{id}/video.mp4` existe |
| 8 | Num **projeto novo**, enviar um `.mov` renomeado para `.mp4`, um MP4 em HEVC, um arquivo de 600 MB e um vídeo de 11 min | 415/422, 422 (`issue: codec`), 413 e 422 `VIDEO_TOO_LONG`. `upload_status: failed`, **nada** fica em `projects/{id}/` e `temp/` é limpo. Depois, um envio válido funciona (repetição) |
| 9 | Abrir `video.url` (assinada) do passo 7 no navegador e avançar o vídeo | Toca, permite *seek* e as respostas são **206** com `Content-Range` |
| 10 | Mesma URL sem `sig` | 404 |
| 11 | `POST /projects/{id}/narration` | **202**. Um 2º POST imediato → 409 `NARRATION_IN_PROGRESS` |
| 12 | `GET /projects/{id}/narration` a cada 3 s | `processing` → `completed`, com Markdown nas seções previstas |
| 13 | Reiniciar o Uvicorn **durante** uma geração | Depois do boot, o estado é `failed` com `INTERRUPTED`, e um novo POST funciona |
| 14 | `PATCH` editando `narration_text` | 200, texto salvo. `audio_status` vira `outdated` se havia áudio |
| 15 | `POST /projects/{id}/narration` de novo, sem `overwrite` | 409 `NARRATION_EXISTS` |
| 16 | `POST /projects/{id}/narration/audio` (se houver TTS) | 202 → `audio_status: completed`, e `narration.mp3` toca |
| 17 | `POST /projects/{id}/publish` | 200. O projeto aparece em `GET /projects` sem `ai_context` |
| 18 | `POST /projects/{id}/narration` no publicado | 409 `PROJECT_PUBLISHED` |
| 19 | `DELETE /projects/{id}` | 204. A pasta `video/projects/{id}/` deixa de existir |
| 20 | `GET /media/projects/../../.env/video` e variações | 404, nunca um arquivo fora de `STORAGE_ROOT` |
| 21 | Conferir os logs | Nenhuma senha, token ou `DATABASE_URL` aparece |
| 22 | `PATCH` com título de 81 caracteres, descrição de 281, 9 tecnologias ou `icon: "<svg>"` | 422 `VALIDATION_ERROR` com o campo em `details` |
| 23 | `POST /publish` num rascunho com descrição vazia ou sem tecnologias | 422 `PUBLISH_VALIDATION_FAILED` listando os itens; o rascunho continua salvo |
| 24 | Dois `POST /projects/{id}/video` simultâneos | Um segue e o outro recebe 409 `UPLOAD_IN_PROGRESS` |
| 25 | Com `AI_JOB_TIMEOUT_SECONDS` reduzido (ex.: 60), pedir uma geração lenta | O status vira `failed` com `TIMEOUT`; um resultado atrasado não sobrescreve nada; um novo POST é aceito |
| 26 | Reiniciar o Uvicorn **durante** um upload | Depois do boot, `upload_status` é `ready` (havia vídeo) ou `failed` (não havia) |

## 5. Spike de IA local

Isto é obrigatório antes de fechar `AI_MODEL` e o TTS. Os resultados entram no `research.md` §8.

1. `ollama ps` com o modelo carregado: anote quanto ficou na GPU e quanto na CPU. Se tudo estiver em
   CPU, teste o backend Vulkan do Ollama (variável de ambiente da versão instalada) e anote o
   resultado.
2. Para cada candidato do research §8.1, com 3 vídeos reais (1 curto, 1 de ~3 min, 1 de ~10 min),
   meça:
   - tempo total;
   - pico de RAM e VRAM;
   - afirmações corretas / total;
   - tecnologias inventadas (meta: 0);
   - naturalidade do pt-BR (nota de 1 a 5).
3. TTS: gere o mesmo texto de ~400 palavras com Piper (`faber`, `cadu`, `jeff`) e Kokoro. Avalie
   naturalidade, pronúncia de termos técnicos ("Airflow", "dbt", "PostgreSQL") e tempo.
4. Critério de aceite em research §8.1. Se nenhum modelo passar, registre isso e reavalie a P-12
   (API externa).

## 6. Testes automatizados

- `pytest` exige `TEST_DATABASE_URL` diferente de `DATABASE_URL`, senão aborta.
- Storage em diretório temporário; IA e TTS com *fakes*. Os vídeos de teste são gerados com
  `ffmpeg -f lavfi -i testsrc` (o teste é pulado se não houver FFmpeg).
- `pytest -m "not ai_local"` roda a suíte padrão, sem modelos reais. `pytest -m ai_local` roda os
  testes manuais assistidos com o Ollama real.
- **Resultado esperado**: todos os cenários da seção 14 do briefing passam, incluindo token expirado
  (gerado com `exp` no passado), path traversal, 206 em Range e recuperação de job interrompido.

## 7. Medição de performance (tasks T092 e T093)

As metas abaixo são **objetivos a medir**, e não resultados comprovados. Os resultados só valem
depois de executados e registrados nesta seção.

| Meta | Como medir |
|------|------------|
| Início da reprodução < 3 s | Chrome DevTools (aba Network, sem cache, throttling "Fast 4G" e sem throttling), tempo do clique em play até o evento `playing`, com 3 vídeos (≈ 50 MB, ≈ 200 MB e ≈ 500 MB), 10 reproduções cada, registrando o p95 |
| p95 das leituras públicas < 300 ms | Script com HTTPX (ou `hey`, se já instalado) fazendo 500 requisições a `GET /projects` e a `GET /projects/{id}` com 10 projetos publicados, 1 worker Uvicorn, registrando p50, p95 e p99 |

Registre, para cada medição: hardware (CPU, RAM, GPU, disco), condições de rede (local ou
throttling, região do Supabase), tamanho dos vídeos, número de requisições, método, resultados e
limitações (por exemplo, a latência do Session Pooler entra na medição). Se uma meta não for
atingida, registre o resultado e uma medida proporcional ao problema (por exemplo, cache em memória
da lista pública, índice ou ajuste de faststart).

### Resultados — medição local de 2026-11-28 (T093 e lado servidor da T092)

| Medição | n | p50 | p95 | p99 | Meta |
|---------|---|-----|-----|-----|------|
| `GET /projects` (10 publicados, narração de ~3.600 caracteres cada) | 500 | 9,1 ms | **13,3 ms** | 20,9 ms | p95 < 300 ms ✅ |
| `GET /projects/{id}` | 500 | 8,6 ms | **10,5 ms** | 11,6 ms | p95 < 300 ms ✅ |
| TTFB de `Range: bytes=0-1048575` — vídeo de 50 MB | 30 | 13,3 ms | 14,7 ms | 44,8 ms | — |
| TTFB de `Range` — vídeo de 200 MB | 30 | 12,5 ms | 30,1 ms | 64,0 ms | — |
| TTFB de `Range` — vídeo de 500 MB | 30 | 14,1 ms | 23,3 ms | 29,8 ms | — |

- **Hardware**: Xeon E5-2640 (8 núcleos), 16 GB RAM, Windows 10; Uvicorn com 1 worker em
  `127.0.0.1`; cliente HTTPX no mesmo host.
- **Rede e banco**: local (loopback) e PostgreSQL 17 em Docker. **Não inclui** a latência do Session
  Pooler do Supabase, que precisa ser medida de novo quando a `DATABASE_URL` real existir.
- **Vídeos**: arquivos esparsos de 50/200/500 MB servidos pela rota `/media` (mede o servidor, não a
  decodificação).
- **Limitações**: a meta da T092 (play → evento `playing` < 3 s no navegador, com throttling "Fast 4G")
  **ainda não foi medida**; o TTFB acima é só a parte do servidor e indica folga grande.
- **Método**: script com HTTPX (`scratchpad/perf.py` da sessão), 20 requisições de aquecimento antes.
