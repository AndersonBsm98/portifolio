# Guia de integração com o backend Nocturne (para a IA do frontend)

> **Leia isto antes de escrever qualquer código que fale com a API.**
> Este guia descreve o backend **como ele foi implementado e testado** (`backend/`, 191 testes
> passando, banco Supabase migrado para `0002_job_control` em 2026-11-28).
>
> Fontes de verdade, em ordem: (1) o backend em execução / `frontend/openapi.json` (exportado do
> código), (2) `specs/001-portfolio-backend/contracts/rest-api.md`, (3) este guia. Em conflito,
> vale o contrato do backend; registre a divergência em `specs/002-portfolio-frontend/research.md §15`
> e **não altere o backend nem o contrato** pelo frontend.

---

## 1. Visão geral em 30 segundos

- API REST JSON em **`VITE_API_BASE_URL`** (dev: `http://localhost:8000`). Sem prefixo `/api`.
- **Visitante** (sem token): lê só projetos **publicados** e a mídia deles.
- **Proprietário** (com token): estúdio dentro da aba Projetos — cria rascunho, envia vídeo, pede a
  apresentação técnica por IA, revisa, gera áudio (opcional), publica, despublica e exclui.
- Autenticação: `POST /auth/login` com **username** (não e-mail) e senha → **JWT Bearer de 120 min,
  sem refresh**.
- Geração de IA é **assíncrona**: `202 Accepted` + **polling a cada 3 s** em `GET /projects/{id}/narration`.
- Mídia (`video`, `thumbnail`, `audio`) vem como **URL relativa** pronta para `<video>/<img>/<audio>`.
  Rascunhos usam **URL assinada** que expira em 120 min.
- Todo erro vem no envelope `{ "error": { "code", "message", "details?" } }`. **Decida pelo `code`**.
- Perfil, experiência, habilidades, certificações, canais de contato e currículo **não vêm do
  backend** na V1: são arquivos de conteúdo do frontend (`specs/002-portfolio-frontend/contracts/content-schema.md`).

---

## 2. Ambiente e execução local

| Item | Valor |
|------|-------|
| Backend | `cd backend; .venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8000` |
| Documentação interativa | `http://localhost:8000/docs` (botão **Authorize** aceita o token) |
| OpenAPI (para gerar tipos) | `frontend/openapi.json` (exportado do código em 2026-11-28) ou `GET /openapi.json` |
| Origem permitida no CORS | `http://localhost:5173` (padrão). **`http://127.0.0.1:5173` e `:4173` (preview) NÃO estão liberados** — para usá-los, o backend precisa de `CORS_ORIGINS=http://localhost:5173,http://localhost:4173` no `backend/.env` |
| Cabeçalhos expostos ao JS | `Location`, `X-Request-ID`, `Content-Range`, `Accept-Ranges` |
| Credenciais/cookies | **Não usados**. CORS sem credenciais; envie só `Authorization: Bearer …` |
| Proprietário | Criado fora da interface: `python scripts/create_user.py`. Não existe rota de cadastro |

`GET /health` → `{"status":"ok"}` (não é usado pela interface).

---

## 3. Autenticação e sessão

### 3.1 Login

```http
POST /auth/login
Content-Type: application/json

{ "username": "anderson", "password": "••••••••••••" }
```

```json
200 { "access_token": "<jwt>", "token_type": "bearer", "expires_in": 7200 }
```

| Situação | Resposta |
|----------|----------|
| Usuário inexistente, inativo ou senha errada | `401 INVALID_CREDENTIALS` — `message: "Usuário ou senha inválidos."` (sempre igual; não revele qual campo errou) |
| 5 falhas do mesmo usuário (ou 20 do mesmo IP) em 15 min | `429 TOO_MANY_ATTEMPTS` + cabeçalho **`Retry-After`** (segundos). Bloqueio de 15 min |
| `username` fora de `^[a-zA-Z0-9._-]{3,100}$` ou campo extra | `422 VALIDATION_ERROR` |

- O formulário do protótipo diz **"E-mail"**: na implementação o campo é **"Usuário"**
  (`autocomplete="username"`), decisão D-01 do backend.
- O token **expira em 120 min** (absoluto). Calcule `expiresAt = agora + expires_in` para avisar antes.

### 3.2 Validar a sessão ao abrir/recarregar a aba

```http
GET /auth/me
Authorization: Bearer <jwt>
```

```json
200 { "id": "uuid", "username": "anderson", "expires_at": "2026-11-28T06:30:08Z" }
```

`/auth/me` devolve **`username`**, não nome de exibição nem foto (GAP-04): nome e foto vêm do
conteúdo de perfil.

### 3.3 Guardar o token

- **Em memória**, com cópia em **`sessionStorage`** para sobreviver ao recarregamento da aba.
  **Nunca `localStorage`**, nunca cookie (decisão P-05).
- **Logout** = apagar o token no cliente (não há rota de logout; o backend não revoga JWT).

### 3.4 Regras de 401

- Qualquer rota privada sem token, com token inválido, adulterado, expirado ou de usuário desativado
  → **`401 UNAUTHORIZED`** + `WWW-Authenticate: Bearer`.
  - Token expirado traz `message: "Sessão expirada. Entre novamente."`.
- **`GET /projects/{id}` com Bearer inválido responde 401** (não cai para a visão pública). Limpe a
  sessão e **repita sem o cabeçalho** se for uma navegação pública.
- Ao receber 401: descarte o token, abra o diálogo de login e **preserve o que o usuário estava
  editando**. Não repita a ação automaticamente.

---

## 4. Envelope de erro

```json
{
  "error": {
    "code": "PUBLISH_VALIDATION_FAILED",
    "message": "O projeto ainda não pode ser publicado.",
    "details": [
      { "field": "description", "issue": "precisa ter de 1 a 280 caracteres" },
      { "field": "video", "issue": "envie um vídeo válido antes de publicar" }
    ]
  }
}
```

- `code`: constante estável — **use sempre para decidir o comportamento**.
- `message`: texto em pt-BR do backend; pode ser exibido.
- `details` (opcional): lista `{ field, issue }`.
  - Em **`VALIDATION_ERROR`** (422 de schema), `issue` vem **em inglês** (texto do Pydantic, ex.:
    `"String should have at least 3 characters"`). **Não exiba `issue` cru**: mapeie pelo `field`
    para a mensagem pt-BR do formulário (§8.1).
  - `field` usa ponto para itens de lista: `technologies.0` = primeira tecnologia.
  - Enviar `null` num campo que não aceita nulo (ex.: `{"title": null}`) gera `field: "body"`.
  - Em **`PUBLISH_VALIDATION_FAILED`**, `issue` vem em pt-BR e `field` ∈ `title`, `description`,
    `technologies`, `icon`, `video`, `narration_text`.
- **500** sempre: `{"error":{"code":"INTERNAL_ERROR","message":"Erro inesperado."}}` + cabeçalho
  **`X-Request-ID`** — mostre esse código ao usuário como referência.
- Todas as respostas trazem `X-Request-ID`.

### 4.1 Todos os códigos

| HTTP | `code` | Quando | Ação sugerida na interface |
|------|--------|--------|-----------------------------|
| 401 | `INVALID_CREDENTIALS` | Login | Erro no formulário |
| 429 | `TOO_MANY_ATTEMPTS` | Login | Desabilitar até `Retry-After` |
| 401 | `UNAUTHORIZED` | Rota privada | Encerrar sessão, abrir login, preservar edição |
| 422 | `VALIDATION_ERROR` | Corpo inválido | Erro por campo (`details`) |
| 404 | `PROJECT_NOT_FOUND` | Projeto/mídia inexistente, rascunho sem token, id não-UUID | Página "Não encontrado" |
| 409 | `ALREADY_PUBLISHED` | Publicar algo publicado | Reler o projeto |
| 409 | `PROJECT_PUBLISHED` | Gerar texto em projeto publicado | Oferecer "Despublicar" |
| 422 | `PUBLISH_VALIDATION_FAILED` | Publicar incompleto | Lista de pendências com link para o campo |
| 409 | `JOB_IN_PROGRESS` | Há processamento em andamento | Mensagem + reler projeto |
| 409 | `UPLOAD_IN_PROGRESS` | Envio em andamento | Mensagem + reler projeto |
| 409 | `NARRATION_IN_PROGRESS` | Texto sendo gerado | Mensagem + reler projeto |
| 409 | `AUDIO_IN_PROGRESS` | Áudio sendo gerado | Mensagem + reler projeto |
| 409 | `NARRATION_EXISTS` | Gerar com texto já existente, sem `overwrite` | Abrir confirmação "Substituir a apresentação?" |
| 422 | `NARRATION_TEXT_REQUIRED` | Áudio sem texto | Pedir o texto primeiro |
| 422 | `VIDEO_REQUIRED` | Narrar sem vídeo `ready` | "Envie o vídeo primeiro." |
| 413 | `VIDEO_TOO_LARGE` | Arquivo/corpo acima do limite | Mensagem com o limite |
| 422 | `VIDEO_TOO_LONG` | Duração acima do limite | Mensagem com o limite |
| 422 | `VIDEO_INVALID` | Ilegível, corrompido ou codec ≠ H.264 (`details[0].issue == "codec"`) | Mensagem específica para codec |
| 415 | `UNSUPPORTED_MEDIA` | Não é MP4 / não é multipart | "Envie um arquivo MP4." |
| 416 | `RANGE_NOT_SATISFIABLE` | Range inválido na mídia | Recarregar a mídia |
| 429 | `AI_DAILY_LIMIT` | Limite diário de IA (20 gerações texto+áudio) | "Tente amanhã." |
| 503 | `AI_UNAVAILABLE` | Ollama fora do ar | "Tente de novo em instantes." |
| 503 | `TTS_UNAVAILABLE` | Voz desligada (`TTS_PROVIDER=none`, padrão atual) | Esconder/desabilitar "Gerar áudio" ou mostrar indisponível |
| 500 | `INTERNAL_ERROR` | Erro inesperado | Mensagem genérica + `X-Request-ID` |

### 4.2 Motivos de falha de job (`narration_error` / `audio_error`)

`TIMEOUT` (passou de 1200 s), `INTERRUPTED` (servidor reiniciou), `AI_UNAVAILABLE`,
`INVALID_OUTPUT` (texto vazio, acima de 12.000 caracteres ou inválido), `VIDEO_UNREADABLE`,
`TTS_FAILED`. Sempre ofereça **"Tentar de novo"**.

---

## 5. Tipos (TypeScript, fiéis às respostas reais)

```ts
export type ProjectIcon =
  | "layers" | "network" | "bar" | "database" | "cloud"
  | "code" | "parking" | "book" | "rocket" | "film";           // padrão: "layers"
export type PublicationStatus = "draft" | "published";
export type UploadStatus = "empty" | "uploading" | "ready" | "failed";
export type NarrationStatus = "pending" | "processing" | "completed" | "failed";
export type AudioStatus = "none" | "processing" | "completed" | "failed" | "outdated";
export type JobErrorCode =
  | "TIMEOUT" | "INTERRUPTED" | "AI_UNAVAILABLE" | "INVALID_OUTPUT" | "VIDEO_UNREADABLE" | "TTS_FAILED";

export interface Narration {
  text: string | null;        // Markdown (sem HTML bruto)
  audio_url: string | null;   // só quando audio_status === "completed"
}

/** GET /projects e GET /projects/{id} sem token (só publicados). */
export interface ProjectPublic {
  id: string;                         // UUID — é o identificador da URL (/projetos/{id})
  icon: ProjectIcon;
  title: string;
  description: string;                // resumo do card
  technologies: string[];
  technical_spec: string | null;      // Markdown independente da descrição
  duration_seconds: number | null;
  video_url: string | null;           // relativa: "/media/projects/{id}/video?v=…"
  thumbnail_url: string | null;       // capa WebP gerada do vídeo
  narration: Narration | null;        // null quando não há texto
  published_at: string | null;        // ISO 8601 UTC ("…Z")
}

/** Respostas com token (rascunhos e publicados). */
export interface ProjectPrivate extends Omit<ProjectPublic, "narration"> {
  narration: Narration;               // sempre objeto (campos podem ser null)
  status: PublicationStatus;
  upload_status: UploadStatus;
  ai_context: string | null;          // direcionamento do proprietário para a IA
  video: { url: string | null; size_bytes: number | null; original_filename: string | null } | null;
  narration_status: NarrationStatus;
  narration_error: JobErrorCode | null;
  narration_generated_at: string | null;
  audio_status: AudioStatus;
  audio_error: JobErrorCode | null;
  created_at: string;
  updated_at: string;
}

export interface PublishResponse extends ProjectPrivate {
  warnings: string[];                 // ex.: ["NARRATION_HAS_OPEN_POINTS"] (GAP-05: sempre presente)
}

export interface JobAccepted {
  project_id: string;
  job: "narration" | "audio";
  status: "processing";
  status_url: string;                 // "/projects/{id}/narration"
}

export interface NarrationState {
  project_id: string;
  narration_status: NarrationStatus;
  narration_error: JobErrorCode | null;
  narration_started_at: string | null;
  narration_generated_at: string | null;
  prompt_version: string | null;      // "v1" (o texto do prompt não é exposto — GAP-01)
  text: string | null;
  audio_status: AudioStatus;
  audio_error: JobErrorCode | null;
  audio_url: string | null;
}

export interface ProjectCreate {
  title: string;                      // 3–80 (obrigatório)
  description?: string;               // 0–280 (padrão "")
  technologies?: string[];            // 0–8 itens, cada um 1–40
  icon?: ProjectIcon;                 // padrão "layers"
  ai_context?: string | null;         // até 5000
  technical_spec?: string | null;     // Markdown até 50000
}
export type ProjectUpdate = Partial<Omit<ProjectCreate, "title">> & {
  title?: string;
  narration_text?: string | null;     // Markdown até 12000 (só no PATCH)
};
```

Exemplo real de `ProjectPrivate` recém-criado:

```json
{
  "id": "ffb92e0f-2c55-4d08-a10c-d2d4ca71a195", "icon": "layers", "title": "Proj", "description": "",
  "technologies": [], "technical_spec": null, "duration_seconds": null, "video_url": null,
  "thumbnail_url": null, "narration": { "text": null, "audio_url": null }, "published_at": null,
  "status": "draft", "upload_status": "empty", "ai_context": null, "video": null,
  "narration_status": "pending", "narration_error": null, "narration_generated_at": null,
  "audio_status": "none", "audio_error": null,
  "created_at": "2026-11-28T04:30:08.281666Z", "updated_at": "2026-11-28T04:30:08.281666Z"
}
```

> `ProjectPublic` **nunca** contém `ai_context`, `status`, `upload_status`, `narration_status`,
> `audio_status`, erros, caminhos, `created_at/updated_at` nem `video`. Não tente lê-los no modo público.

---

## 6. Endpoints

| # | Método e rota | Auth | Sucesso | Erros principais |
|---|---------------|------|---------|------------------|
| 1 | `POST /auth/login` | — | 200 `TokenResponse` | 401, 422, 429 |
| 2 | `GET /auth/me` | Bearer | 200 `{id, username, expires_at}` | 401 |
| 3 | `GET /projects` | — | 200 `ProjectPublic[]` (publicados, mais recente primeiro) | — |
| 4 | `GET /projects/drafts` | Bearer | 200 `ProjectPrivate[]` (rascunhos, editado mais recente primeiro) | 401 |
| 5 | `GET /projects/{id}` | opcional | 200 `ProjectPublic` (sem token, se publicado) ou `ProjectPrivate` (com token) | 401 (token inválido), 404 |
| 6 | `POST /projects` | Bearer | **201** `ProjectPrivate` + `Location: /projects/{id}` | 401, 422 |
| 7 | `PATCH /projects/{id}` | Bearer | 200 `ProjectPrivate` | 401, 404, 409, 422 |
| 8 | `DELETE /projects/{id}` | Bearer | **204** (sem corpo) | 401, 404, 409 |
| 9 | `POST /projects/{id}/video` | Bearer | 200 `ProjectPrivate` | 401, 404, 409, 413, 415, 422 |
| 10 | `POST /projects/{id}/narration` | Bearer | **202** `JobAccepted` + `Location` | 401, 404, 409, 422, 429, 503 |
| 11 | `GET /projects/{id}/narration` | Bearer | 200 `NarrationState` | 401, 404 |
| 12 | `POST /projects/{id}/narration/audio` | Bearer | **202** `JobAccepted` (`job:"audio"`) | 401, 404, 409, 422, 429, 503 |
| 13 | `POST /projects/{id}/publish` | Bearer | 200 `PublishResponse` | 401, 404, 409, 422 |
| 14 | `POST /projects/{id}/unpublish` | Bearer | 200 `ProjectPrivate` (`status:"draft"`, `published_at:null`) | 401, 404 |
| 14a | `PUT /projects/{id}/narration/draft` | Bearer | 200 `NarrationState` | 401, 404, 409, 422 |
| 14b | `POST /projects/{id}/narration/approve` | Bearer | 200 `NarrationState` | 401, 404, 409, 422 |
| 15 | `GET /media/projects/{id}/{video\|thumbnail\|audio}` | URL assinada (rascunho) | 200 / **206** (Range) | 404, 416 |
| 16 | `GET /health` | — | 200 | — |
| 17 | `GET /certifications` | — | 200 `Certification[]` (emissão mais recente primeiro) | — |
| 18 | `POST /certifications` | Bearer | 201 `Certification` | 401, 422 |
| 19 | `PUT /certifications/{id}` | Bearer | 200 `Certification` (substitui tudo) | 401, 404, 422 |
| 20 | `DELETE /certifications/{id}` | Bearer | 204 | 401, 404, 422 |
| 21 | `GET` / `POST /experiences`, `DELETE /experiences/{id}` | leitura —; escrita Bearer | 200 / 201 / 204 | 401, 404, 422 |

- `{id}` que não é UUID → **404** (não 422).
- **Não existe** rota para: listar publicados com estados internos (GAP-02), reordenar projetos,
  excluir só o vídeo, editar o prompt de sistema, contato, perfil/conteúdo, refresh de token,
  cadastro, limites de upload (GAP-03).

---

## 7. Fluxos de tela → chamadas

### 7.1 Visitante (Início, Projetos, Detalhe)

- **Início**: `GET /projects` → os 3 primeiros são os destaques (ordem = publicação mais recente;
  decisão D-14 ainda em aberto com o proprietário).
- **Projetos**: mesma lista; **o filtro por tecnologia é feito no cliente** sobre `technologies`.
- **Detalhe** `/projetos/{id}`: `GET /projects/{id}` sem token. 404 → estado "Não encontrado" do protótipo.
- Visitante **nunca** vê rascunhos: eles respondem 404.

### 7.2 Proprietário na lista de projetos

1. `GET /projects/drafts` (rascunhos com todos os estados).
2. `GET /projects` (publicados, sem estados internos).
3. Para badges dos publicados: `GET /projects/{id}` **com token** para cada um, paralelismo ≤ 4
   (GAP-02). Enquanto carrega, mostre só "Publicado".

### 7.3 Criar e preparar um projeto

```
POST /projects {title}                     → 201, ir para /projetos/{id}
POST /projects/{id}/video (multipart)      → upload_status: uploading → ready
PATCH /projects/{id} {ai_context, ...}     → direcionamento da IA (opcional)
POST /projects/{id}/narration              → 202; polling GET …/narration a cada 3 s até completed|failed
GET /projects/{id}                         → texto gerado em narration.text
PATCH /projects/{id} {narration_text}      → revisão pelo proprietário
POST /projects/{id}/narration/audio        → 202 (opcional; hoje TTS desligado → 503)
PATCH /projects/{id} {technical_spec}      → especificação técnica (opcional)
POST /projects/{id}/publish                → 200 + warnings
```

**Um rascunho é sempre salvo com só o título.** Os mínimos de publicação são checados apenas no
`publish` (§8.2).

### 7.4 Upload do vídeo

- `multipart/form-data`, **campo `file`**, **um único arquivo**, nome terminando em **`.mp4`** e
  `Content-Type` do arquivo **`video/mp4`**.
- Use **`XMLHttpRequest`** (`xhr.upload.onprogress`) para a barra de progresso; `fetch` não informa
  progresso de envio. Suporte cancelamento (`xhr.abort()`).
- Limites (repita no frontend via `VITE_MAX_VIDEO_SIZE_MB=500` / `VITE_MAX_VIDEO_DURATION_SECONDS=600`,
  GAP-03; **o backend sempre revalida**):
  - até **500 MB** (o corpo pode ter +1 MiB de margem do multipart);
  - até **600 s**;
  - **somente H.264** (vídeos HEVC, comuns em iPhone, são recusados: `VIDEO_INVALID` com
    `details[0].issue === "codec"`).
- A resposta só chega **depois** da validação, do faststart e da capa (pode levar alguns segundos
  após 100% de envio): mostre "Processando…" nesse intervalo.
- Durante o envio, outro `POST /video` no mesmo projeto → `409 UPLOAD_IN_PROGRESS`.
- Falha → `upload_status` volta a **`ready`** (se havia vídeo anterior, que continua valendo) ou vira
  **`failed`**. Um envio que falhou **pode ser repetido** na hora.
- Trocar o vídeo **mantém** a apresentação existente (D-06).
- Bloqueado (409 `JOB_IN_PROGRESS`) enquanto texto ou áudio estiverem `processing`.

### 7.5 Apresentação técnica por IA

> **Feature 006 (Gemini) substitui parte desta seção.** Resumo do que vale agora (contrato completo em
> `specs/006-gemini-narration-integration/contracts/narration-api.md`):
>
> - A geração usa o **Google Gemini** e produz um roteiro **segmentado** (`{start, end, text}` em
>   segundos) salvo como **rascunho** (`draft`). O visitante não vê o rascunho.
> - Ordem das checagens: 404 → `AI_NOT_CONFIGURED` (503, `details[0].field` = item que falta) →
>   `VIDEO_REQUIRED` (422) → `NARRATION_EXISTS` (409, só se já há rascunho e sem `overwrite`) →
>   `AI_DAILY_LIMIT` (429) → em andamento (409). **Projeto publicado pode ser regerado**
>   (`PROJECT_PUBLISHED` deixou de existir aqui); a narração aprovada continua no ar até a nova ser aprovada.
> - `NarrationState` ganhou `narration_stage` (`validating_video`, `uploading`, `processing_remote`,
>   `generating`, `validating_response`, `saving`), `draft`, `draft_updated_at`, `approved`,
>   `approved_at`, `model`, `metrics` e `narration_error_message`.
> - `PUT /narration/draft` com `{"segments": [...]}`: só altera texto e horários dos trechos existentes
>   (mesma quantidade → senão `NARRATION_SEGMENT_COUNT`); erros por campo em `VALIDATION_ERROR.details`.
> - `POST /narration/approve`: copia o rascunho para a narração aprovada (pública).
> - `PATCH {narration_text}` em projeto com narração aprovada segmentada → 409 `NARRATION_SEGMENTED`.
> - Público: `narration` = `{text, audio_url, segments, format}`, com `format` `"segments"` (aprovada,
>   texto = junção dos trechos) ou `"markdown"` (narração antiga). A voz sincronizada é do navegador
>   (`speechSynthesis`), começa desligada e não faz requisição.
> - Novos motivos de falha: `KEY_INVALID`, `QUOTA_EXHAUSTED`, `RATE_LIMITED`, `MODEL_UNAVAILABLE`,
>   `NO_FREE_MODEL`, `VIDEO_TOO_LONG`, `VIDEO_FORMAT`, `INVALID_JSON`, entre outros (lista em `app/api/types.ts`).
>   Mostre `narration_error_message` quando vier.
>
> O texto abaixo descreve o fluxo antigo (Markdown/Ollama) e vale só para narrações antigas.

- `POST /projects/{id}/narration` com corpo opcional `{"overwrite": false}`.
- Ordem das checagens no backend: 404 → `PROJECT_PUBLISHED` (409) → `VIDEO_REQUIRED` (422) →
  `NARRATION_EXISTS` (409) → `AI_DAILY_LIMIT` (429) → em andamento (409) → `AI_UNAVAILABLE` (503).
- `NARRATION_EXISTS` → confirme com o usuário e reenvie com `{"overwrite": true}`.
- Projeto **publicado não pode ser regerado** (`PROJECT_PUBLISHED`): oferecer "Despublicar".
- **Polling**: `GET /projects/{id}/narration` a cada **3 s** (`VITE_POLL_INTERVAL_MS`) enquanto
  `narration_status === "processing"` ou `audio_status === "processing"`. Pare ao sair da página.
  Ao terminar, faça `GET /projects/{id}` para reler o projeto inteiro.
- Tempo típico medido (spike, Qwen3-VL 4B na RX 6600): **~1,5 a 3 min**. Timeout máximo: **20 min**
  (`narration_error: "TIMEOUT"`). Mostre o indicador de processamento do protótipo
  ("Lendo os quadros do vídeo e escrevendo o roteiro…").
- Falha **não apaga** o texto anterior.
- O texto gerado tem as seções `## Visão geral`, `## Problema`, `## Como funciona`, `## Tecnologias`,
  `## Decisões de engenharia`, `## Destaques`, `## Pontos a confirmar`.
- O proprietário **não edita o prompt de sistema** (só vê `prompt_version`). O campo editável do
  protótipo ("Prompt de narração") corresponde ao **`ai_context`** do projeto.

### 7.6 Edição do texto e áudio

- `PATCH {narration_text}` (até 12.000 caracteres) → se havia áudio `completed`, ele vira
  **`outdated`** e some do público (`audio_url: null`) até ser gerado de novo.
- Editar `narration_text` com `narration_status === "processing"` → 409 `NARRATION_IN_PROGRESS`.
- `POST /narration/audio`: exige texto (`NARRATION_TEXT_REQUIRED`); **hoje a voz está desligada**
  (`TTS_UNAVAILABLE` 503). Trate como "indisponível no momento", sem quebrar a tela.
- O áudio ignora a seção "Pontos a confirmar".

### 7.7 Publicar, despublicar, excluir

- `POST /publish` → 200 com `warnings`. Se vier `"NARRATION_HAS_OPEN_POINTS"`, mostre aviso (não bloqueia).
- Projeto **publicado continua obedecendo** aos mínimos: `PATCH` que esvazie a descrição, as
  tecnologias ou o texto → **422 `VALIDATION_ERROR`** com `details` por campo.
- Trocar o vídeo de um publicado vale **na hora** (P-11).
- `POST /unpublish` → volta a rascunho (some do público).
- `DELETE` → **irreversível** (apaga registro e arquivos): **sempre peça confirmação**.
  Bloqueado (409) com upload ou geração em andamento.

---

## 8. Regras de validação (use no formulário)

### 8.1 Rascunho (POST/PATCH)

| Campo | Regra | Mensagem sugerida |
|-------|-------|-------------------|
| `title` | obrigatório, 3–80, trim | "O título precisa ter de 3 a 80 caracteres." |
| `description` | 0–280 | "A descrição pode ter até 280 caracteres." |
| `technologies` | 0–8 itens, cada um 1–40, duplicados removidos sem diferenciar maiúsculas | "Até 8 tecnologias, com até 40 caracteres cada." |
| `icon` | um dos 10 valores de `ProjectIcon` | — (use um seletor) |
| `ai_context` | até 5000 | "O direcionamento pode ter até 5.000 caracteres." |
| `technical_spec` | Markdown até 50000, **sem HTML**, links só `http(s)://` | "Use Markdown sem HTML; links precisam começar com http:// ou https://." |
| `narration_text` (só PATCH) | Markdown até **12000**, mesmas regras | "A apresentação pode ter até 12.000 caracteres." |
| campos desconhecidos | proibidos (422) | — |
| `null` | só em `ai_context`, `technical_spec`, `narration_text` (para limpar) | — |

### 8.2 Para publicar

Título 3–80, **descrição 1–280**, **1–8 tecnologias**, ícone válido, **`upload_status === "ready"`**,
`narration_text` não vazio, nada em processamento. Valores antigos fora do limite **não são
truncados**: aparecem como pendência no `PUBLISH_VALIDATION_FAILED`.

---

## 9. Badges (Constituição VI — derivados, nunca salvos como texto)

**Proprietário** (`ProjectPrivate`) — até **2 badges**:

1. Publicação (sempre): `draft` → **Rascunho** · `published` → **Publicado**.
2. Processamento (no máximo 1, primeira regra que casar):

| Ordem | Condição | Badge |
|-------|----------|-------|
| 1 | `upload_status === "uploading"` | **Processando** |
| 2 | `narration_status === "processing"` | **Gerando** |
| 3 | `upload_status === "failed"` | **Falha no upload** |
| 4 | `narration_status === "failed"` | **Falha na narração** |
| 5 | `narration_status === "completed"` | **Narração pronta** |
| 6 | `upload_status === "ready"` | **Vídeo pronto** |
| — | `empty` + `pending` | (nenhum) |

`audio_status` não gera badge (o painel de narração mostra o estado do áudio).

**Visitante** (`ProjectPublic`): **Narração pronta** se `narration !== null`, senão **Publicado**.

Cores (tokens do protótipo): ações/IA conforme a constituição — dourado (`--spark`) só para IA
("Gerando", "Narração pronta", tag "Narração IA"); `--success`/`--warning`/`--danger` só para status.

---

## 10. Mídia

- URLs vêm **relativas** (`/media/projects/{id}/video?...`): use `new URL(url, VITE_API_BASE_URL)`.
- **Publicado**: URL estável `?v=<epoch>` (cache 1 h). **Rascunho**: `?exp=…&sig=…`, **válida por
  120 min** — depois disso a mídia responde **404**. Ao receber erro de carregamento num rascunho,
  **releia o projeto** (`GET /projects/{id}` com token) para obter URL nova. Não guarde essas URLs.
- `<video>` faz Range sozinho (206). Use `preload="metadata"` e a `thumbnail_url` como `poster`.
- `audio_url` só existe com `audio_status === "completed"`.
- Mídia inexistente, assinatura inválida ou expirada → **404** (o backend não revela que o rascunho existe).
- A CSP do build já libera a origem da API em `img-src`, `media-src` e `connect-src` (vite.config.ts).

---

## 11. Markdown (apresentação e especificação técnica)

- O backend **recusa HTML bruto** e links que não sejam `http(s)`; a saída da IA já vem sem tags.
- Mesmo assim, renderize com **HTML desabilitado**: `react-markdown` **sem** `rehype-raw`
  (padrão seguro), com `remark-gfm` permitido. Links externos com `rel="noopener noreferrer"`.
- Painel "Narração IA" (tag dourada com raio): mostre um **resumo expansível** sem cortar o conteúdo
  (o texto pode ter até 12.000 caracteres).

---

## 12. Mapeamento protótipo → backend

| Protótipo (`frontendRef/nocturne-prototipo-v2.html`) | Backend |
|-------------------------------------------------------|---------|
| `upload: 'empty' / 'uploading' / 'ready'` | `upload_status` (+ `failed`) |
| `narr: 'idle' / 'generating' / 'ready'` | `narration_status: pending / processing / completed` (+ `failed`) |
| Segmentos `00:00 → 00:14` com destaque sincronizado | **Fora da V1** — o texto é Markdown sem tempos (US5 adiada) |
| "Carregar e narrar" / "Gerar narração" | `POST /projects/{id}/narration` |
| "Regerar" | mesmo POST com `{"overwrite": true}` (só em rascunho) |
| "Ouvir voz" | `POST …/narration/audio` + `<audio src={audio_url}>` (voz hoje desligada) |
| "Aplicar ao vídeo" | não existe; o texto revisado aparece ao **publicar** |
| "Prompt de narração" editável | `ai_context` (o prompt de sistema é fixo) |
| Login com "E-mail" | **Usuário** (`username`) |
| `p.file`, `p.size`, `p.duration` | `video.original_filename`, `video.size_bytes`, `duration_seconds` |
| Ícones `layers`, `network`, `bar`, `parking`, `book` | `icon` (lista de 10 valores) |
| Rascunhos visíveis ao visitante | **Não**: só publicados são públicos |
| Formulário de contato | **Sem backend na V1** (use os canais do conteúdo) |
| Currículo, perfil, experiência, habilidades, certificações | **Arquivos de conteúdo do frontend** |

---

## 13. Checklist para a IA do frontend

- [ ] Base da API só por `VITE_API_BASE_URL`; nada fixo no código.
- [ ] Token em memória + `sessionStorage`; nunca `localStorage`; logout = apagar.
- [ ] Toda decisão por `error.code`; `X-Request-ID` exibido no 500.
- [ ] 401 → login + preservar edição; `GET /projects/{id}` com token ruim → repetir sem token.
- [ ] Upload com XHR (progresso + cancelar), campo `file`, `.mp4`, `video/mp4`.
- [ ] Polling de 3 s só enquanto houver `processing`; parar ao sair; reler o projeto no fim.
- [ ] `NARRATION_EXISTS` → confirmação → `overwrite: true`.
- [ ] Badges pela tabela do §9 (uma única função).
- [ ] Markdown sem HTML; resumo expansível.
- [ ] URLs de mídia de rascunho relidas ao expirar (404).
- [ ] Confirmação antes de excluir.
- [ ] Modo `mock` (`VITE_API_MODE=mock`) com os **mesmos** códigos e formatos deste guia.
- [ ] Testes de contrato (`npm run test:contract`) contra o backend real com um proprietário de teste.

---

## 14. Estado do ambiente real (2026-11-28)

- Supabase migrado para `0002_job_control` (27 colunas em `public.projects`, RLS ligado, Data API bloqueada).
- Tabelas vazias; **o proprietário ainda precisa ser criado** (`backend/scripts/create_user.py`).
- IA: Ollama + `qwen3-vl:4b-instruct` via Vulkan (o Ollama precisa de `OLLAMA_MODELS=D:\ollama-spike\models`
  e `OLLAMA_VULKAN=1`; senão a geração responde `AI_UNAVAILABLE`).
- Voz: desligada (`TTS_PROVIDER=none`).
- Banco de testes do backend: Docker `nocturne-test-db` (porta 55432) — não usar para o frontend.
