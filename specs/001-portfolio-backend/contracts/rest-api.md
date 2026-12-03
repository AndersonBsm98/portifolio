# Contrato REST: Backend Nocturne V1

**Feature**: `001-portfolio-backend` | **Date**: 2026-11-27 (revisado após o `/speckit-analyze`) |
**Data model**: [../data-model.md](../data-model.md) | **Constituição**: v2.0.0

O OpenAPI/Swagger gerado pelo FastAPI (`/docs`, `/openapi.json`) **MUST** corresponder a este
documento. Divergências são defeito do código ou exigem emenda deste contrato.

## 1. Convenções

- Base: `http://localhost:8000`. Todas as rotas ficam na raiz, sem prefixo `/api` (P-10 aprovada).
- JSON em UTF-8. Datas em ISO 8601 UTC (`2026-11-27T22:40:00Z`). IDs são UUID v4.
- Rotas privadas: cabeçalho `Authorization: Bearer <jwt>`. Token ausente, inválido, expirado ou de
  usuário inativo → **401** com `WWW-Authenticate: Bearer`.
- Rotas sob `/projects` com `{id}` validam o UUID: um formato inválido responde **404**, e não 422,
  para não revelar a estrutura.
- A ordem de declaração das rotas é obrigatória: `GET /projects/drafts` **antes** de
  `GET /projects/{id}`.

### 1.1 Envelope de erro (todas as respostas 4xx/5xx)

```json
{
  "error": {
    "code": "PROJECT_NOT_FOUND",
    "message": "Projeto não encontrado.",
    "details": [ { "field": "title", "issue": "obrigatório" } ]
  }
}
```

- `code`: constante estável (lista no §6). `message`: texto em pt-BR para o usuário. `details`: opcional.
- Os 422 do Pydantic são convertidos para esse envelope com `code = "VALIDATION_ERROR"`.
- O 500 responde sempre `{"error":{"code":"INTERNAL_ERROR","message":"Erro inesperado."}}`, sem stack
  trace. O detalhe vai só para o log, com um `request_id` também devolvido no cabeçalho `X-Request-ID`.

## 2. Schemas

### 2.1 `ProjectPublic`: resposta para visitantes

```json
{
  "id": "6f1c…",
  "icon": "parking",
  "title": "Midas Park",
  "description": "Ocupação de estacionamentos em tempo real.",
  "technologies": ["Airflow", "Postgres", "Python", "Metabase"],
  "technical_spec": "## Arquitetura\n…",
  "duration_seconds": 167,
  "video_url": "/media/projects/6f1c…/video?v=1764283200",
  "thumbnail_url": "/media/projects/6f1c…/thumbnail?v=1764283200",
  "narration": {
    "text": "## Visão geral\n…",
    "audio_url": "/media/projects/6f1c…/audio?v=1764283200"
  },
  "published_at": "2026-11-27T22:40:00Z"
}
```

- `narration` é `null` quando não há `narration_text`. `audio_url` é `null` quando
  `audio_status ≠ completed`.
- **Nunca** contém `ai_context`, `status`, `upload_status`, `narration_status`, `audio_status`,
  `*_error`, `*_path`, `created_at` nem `video` (nome e tamanho do arquivo).

### 2.2 `ProjectPrivate`: resposta para o proprietário

O mesmo conteúdo de `ProjectPublic`, mais **todos os estados de gerenciamento**:

```json
{
  "status": "draft",
  "upload_status": "ready",
  "ai_context": "Destacar a modelagem dimensional e os alertas…",
  "video": { "url": "/media/projects/…/video?exp=…&sig=…", "size_bytes": 192937984, "original_filename": "midas-park-demo.mp4" },
  "narration_status": "completed",
  "narration_error": null,
  "narration_generated_at": "2026-11-27T22:50:00Z",
  "audio_status": "outdated",
  "audio_error": null,
  "created_at": "2026-11-27T22:30:00Z",
  "updated_at": "2026-11-27T22:55:00Z"
}
```

- Em rascunho, as URLs de mídia são **assinadas** (`exp`, `sig`) e valem `MEDIA_URL_TTL_MINUTES`
  (padrão 120).
- `narration` aparece mesmo vazia, como `{ "text": null, "audio_url": null }`. `video` é `null`
  quando `upload_status` é `empty` ou `failed`.

### 2.3 `ProjectCreate` (POST) / `ProjectUpdate` (PATCH)

Os limites seguem a **D-13**. Um rascunho é sempre salvo se o `title` for válido. Os mínimos para
**publicar** são checados só em `POST /publish` ([data-model §3.1](../data-model.md#31-publicação-status)).

| Campo | Create | Update | Validação (rascunho) | Exigência extra para publicar |
|-------|--------|--------|----------------------|-------------------------------|
| `title` | **obrigatório** | opcional | string de **3–80** caracteres, trim | — |
| `description` | opcional (`""`) | opcional | string de **0–280** caracteres | **1–280** |
| `technologies` | opcional (`[]`) | opcional | lista de **0–8** strings de 1–40 caracteres, deduplicada sem diferenciar maiúsculas | **1–8** itens |
| `icon` | opcional (`"layers"`) | opcional | um de `layers`, `network`, `bar`, `database`, `cloud`, `code`, `parking`, `book`, `rocket`, `film`. Nunca HTML ou SVG | — |
| `ai_context` | opcional | opcional | até 5000 caracteres | — |
| `technical_spec` | opcional | opcional | Markdown de até 50000 caracteres, **sem HTML bruto**, links só `http(s)` | — |
| `narration_text` | — (proibido) | opcional | Markdown de até **12000** caracteres (`NARRATION_TEXT_MAX_CHARS`), mesmas regras. Altera `audio_status` para `outdated` quando havia áudio | não vazio (P-08) |

- Campos desconhecidos → 422 (`extra="forbid"`). O PATCH aceita `null` só em `ai_context`,
  `technical_spec` e `narration_text` (para limpar).
- `status`, `upload_status`, `*_path`, `*_status` e `duration_seconds` **não** podem ser escritos
  pelo cliente.
- O PATCH só valida os campos enviados. Um valor antigo fora do limite **não é truncado**: ele
  continua legível e bloqueia a publicação até ser corrigido.

### 2.4 Outros

```json
// LoginRequest
{ "username": "anderson", "password": "••••••••••••" }
// TokenResponse
{ "access_token": "<jwt>", "token_type": "bearer", "expires_in": 7200 }
// JobAccepted (202)
{ "project_id": "…", "job": "narration", "status": "processing", "status_url": "/projects/…/narration" }
// NarrationState
{ "project_id": "…", "narration_status": "processing", "narration_error": null,
  "narration_started_at": "…", "narration_generated_at": null, "prompt_version": "v1",
  "text": null, "audio_status": "none", "audio_error": null, "audio_url": null }
```

### 2.5 Estados → badges (Constituição VI)

Os badges **não** são persistidos nem enviados como texto: o frontend os deriva dos estados com uma
regra única.

**Proprietário** (`ProjectPrivate`): até **2 badges ao mesmo tempo**.

1. **Badge de publicação**, sempre presente: `status = draft` → **Rascunho**;
   `status = published` → **Publicado**.
2. **Badge de processamento**, no máximo um, escolhido pela precedência abaixo (o primeiro que se
   aplicar):

   | Ordem | Condição | Badge |
   |-------|----------|-------|
   | 1 | `upload_status = uploading` | Processando |
   | 2 | `narration_status = processing` | Gerando |
   | 3 | `upload_status = failed` | Falha no upload |
   | 4 | `narration_status = failed` | Falha na narração |
   | 5 | `narration_status = completed` | Narração pronta |
   | 6 | `upload_status = ready` | Vídeo pronto |
   | — | `upload_status = empty` e `narration_status = pending` | (nenhum) |

   Processos em andamento vêm antes das falhas, e as falhas antes dos estados de sucesso.
   `audio_status` não gera badge; o painel de narração mostra o estado do áudio.

**Visitante** (`ProjectPublic`): só existem projetos publicados, e nenhum estado interno é exposto.
O frontend mostra **Narração pronta** quando `narration` não é `null`, e **Publicado** caso
contrário.

## 3. Endpoints do briefing

| # | Método | Rota | Acesso | Sucesso | Erros principais |
|---|--------|------|--------|---------|------------------|
| 1 | POST | `/auth/login` | Público | 200 `TokenResponse` | 401 `INVALID_CREDENTIALS`, 429 `TOO_MANY_ATTEMPTS` (+`Retry-After`), 422 |
| 2 | GET | `/projects` | Público | 200 `ProjectPublic[]` (só `published`, por `published_at DESC`) | — |
| 3 | GET | `/projects/drafts` | Privado | 200 `ProjectPrivate[]` (só `draft`, por `updated_at DESC`) | 401 |
| 4 | GET | `/projects/{id}` | Condicional | 200 `ProjectPublic` (sem token, se publicado) ou `ProjectPrivate` (com token válido) | 404 `PROJECT_NOT_FOUND` (inexistente **ou** rascunho sem token) |
| 5 | POST | `/projects` | Privado | 201 `ProjectPrivate` + `Location` | 401, 422 |
| 6 | POST | `/projects/{id}/video` | Privado | 200 `ProjectPrivate` | 401, 404, 409 `UPLOAD_IN_PROGRESS` / `JOB_IN_PROGRESS`, 413 `VIDEO_TOO_LARGE`, 415 `UNSUPPORTED_MEDIA`, 422 `VIDEO_INVALID` / `VIDEO_TOO_LONG` |
| 7 | POST | `/projects/{id}/narration` | Privado | 202 `JobAccepted` + `Location` | 401, 404, 409 `NARRATION_IN_PROGRESS` / `NARRATION_EXISTS` / `PROJECT_PUBLISHED` / `JOB_IN_PROGRESS`, 422 `VIDEO_REQUIRED`, 429 `AI_DAILY_LIMIT`, 503 `AI_UNAVAILABLE` |
| 8 | GET | `/projects/{id}/narration` | Privado | 200 `NarrationState` | 401, 404 |
| 9 | POST | `/projects/{id}/narration/audio` | Privado | 202 `JobAccepted` (`job: "audio"`) | 401, 404, 409 `AUDIO_IN_PROGRESS` / `NARRATION_IN_PROGRESS`, 422 `NARRATION_TEXT_REQUIRED`, 429, 503 `TTS_UNAVAILABLE` |
| 10 | PATCH | `/projects/{id}` | Privado | 200 `ProjectPrivate` | 401, 404, 409 `NARRATION_IN_PROGRESS` (se tentar editar `narration_text` durante a geração), 422 |
| 11 | POST | `/projects/{id}/publish` | Privado | 200 `ProjectPrivate` (`status: published`, `published_at` preenchido) | 401, 404, 409 `ALREADY_PUBLISHED` / `JOB_IN_PROGRESS`, 422 `PUBLISH_VALIDATION_FAILED` (`details` lista os itens) |
| 12 | DELETE | `/projects/{id}` | Privado | 204 | 401, 404, 409 `JOB_IN_PROGRESS` / `UPLOAD_IN_PROGRESS` |

### Detalhes por rota

**1. `POST /auth/login`**
- O identificador é o **username** (D-01). E-mail não é usado para login.
- Usuário inexistente, inativo ou senha errada recebem a mesma resposta e no mesmo tempo:
  401 `INVALID_CREDENTIALS` com `message = "Usuário ou senha inválidos."`.
- Limites: 5 falhas por username e 20 por IP em 15 min. Ao bater o limite, 429 por 15 min.
- O log registra `login_success` ou `login_failure` com o username mascarado (`an***`) e o IP. Nunca
  registra a senha nem o token.

**4. `GET /projects/{id}`**
- Com um Bearer **inválido** a resposta é 401, e não o modo público. Isso evita que o proprietário
  pense estar vendo a versão privada.

**5. `POST /projects`**
- Cria em `draft` com `upload_status='empty'`, `narration_status='pending'`, `audio_status='none'`
  e `icon='layers'` quando o ícone não é informado. Os arquivos ainda não existem, e a pasta é
  criada no upload do vídeo.

**6. `POST /projects/{id}/video`** (`multipart/form-data`, campo `file`)
- **Limites**: arquivo ≤ `MAX_VIDEO_SIZE_MB` (padrão 500 MB), duração ≤
  `MAX_VIDEO_DURATION_SECONDS` (padrão 600 s), só MP4 com vídeo **H.264** (P-14). Outro codec → 422
  `VIDEO_INVALID` com `issue: "codec"`.
- **Corpo da requisição**: aceito até `MAX_VIDEO_SIZE_MB` + **1 MiB** de margem do multipart
  (`MULTIPART_MARGIN_BYTES = 1048576`).
  - Se o `Content-Length` existir e passar disso, a resposta é 413 antes da leitura.
  - O `Content-Length` **não é confiável**: durante a leitura, os bytes do corpo e os bytes do
    arquivo são contados separadamente, e a requisição é interrompida com 413 ao passar de
    qualquer um dos dois limites. O arquivo parcial é removido.
- **Pré-checagem**: extensão `.mp4` e `Content-Type` `video/mp4` (senão 415). Tudo é revalidado
  pelo conteúdo (assinatura `ftyp` e ffprobe).
- **Estados**: claim atômico de `upload_status → uploading`. Se já houver envio em andamento →
  409 `UPLOAD_IN_PROGRESS`; se houver geração de texto ou áudio → 409 `JOB_IN_PROGRESS`.
  - Sucesso → `ready`.
  - Falha → `ready` se já havia um vídeo válido (que continua valendo), senão → `failed`.
  - Um envio que falhou pode ser **repetido** imediatamente com um novo `POST`.
- **Processo**: streaming para `temp/`, ffprobe, faststart (quando preciso), capa e `os.replace`.
  Só então são gravados `video_path`, `thumbnail_path`, `duration_seconds`, `video_size_bytes`,
  `video_original_filename` e `upload_status='ready'`.
- Substitui o vídeo anterior, mas **não** apaga `narration_text` (D-06).
- Projeto publicado: a troca é permitida e passa a valer na hora (P-11).

**7. `POST /projects/{id}/narration`**: corpo opcional `{ "overwrite": false }`.

Ordem das checagens. As que **não alteram estado** vêm primeiro, e o claim só acontece no fim:

1. projeto existe (404);
2. não está `published` (409 `PROJECT_PUBLISHED`);
3. `upload_status = 'ready'` (422 `VIDEO_REQUIRED`);
4. `narration_text` vazio **ou** `overwrite=true` (409 `NARRATION_EXISTS`);
5. limite diário (429 `AI_DAILY_LIMIT`);
6. **claim atômico**: `narration_status → processing` só se não houver texto, áudio ou upload em
   andamento (409 `NARRATION_IN_PROGRESS` ou `JOB_IN_PROGRESS`);
7. Ollama acessível (*health check* rápido). Se falhar, o claim é **revertido** para o estado
   anterior e a resposta é 503 `AI_UNAVAILABLE`.

O resultado só é gravado em `narration_text` quando o job termina com sucesso. Uma falha ou um
timeout **não** apaga o texto anterior.

**8. `GET /projects/{id}/narration`**
- Endpoint de *polling*. O frontend consulta a cada 3 s enquanto houver algo em `processing`.
- Esta rota aplica o **watchdog**: um job com mais de `AI_JOB_TIMEOUT_SECONDS` (**1200 s**) vira
  `failed` com `narration_error = "TIMEOUT"` e pode ser pedido de novo. O resultado de um job
  expirado que termine depois é **descartado**.
- O timeout é um limite máximo. A meta de desempenho (≤ 15 min para um vídeo de 10 min) é outra
  coisa (research §6).

**9. `POST /projects/{id}/narration/audio`**
- Usa o `narration_text` atual. Remove o Markdown e a seção "Pontos a confirmar" e gera
  `narration.mp3`.
- Pode ser chamado em projeto publicado: o áudio novo substitui o anterior só quando fica pronto, e
  enquanto isso o público vê `audio_url=null` se o estado for `outdated`.

**11. `POST /projects/{id}/publish`**
- Pré-condições em [data-model §3.1](../data-model.md#31-publicação-status): título 3–80,
  descrição 1–280, tecnologias 1–8, ícone válido, `upload_status = 'ready'`, narração não vazia e
  nada em processamento.
- Um "Pontos a confirmar" ainda preenchido gera `warnings: ["NARRATION_HAS_OPEN_POINTS"]` na
  resposta, sem bloquear (P-09 aprovada).

**12. `DELETE /projects/{id}`**
- Remove o registro e a pasta (ordem e falhas em [data-model §5](../data-model.md#5-storage-arquivos-físicos)).
- É irreversível, e o frontend precisa pedir confirmação.

## 4. Endpoints adicionais (aprovados em P-04)

Não estavam na lista da seção 8 do briefing. Foram incluídos por necessidade técnica e
**aprovados pelo proprietário em 2026-11-27**.

| Método | Rota | Acesso | Por que é necessário |
|--------|------|--------|----------------------|
| GET | `/media/projects/{id}/{kind}` (`kind` ∈ `video`, `audio`, `thumbnail`) | Público se publicado; **assinatura** (`exp`, `sig`) se rascunho | Entrega a mídia com **HTTP Range** (206). `<video>`/`<audio>`/`<img>` não enviam Bearer ([research §5](../research.md#5-mídia-privada-no-video-urls-assinadas)). Respostas: 200, 206, 404, 416 |
| GET | `/auth/me` | Privado | O frontend confirma, ao recarregar, se o token guardado ainda vale e qual nome exibir (spec FR-016). Retorna `{ "id", "username", "expires_at" }` |
| POST | `/projects/{id}/unpublish` | Privado | Volta para `draft`, o que permite regerar a narração sem expor texto não revisado |
| GET | `/health` | Público | Diz se o processo está de pé: `{ "status": "ok" }`. Com `?deep=1` e token, mostra também banco, storage, Ollama e TTS. Usado no quickstart |

## 5. Matriz de autorização

| Recurso | Visitante | Proprietário |
|---------|-----------|--------------|
| Projeto `published` (dados públicos) | ✅ leitura | ✅ leitura + escrita |
| Projeto `draft` | ❌ 404 | ✅ |
| `ai_context`, estados, erros, dados do arquivo | ❌ nunca | ✅ |
| Mídia de `published` | ✅ | ✅ |
| Mídia de `draft` | ❌ 404 sem assinatura válida | ✅ via URL assinada |
| Qualquer escrita | ❌ 401 | ✅ |

Esconder os botões no frontend é só experiência de uso. **Toda** regra acima é aplicada no backend
(Constituição VII) e coberta por testes ([quickstart §6](../quickstart.md#6-testes-automatizados)).

## 6. Códigos de erro

`VALIDATION_ERROR`, `INVALID_CREDENTIALS`, `TOO_MANY_ATTEMPTS`, `UNAUTHORIZED`,
`PROJECT_NOT_FOUND`, `ALREADY_PUBLISHED`, `PROJECT_PUBLISHED`, `PUBLISH_VALIDATION_FAILED`,
`JOB_IN_PROGRESS`, `UPLOAD_IN_PROGRESS`, `NARRATION_IN_PROGRESS`, `NARRATION_EXISTS`,
`NARRATION_TEXT_REQUIRED`, `AUDIO_IN_PROGRESS`, `VIDEO_REQUIRED`, `VIDEO_TOO_LARGE`,
`VIDEO_TOO_LONG`, `VIDEO_INVALID`, `UNSUPPORTED_MEDIA`, `RANGE_NOT_SATISFIABLE`, `AI_DAILY_LIMIT`,
`AI_UNAVAILABLE`, `TTS_UNAVAILABLE`, `INTERNAL_ERROR`.

Valores de `narration_error`/`audio_error`: `TIMEOUT`, `INTERRUPTED`, `AI_UNAVAILABLE`,
`INVALID_OUTPUT`, `VIDEO_UNREADABLE`, `TTS_FAILED`.
