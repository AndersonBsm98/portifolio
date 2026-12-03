# Data Model: Backend do Portfólio Nocturne (V1)

**Feature**: `001-portfolio-backend` | **Date**: 2026-11-27 | **Plan**: [plan.md](./plan.md)

> **Status do schema real**: o repositório não tem nenhum script SQL e o banco Supabase **não foi
> consultado**. O DDL abaixo é a **referência** do que o briefing descreve e das colunas novas
> **aprovadas** (P-03 e ajuste C1/U1), a aplicar pela migração `0002_job_control`, que ainda não foi
> aplicada. Antes de qualquer migração, rode a
> verificação somente leitura do [quickstart §3](./quickstart.md#3-verificar-o-schema-real-somente-leitura)
> e registre as diferenças.

## 1. `private.users`

Autenticação do proprietário. Nunca aparece em respostas da API.

| Campo | Tipo | Regras |
|-------|------|--------|
| `id` | UUID PK | `DEFAULT gen_random_uuid()` |
| `username` | VARCHAR(100) UNIQUE NOT NULL | 3–100 caracteres, `^[a-zA-Z0-9._-]+$`, comparado em minúsculas |
| `password_hash` | TEXT NOT NULL | Hash Argon2id no formato PHC (`$argon2id$v=19$...`) |
| `is_active` | BOOLEAN NOT NULL | `DEFAULT true`. `false` bloqueia o login e invalida os tokens já emitidos |
| `created_at` | TIMESTAMPTZ NOT NULL | `DEFAULT now()` |
| `updated_at` | TIMESTAMPTZ NOT NULL | `DEFAULT now()`, atualizado pela aplicação |

- Só é criado por `scripts/create_user.py`. Não existe rota de cadastro.
- **Divergência**: a spec (FR-011) previa login por **e-mail**. O briefing define **username**, e o
  plano segue o briefing.

## 2. `public.projects`

### 2.1 Colunas aprovadas no briefing

| Campo | Tipo | Regras e uso |
|-------|------|--------------|
| `id` | UUID PK | Gerado na criação. É também o nome da pasta `projects/{id}/` |
| `title` | VARCHAR(200) NOT NULL | **3–80 caracteres** (D-13), trim. Obrigatório já no rascunho. A coluna continua VARCHAR(200) no banco: o limite é da aplicação, para não truncar dados existentes |
| `description` | TEXT NOT NULL | **0–280 caracteres** no rascunho (vazio = `''`), **1–280 para publicar** (D-13). É o resumo do card |
| `technical_spec` | TEXT NULL | Markdown, até 50.000 caracteres, sem HTML bruto. Conteúdo independente da `description` |
| `technologies` | TEXT[] NOT NULL | `DEFAULT '{}'`, **0–8 itens no rascunho, 1–8 para publicar** (D-13), cada um com 1–40 caracteres, sem duplicados (comparação sem diferenciar maiúsculas) |
| `video_path` | TEXT NULL | Relativo: `projects/{id}/video.mp4`. `NULL` = sem vídeo |
| `narration_path` | TEXT NULL | Relativo: `projects/{id}/narration.mp3` |
| `narration_text` | TEXT NULL | Markdown gerado pela IA e revisado pelo proprietário. **Limite único: 12.000 caracteres** (`NARRATION_TEXT_MAX_CHARS`), vale para a saída da IA, para a edição e para a persistência |
| `narration_status` | VARCHAR(20) NOT NULL | `DEFAULT 'pending'`. `CHECK IN ('pending','processing','completed','failed')` |
| `ai_context` | TEXT NULL | Direcionamento do proprietário para a IA, até 5.000 caracteres. **Nunca é público** |
| `thumbnail_path` | TEXT NULL | Relativo: `projects/{id}/thumbnail.webp` (gerada do vídeo) |
| `duration_seconds` | INTEGER NULL | `CHECK (duration_seconds > 0)`, preenchido pelo ffprobe |
| `status` | VARCHAR(20) NOT NULL | `DEFAULT 'draft'`. `CHECK IN ('draft','published')` |
| `created_at` | TIMESTAMPTZ NOT NULL | `DEFAULT now()` |
| `updated_at` | TIMESTAMPTZ NOT NULL | `DEFAULT now()`. Usado em `?v=` para cache busting da mídia |
| `published_at` | TIMESTAMPTZ NULL | Preenchido na publicação. Ordena a lista pública (mais recente primeiro) |

### 2.2 Colunas adicionais (migração `0002_job_control`, aprovadas em P-03 e no ajuste C1)

São necessárias para controlar o processamento, recuperar jobs interrompidos, separar o estado do
áudio e atender ao modelo mínimo da **Constituição VI v2.0.0**. Ficam todas na própria tabela,
**sem nova tabela**. São 11 colunas: as 9 de P-03 e as 2 do C1.

| Campo | Tipo | Por que é necessário |
|-------|------|----------------------|
| `icon` | VARCHAR(30) NOT NULL `DEFAULT 'layers'` | **C1**: ícone visual do card do projeto (Constituição VI). Validado pela aplicação contra a lista fixa `layers`, `network`, `bar`, `database`, `cloud`, `code`, `parking`, `book`, `rocket`, `film` (nomes do conjunto de ícones do protótipo). Sem `CHECK` no banco, para a lista poder crescer junto com o frontend sem migração |
| `upload_status` | VARCHAR(20) NOT NULL `DEFAULT 'empty'` | **C1**: `CHECK IN ('empty','uploading','ready','failed')`. Estado de envio do vídeo (Constituição VI, spec FR-029) |
| `narration_error` | VARCHAR(500) NULL | Motivo legível da última falha (`TIMEOUT`, `INTERRUPTED`, `AI_UNAVAILABLE`, `INVALID_OUTPUT`) |
| `narration_started_at` | TIMESTAMPTZ NULL | Watchdog de timeout e diagnóstico |
| `narration_generated_at` | TIMESTAMPTZ NULL | Rastreabilidade (spec FR-038) |
| `narration_prompt_version` | VARCHAR(20) NULL | Versão do prompt que gerou o texto (spec FR-038) |
| `audio_status` | VARCHAR(20) NOT NULL `DEFAULT 'none'` | `CHECK IN ('none','processing','completed','failed','outdated')`. É um controle independente do texto |
| `audio_error` | VARCHAR(500) NULL | Motivo da falha do TTS |
| `audio_started_at` | TIMESTAMPTZ NULL | Watchdog do TTS |
| `video_size_bytes` | BIGINT NULL | O protótipo mostra o tamanho do vídeo ("212 MB") |
| `video_original_filename` | VARCHAR(255) NULL | O protótipo mostra o nome do arquivo, sanitizado e só para exibição |

**Migração**: as 11 colunas, o `CHECK` de `upload_status` e `audio_status` e o índice entram na
`0002_job_control`, que **ainda não foi aplicada** (o banco não foi alterado). Se ela já tiver sido
aplicada quando a implementação começar, as colunas que faltarem vão numa nova revisão `0003`, sem
editar o histórico.

**Dados existentes**: a verificação somente leitura (tasks T015) lista registros que já estejam fora
dos novos limites (título > 80, descrição > 280, mais de 8 tecnologias, `narration_text` > 12.000).
Nada é truncado: esses registros continuam legíveis, e a correção é manual pelo `PATCH`.

### 2.3 Índices

- `CREATE INDEX IF NOT EXISTS projects_status_published_at_idx ON public.projects (status, published_at DESC);` (migração 0002)
- Não é preciso índice para `technologies`: o filtro roda no frontend e o volume é de até 50 projetos.

## 3. Máquinas de estado

### 3.1 Publicação (`status`)

```text
          criar                 POST /publish (validações OK)
 (novo) ───────► draft ───────────────────────────────► published
                   ▲                                         │
                   └─────────── POST /unpublish ────────────┘
```

**Pré-condições para publicar** (422 `PUBLISH_VALIDATION_FAILED` com a lista do que falta):

- `title` com 3–80 caracteres, `description` com 1–280 e `technologies` com 1–8 itens. Um campo existente fora do limite (por exemplo, um título antigo com mais de 80) **bloqueia a publicação** com o item listado, sem ser truncado;
- `icon` presente na lista permitida;
- `upload_status = 'ready'`, `video_path` presente e arquivo existente no storage;
- `narration_status` diferente de `processing` e `audio_status` diferente de `processing`;
- `narration_text` não vazio (**P-08 aprovada**: a narração é obrigatória para publicar);
- se `narration_text` ainda tiver a seção "Pontos a confirmar" com conteúdo: **aviso** na resposta,
  sem bloquear (**P-09 aprovada**).

**Rascunho**: só exige `title` válido (3–80). Os demais campos podem ficar vazios ou incompletos, e
o rascunho é sempre salvo.

### 3.2 Texto da IA (`narration_status`)

```text
pending ──POST /narration──► processing ──ok──► completed
   ▲                           │    ▲              │
   │                           │    └──POST /narration {overwrite:true}──┘
   │                        erro/timeout/reinício
   │                           ▼
   │                        failed ──POST /narration──► processing
```

- Um `POST` com `narration_text` já preenchido e sem `overwrite: true` responde **409
  `NARRATION_EXISTS`**. Isso implementa "não sobrescrever conteúdo aprovado silenciosamente".
- Num projeto `published`, o `POST /narration` responde **409 `PROJECT_PUBLISHED`**: o conteúdo
  público nunca é trocado por texto não revisado. Para regerar, é preciso despublicar antes.
- Editar `narration_text` pelo `PATCH` **não** muda `narration_status`.
- **Trocar o vídeo não apaga o texto.** Como o texto agora é uma apresentação técnica e não um roteiro
  com tempos, ele continua útil e o proprietário decide se regera. Isso diverge da spec FR-026 (D-06).

### 3.3 Áudio (`audio_status`)

```text
none ──POST /narration/audio──► processing ──ok──► completed
                                   │                   │
                                erro/timeout       narration_text alterado (PATCH ou nova geração)
                                   ▼                   ▼
                                 failed             outdated ──POST /narration/audio──► processing
```

- Pré-condição: `narration_text` não vazio e TTS habilitado (`TTS_PROVIDER` ≠ `none`). Sem TTS, a
  resposta é **503 `TTS_UNAVAILABLE`**.
- Com `outdated`, o áudio **não** é exposto publicamente (`audio_url = null`) até ser regerado. O
  arquivo antigo continua no storage até ser substituído.

### 3.4 Vídeo (`upload_status`)

```text
empty ──POST /video──► uploading ──validado e movido──► ready ──POST /video (troca)──► uploading
                          │                                ▲                              │
                          │ erro, sem vídeo anterior       └── erro, com vídeo anterior ──┘
                          ▼
                        failed ──POST /video──► uploading
```

- O upload continua sendo **uma requisição síncrona**, e o progresso percentual vem do próprio
  upload no navegador. O `uploading` existe para impedir envios simultâneos e para que outras abas
  e o boot vejam um envio em andamento.
- **Claim atômico**: `UPDATE … SET upload_status='uploading' WHERE id=:id AND upload_status <> 'uploading'
  AND narration_status <> 'processing' AND audio_status <> 'processing' RETURNING id`. Nenhuma linha
  afetada → **409 `UPLOAD_IN_PROGRESS`** (envio em andamento) ou **409 `JOB_IN_PROGRESS`** (geração
  em andamento).
- **Sucesso**: o arquivo é movido para o destino e só então o UPDATE grava `upload_status='ready'`
  com os metadados. Nunca existe um "vídeo pela metade".
- **Falha**: com `video_path` anterior válido, volta para `ready` (o vídeo anterior continua
  valendo). Sem vídeo anterior, vai para `failed`. O motivo é devolvido na resposta HTTP e
  registrado em log; não é persistido.
- **Boot**: `uploading` → `ready` se houver `video_path` com arquivo existente, senão → `failed`.
- `narration` e `publish` exigem `upload_status = 'ready'`.
- A retomada de upload continua fora da V1 (D-05).

## 3.5 Verificação parcial do Supabase (2026-11-27, somente leitura)

Feita com a chave **publicável** do `backend/.env`, só pela Data API (equivale a um visitante
anônimo). Nenhuma escrita e nenhuma alteração foram feitas.

| Checagem | Resultado | Leitura |
|----------|-----------|---------|
| OpenAPI da Data API (`/rest/v1/`) | Nenhuma tabela exposta ao `anon` | ✅ |
| `GET /rest/v1/projects` como `anon` | 401 `42501 permission denied for table projects` | ✅ `public.projects` **existe** e o `anon` **não** tem `SELECT` |
| `GET /rest/v1/users` no schema `public` | 404 `PGRST205` | ✅ `users` não está em `public` (é coerente com `private.users`) |
| Schema `private` pela Data API | 406 `PGRST106`: só `public` e `graphql_public` expostos | ✅ `private` fora dos *Exposed schemas* |

**O que ainda não foi verificado** (exige a conexão PostgreSQL com o role de migração, ausente do
`.env`, que só tem `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`): as colunas e os tipos reais das
duas tabelas, o estado do RLS (`rowsecurity`), os constraints, se a `0002` já foi aplicada e se há
registros fora dos limites da D-13. A **T015 continua aberta** até essa consulta rodar.

## 4. Segurança no banco (referência, NÃO executar sem aprovação)

```sql
-- Role da aplicação (senha definida fora do repositório)
CREATE ROLE nocturne_api LOGIN PASSWORD '<definir>' NOINHERIT;
GRANT USAGE ON SCHEMA public, private TO nocturne_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO nocturne_api;
GRANT SELECT, UPDATE ON private.users TO nocturne_api;          -- UPDATE só para rehash/updated_at
-- Alembic precisa de DDL nas duas tabelas e na alembic_version: usar um role de migração separado
-- (ou o postgres) apenas ao rodar migrações, nunca na aplicação.

-- Bloqueio da Data API do Supabase
REVOKE ALL ON public.projects FROM anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA private FROM anon, authenticated;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.users  ENABLE ROW LEVEL SECURITY;
CREATE POLICY api_all ON public.projects FOR ALL TO nocturne_api USING (true) WITH CHECK (true);
CREATE POLICY api_all ON private.users  FOR ALL TO nocturne_api USING (true) WITH CHECK (true);
```

Também é preciso conferir, no painel do Supabase, que o schema `private` **não** está em *API →
Exposed schemas*.

## 5. Storage (arquivos físicos)

```text
${STORAGE_ROOT}/                    (padrão: D:/portifolio/video, fora do Git)
├── projects/{project_id}/
│   ├── video.mp4                   ← video_path
│   ├── narration.mp3               ← narration_path
│   └── thumbnail.webp              ← thumbnail_path
└── temp/
    ├── {uuid}.part                 uploads em andamento
    └── {job_id}/                   frames e WAV dos jobs de IA
```

| Regra | Detalhe |
|-------|---------|
| Caminho | Montado **só** a partir de `UUID` validado + nome fixo (`video.mp4`, `narration.mp3`, `thumbnail.webp`). Nenhum dado do usuário entra no caminho. O resultado é resolvido e conferido com `is_relative_to(STORAGE_ROOT)` |
| Gravação | Sempre em `temp/` e depois `os.replace` para o destino (atômico no mesmo volume) |
| Ordem arquivo → banco | 1) gravar e validar em temp; 2) mover; 3) atualizar o banco. Se o passo 3 falhar, o arquivo novo fica no lugar com o mesmo caminho relativo, e o banco continua coerente com o caminho. Isso é registrado em log |
| Exclusão de projeto | 1) `DELETE` no banco; 2) remover `projects/{id}/`. Se o passo 2 falhar, a pasta fica órfã, é registrada em log e é removida pela rotina de limpeza no boot (só pastas cujo UUID não existe no banco) |
| Limpeza | No boot e a cada 6 h: remove de `temp/` o que tiver mais de 24 h e as pastas órfãs de `projects/` |
| URLs | O banco guarda caminhos relativos. A API devolve URLs `/media/projects/{id}/{kind}`, nunca o caminho físico |

## 6. Entidades da spec sem tabela na V1

A spec ([spec.md](./spec.md), Key Entities) lista entidades que o briefing **não** modela. O
tratamento aprovado (D-07, D-08) é:

| Entidade da spec | Tratamento na V1 | Observação |
|------------------|------------------|------------|
| Perfil, Competência, Experiência, Grupo de habilidades, Certificação, Currículo | **Arquivos de conteúdo no frontend** (JSON/Markdown versionados), fora do código dos componentes | Atende à Constituição VI ("banco **ou arquivos de conteúdo**"). Mudar o conteúdo exige um novo build do frontend, o que diverge da spec FR-009 e SC-008 (D-07) |
| Mensagem de contato | **Fora da V1** | US6/FR-039–041 sem backend; a pergunta Q3 da spec continua aberta (D-08) |
| Sessão | Não persistida: é o próprio JWT | — |
| Narração / Trecho de narração | `narration_text` (Markdown) + `narration_path` (áudio opcional) | Trechos temporais e sincronia fora da V1 (Constituição VI v2.0.0, D-04) |
| Configuração de narração | `prompts.py` versionado (`PROMPT_VERSION`) | Não fica no banco |
